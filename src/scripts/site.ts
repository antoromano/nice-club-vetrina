import { djEngine, type EngineSnapshot } from './djAudioEngine';

function syncConsoleViewportLock() {
  const isLocked = !!document.querySelector('.console-hero-lock');
  document.documentElement.classList.toggle('is-console-locked', isLocked);
}

let audioUiBound = false;

function applyAudioSnapshotToDom(snap: EngineSnapshot) {
  const isPlaying = snap.anyPlaying && !snap.muted;
  const state = isPlaying ? 'playing' : snap.muted ? 'muted' : 'idle';
  document.querySelectorAll<HTMLButtonElement>('[data-audio-toggle]').forEach((btn) => {
    btn.dataset.state = state;
    btn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
    btn.setAttribute(
      'aria-label',
      isPlaying
        ? `Metti in silenzio (${snap.activeLabel})`
        : snap.muted
          ? `Riprendi musica (${snap.activeLabel})`
          : 'Attiva la musica della console'
    );
    const labelEl = btn.querySelector<HTMLElement>('[data-audio-label]');
    if (labelEl) labelEl.textContent = isPlaying ? 'Silenzio' : 'Musica';
    const trackEl = btn.querySelector<HTMLElement>('[data-audio-track]');
    if (trackEl) trackEl.textContent = isPlaying ? snap.activeLabel : snap.muted ? 'In pausa' : 'Console NICE';
  });
}

function bindPersistentAudioUi() {
  document.querySelectorAll<HTMLButtonElement>('[data-audio-toggle]').forEach((btn) => {
    if (btn.dataset.audioBound === '1') return;
    btn.dataset.audioBound = '1';
    btn.addEventListener('click', () => {
      djEngine.toggleGlobalAudio();
    });
  });

  if (!audioUiBound) {
    audioUiBound = true;
    djEngine.subscribe(applyAudioSnapshotToDom);
  } else {
    applyAudioSnapshotToDom(djEngine.getSnapshot());
  }
}

function initSite() {
  syncConsoleViewportLock();
  bindPersistentAudioUi();

  // 1. Reveal observer (visible fallback if IO unavailable or slow)
  const reveals = document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)');
  if (reveals.length) {
    if (!('IntersectionObserver' in window)) {
      reveals.forEach((el) => el.classList.add('is-in'));
    } else {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        },
        { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
      );
      reveals.forEach((el) => io.observe(el));
      setTimeout(() => {
        reveals.forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.top < window.innerHeight && r.bottom > 0) {
            el.classList.add('is-in');
          }
        });
      }, 650);
    }
  }

  // 2. Mobile drawer (re-bound cleanly after ViewTransitions swap)
  const openBtn = document.querySelector<HTMLButtonElement>('[data-menu-open]');
  const closeBtn = document.querySelector<HTMLButtonElement>('[data-menu-close]');
  const drawer = document.querySelector<HTMLElement>('[data-mobile-drawer]');
  const drawerLinks = document.querySelectorAll<HTMLAnchorElement>('[data-drawer-link]');

  const setDrawer = (open: boolean) => {
    if (!drawer || !openBtn) return;
    drawer.setAttribute('data-open', open ? 'true' : 'false');
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      closeBtn?.focus();
    } else {
      openBtn.focus();
    }
  };

  if (openBtn && openBtn.dataset.bound !== '1') {
    openBtn.dataset.bound = '1';
    openBtn.addEventListener('click', () => setDrawer(true));
  }
  if (closeBtn && closeBtn.dataset.bound !== '1') {
    closeBtn.dataset.bound = '1';
    closeBtn.addEventListener('click', () => setDrawer(false));
  }
  drawerLinks.forEach((link) => {
    if (link.dataset.bound === '1') return;
    link.dataset.bound = '1';
    link.addEventListener('click', () => setDrawer(false));
  });

  // 3. Live Booking Configurator (/prevendite page)
  const form = document.querySelector<HTMLFormElement>('[data-booking-form]');
  if (form && form.dataset.bound !== '1') {
    form.dataset.bound = '1';
    type FormulaId = 'prevendita' | 'champagne' | 'prosecco';
    const pkgButtons = form.querySelectorAll<HTMLButtonElement>('[data-package-btn]');
    const formulaInput = form.querySelector<HTMLInputElement>('[data-formula-input]');
    const countInput = form.querySelector<HTMLInputElement>('[data-count-input]');
    const countLabel = form.querySelector<HTMLLabelElement>('[data-count-label]');
    const countDisplay = form.querySelector<HTMLElement>('[data-count-display]');
    const minusBtn = form.querySelector<HTMLButtonElement>('[data-step-minus]');
    const plusBtn = form.querySelector<HTMLButtonElement>('[data-step-plus]');
    const extraWrap = form.querySelector<HTMLElement>('[data-extra-wrap]');
    const extraInput = form.querySelector<HTMLTextAreaElement>('#booking-extra');
    const summaryLabel = form.querySelector<HTMLElement>('[data-summary-label]');
    const summaryTotal = form.querySelector<HTMLElement>('[data-summary-total]');
    const statusEl = form.querySelector<HTMLElement>('[data-booking-status]');
    const submitBtn = form.querySelector<HTMLButtonElement>('[data-submit-btn]');

    const waDigits = form.dataset.whatsapp || '393891444555';
    const mode = form.dataset.mode || 'whatsapp-and-phone';
    const endpoint = (form.dataset.endpoint || '').trim();

    let activeFormula: FormulaId = 'prevendita';
    let count = 2;

    const formatEuro = (val: number) =>
      `€ ${val.toFixed(2).replace('.', ',')}`;

    const syncUI = () => {
      pkgButtons.forEach((btn) => {
        const isCurrent = btn.dataset.packageBtn === activeFormula;
        btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
      });

      if (formulaInput) formulaInput.value = activeFormula;
      if (countInput) countInput.value = String(count);
      if (countDisplay) countDisplay.textContent = String(count);

      if (activeFormula === 'prevendita') {
        if (countLabel) countLabel.textContent = 'Numero di prevendite';
        if (extraWrap) extraWrap.hidden = true;
        if (summaryLabel) {
          summaryLabel.textContent = `${count} ${count === 1 ? 'prevendita' : 'prevendite'} · ${count} cocktail Premium ${count === 1 ? 'incluso' : 'inclusi'}`;
        }
        if (summaryTotal) summaryTotal.textContent = formatEuro(count * 30);
        if (statusEl) {
          statusEl.textContent =
            'Dopo la richiesta concorderemo su WhatsApp luogo e orario di consegna.';
        }
        if (submitBtn) {
          submitBtn.textContent =
            mode === 'form-formspree' && endpoint
              ? 'Invia richiesta prevendita'
              : 'Invia richiesta su WhatsApp';
        }
      } else {
        if (countLabel) countLabel.textContent = 'Numero di partecipanti (min. 10)';
        if (extraWrap) extraWrap.hidden = false;
        const pkgName =
          activeFormula === 'champagne' ? 'Champagne Experience' : 'Prosecco Experience';
        if (summaryLabel) {
          summaryLabel.textContent = `${pkgName} · ${count} persone · Tavolo riservato`;
        }
        if (summaryTotal) summaryTotal.textContent = 'Conferma staff';
        if (statusEl) {
          statusEl.textContent =
            'Il nostro staff ti contatterà su WhatsApp per verificare la disponibilità.';
        }
        if (submitBtn) {
          submitBtn.textContent =
            mode === 'form-formspree' && endpoint
              ? 'Richiedi tavolo riservato'
              : 'Prenota tavolo su WhatsApp';
        }
      }
    };

    pkgButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.packageBtn as FormulaId;
        if (!next) return;
        activeFormula = next;
        if (activeFormula === 'prevendita') {
          if (count > 10 || count < 1) count = 2;
        } else {
          if (count < 10) count = 10;
        }
        syncUI();
      });
    });

    minusBtn?.addEventListener('click', () => {
      const min = activeFormula === 'prevendita' ? 1 : 10;
      if (count > min) {
        count -= 1;
        syncUI();
      }
    });

    plusBtn?.addEventListener('click', () => {
      const max = activeFormula === 'prevendita' ? 20 : 40;
      if (count < max) {
        count += 1;
        syncUI();
      }
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const nome = String(data.get('nome') || '').trim();
      const recapito = String(data.get('recapito') || '').trim();
      const extra = String(extraInput?.value || '').trim();

      if (!nome || !recapito) {
        if (statusEl) {
          statusEl.textContent = 'Inserisci nome e recapito telefonico prima di inviare.';
        }
        return;
      }

      if (mode === 'form-formspree' && endpoint) {
        if (statusEl) statusEl.textContent = 'Invio della richiesta in corso...';
        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              formula: activeFormula,
              quantita: count,
              nome,
              recapito,
              bottiglieAggiuntive: extra,
            }),
          });
          if (!response.ok) throw new Error('Errore');
          form.reset();
          count = activeFormula === 'prevendita' ? 2 : 10;
          syncUI();
          if (statusEl) {
            statusEl.textContent =
              'Richiesta inviata! Contattaci su WhatsApp al 389 144 4555 per la conferma.';
          }
          return;
        } catch {
          if (statusEl) {
            statusEl.textContent =
              'Apertura di WhatsApp per completare la richiesta direttamente con lo staff...';
          }
        }
      }

      const lines =
        activeFormula === 'prevendita'
          ? [
              'Ciao NICE | Unusual Club! Vorrei richiedere prevendite per Capodanno 2027 (31 Dicembre 2026):',
              '• Formula: Prevendita (€ 30,00 cad. con 1 cocktail Premium)',
              `• Quantità: ${count} (${formatEuro(count * 30)})`,
              `• Nome: ${nome}`,
              `• Telefono: ${recapito}`,
              'Resto in attesa di concordare modalità, luogo e orario di consegna.',
            ]
          : [
              'Ciao NICE | Unusual Club! Vorrei prenotare un tavolo per Capodanno 2027 (31 Dicembre 2026):',
              `• Pacchetto: ${
                activeFormula === 'champagne'
                  ? 'Champagne Experience (1 Champagne + 1 Distillato Premium)'
                  : 'Prosecco Experience (1 Prosecco + 2 Distillati Base)'
              }`,
              `• Partecipanti: ${count} persone`,
              ...(extra ? [`• Bottiglie aggiuntive / note: ${extra}`] : []),
              `• Nome: ${nome}`,
              `• Telefono: ${recapito}`,
            ];

      const waUrl = `https://wa.me/${waDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
      window.open(waUrl, '_blank', 'noopener');
      if (statusEl) {
        statusEl.textContent =
          'Messaggio preparato su WhatsApp (389 144 4555). Se non si apre la finestra, scrivici direttamente dal pulsante WhatsApp.';
      }
    });

    syncUI();
  }

  // 4. Legal modal (Privacy / Cookie Policy)
  const dialog = document.querySelector<HTMLDialogElement>('#legal-dialog');
  const dialogTitle = dialog?.querySelector<HTMLElement>('[data-legal-title]');
  const dialogBody = dialog?.querySelector<HTMLElement>('[data-legal-body]');
  const legalClose = dialog?.querySelector<HTMLButtonElement>('[data-legal-close]');

  document.querySelectorAll<HTMLAnchorElement>('[data-legal-open]').forEach((trigger) => {
    if (trigger.dataset.bound === '1') return;
    trigger.dataset.bound = '1';
    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      if (!dialog || !dialogTitle || !dialogBody) return;
      const kind = trigger.dataset.legalOpen;
      if (kind === 'cookie') {
        dialogTitle.textContent = 'Cookie Policy';
        dialogBody.innerHTML =
          '<p>Questo sito vetrina utilizza esclusivamente risorse tecniche necessarie alla visualizzazione della pagina e non installa cookie di profilazione pubblicitaria né sistemi di tracciamento di terze parti.</p>';
      } else {
        dialogTitle.textContent = 'Privacy Policy';
        dialogBody.innerHTML =
          '<p>I dati eventualmente inseriti nel configuratore di richiesta (nome, recapito telefonico, preferenze tavolo) non vengono salvati su alcun database di questo sito: servono esclusivamente a comporre il messaggio inviato volontariamente dall’utente verso WhatsApp (+39 389 144 4555) o l’eventuale indirizzo di ricezione configurato dal titolare.</p>';
      }
      dialog.showModal();
    });
  });

  if (legalClose && legalClose.dataset.bound !== '1') {
    legalClose.dataset.bound = '1';
    legalClose.addEventListener('click', () => dialog?.close());
  }
  if (dialog && dialog.dataset.bound !== '1') {
    dialog.dataset.bound = '1';
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) dialog.close();
    });
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const drawer = document.querySelector<HTMLElement>('[data-mobile-drawer]');
  const openBtn = document.querySelector<HTMLButtonElement>('[data-menu-open]');
  if (drawer?.getAttribute('data-open') === 'true') {
    drawer.setAttribute('data-open', 'false');
    drawer.setAttribute('aria-hidden', 'true');
    openBtn?.setAttribute('aria-expanded', 'false');
    openBtn?.focus();
  }
});

document.addEventListener('astro:after-swap', syncConsoleViewportLock);
document.addEventListener('astro:page-load', initSite);
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initSite, { once: true });
} else {
  initSite();
}
