# AGENTS.md — Istruzioni per l'agente (Sito Vetrina Attività Locale)

Questo repository è uno starter configurabile per **siti vetrina di attività locali italiane** (senza database e senza e-commerce).

## Regole non negoziabili
1. **Lingua e contesto italiano**: tutto il copy visibile, attributi `lang="it"`, `alt`, label dei form, errori, giorni/orari e dati legali devono essere in italiano naturale. Niente residui in inglese o "Lorem ipsum".
2. **Nessun database / nessun backend**: i contatti funzionano solo tramite link diretti (`tel:`, `https://wa.me/...`, `mailto:`, Google Maps) oppure tramite provider form statici configurati (`Web3Forms`, `Formspree`, `Netlify Forms`).
3. **Configurabilità guidata da `site.config.json` e dal brief**:
   - **Stack**: leggi `technical.stack` (`static` di default, oppure `vite-react`, `astro`, `tailwind-static` se richiesto dal brief). Se cambi stack rispetto allo starter HTML/CSS/JS presente in root, mantieni pulita la struttura e aggiorna `site.config.json`.
   - **Hosting**: leggi `technical.hosting` (`vercel`, `netlify`, `cloudflare-pages`, `ftp-shared`, `github-pages`) e copia/adatta il relativo preset da `deploy-presets/` nella root del progetto (es. `vercel.json`, `netlify.toml`, `.htaccess`).
   - **Contatti**: leggi `contact.mode` e configura il blocco contatti e la barra mobile di conseguenza (`whatsapp-only`, `whatsapp-and-phone`, `form-web3forms`, `form-formspree`, `form-netlify`, `mailto`).
4. **Anti-slop e realismo locale**:
   - Evita estetiche generiche "SaaS/AI" (niente sfondi scuri viola/neon, niente dashboard finte, niente 3D gratuiti, niente badge pillola pulsanti sopra l'H1).
   - Mostra chiaramente nella prima schermata: **cosa fa l'attività**, **dove si trova** e **l'azione principale** (Chiama / Scrivi su WhatsApp / Prenota / Indicazioni).
   - Se mancano dati reali (P.IVA, foto finali, chiave API form), usa segnaposto chiari `[DA COMPLETARE: ...]` o `data-placeholder="true"` e riportali nella checklist finale. Non inventare mai recensioni, premi o certificazioni finte.
5. **Mobile-first reale**: il 70–80% del traffico locale arriva da smartphone. Verifica sempre leggibilità a 390px e 320px, tap target minimi 44×44px, nessun overflow orizzontale e `100dvh` al posto di `100vh`.

## Skill consigliata
Se disponibile, attiva la skill **`vetrina_locale`** all'inizio della sessione: orchestra automaticamente `ui-ux-pro-max`, `design-taste-frontend`, `impeccable` e le skill di rifinitura (`mobile-native`, `animate`, `fix-layout-shift`, `break-ui`).
