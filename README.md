# Vetrina Locale Template

Repository starter privato e configurabile per realizzare rapidamente **siti vetrina per attività locali** (senza database né e-commerce) lavorando con Antigravity.

## Struttura della repository
- `site.config.json` — Configurazione centrale di **stack**, **hosting**, **modalità contatti**, **brand**, **sezioni** e **dati legali italiani**.
- `BRIEF_MASTER.md` — Modulo pronto da compilare e incollare in chat insieme a testi, foto e codice di elementi grafici scelti col cliente.
- `AGENTS.md` / `PRODUCT.md` — Regole fisse per l'agente (italiano, zero AI-slop, mobile-first, nessun DB).
- `index.html` + `assets/` — Base starter HTML/CSS/JS pulita, accessibile, responsiva e subito visualizzabile in anteprima.
- `deploy-presets/` — File di configurazione pronti per `vercel.json`, `netlify.toml` e `.htaccess` (hosting FTP condivisi).

## Avvio rapido per un nuovo cliente
1. Su GitHub, crea una nuova repository cliccando **"Use this template"** (oppure crea un branch dedicato per il cliente).
2. Apri una nuova chat su Antigravity collegata a quella repository.
3. Richiama la skill **`vetrina_locale`** e incolla il contenuto compilato di `BRIEF_MASTER.md` (+ eventuale codice/foto/logo).
4. In 3 iterazioni (Build → Eventuali varianti → Polish mobile) ottieni il sito pronto per il deploy sull'hosting scelto.
