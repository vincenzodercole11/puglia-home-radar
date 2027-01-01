# Puglia Home Radar · Monitor Immobiliare BAT & Salento + Alert Telegram

Applicazione web statica + pipeline serverless su **GitHub Pages & GitHub Actions** per il monitoraggio multi-provider di offerte acquisto casa in **Puglia**, con focus dedicato su **Provincia BAT (Barletta-Andria-Trani)** e **Salento (Lecce, costa Adriatica, costa Ionica ed entroterra)**.

## Funzionalità principali

1. **Mappa Interattiva Puglia (Focus BAT & Salento)**:
   - Switch rapido area (`Tutta Puglia`, `Focus BAT`, `Focus Salento`, `Alto Salento`, `Bari & Costa`) con perimetri radar dedicati.
   - 3 layer cartografici: `Mappa Chiara`, `Radar Dark` e `Satellite Costa` (utile per verificare distanza reale dal mare, scogliere, uliveti e terrazzi).
   - Pin intelligenti colorati per priorità con evidenza immediata della percentuale di ribasso (`▼14.1%`), arbitraggio portali (`2P`) o aste (`⚖️ ASTA`).

2. **Tassonomia & Filtri Avanzati**:
   - **Geografia**: Macro-area, Sub-zona (Costa / Entroterra & Murgia / Città Barocche / Adriatico / Ionio / Grecìa Salentina), Comune e Distanza massima dal mare (`≤ 500m`, `≤ 2 km`, `≤ 12 km`).
   - **Provider monitorati**: `Immobiliare.it`, `Idealista`, `Casa.it`, `Subito.it`, `PVP / Aste Giudiziarie`, `Gate-away`, `Agenzie Locali Dirette`.
   - **Segnali automatici**:
     - `Forte Ribasso ≥ 10%` e `Ribasso Prezzo` con grafico storico variazioni
     - `Arbitraggio Multi-Provider` (stesso immobile a prezzi diversi su più portali)
     - `Sotto Media €/mq Zona` (confronto automatico col benchmark €/mq comunale/microzona)
     - `Asta in Scadenza`, `Fermo > 90gg (Trattabile)`, `Rientrato sul Mercato`, `Nuovo Annuncio`
   - **Tipologia & Strategia**: Appartamento/Attico, Indipendente/Terracielo, Villa, Masseria/Pajara/Volte a stella, Asta, Terreno/Rudere; filtri per `Prima Casa`, `Casa Mare` e `Rendita B&B`.

3. **Reminder & Alert su Telegram (Browser + Cron 24/7 GitHub Actions)**:
   - Connessione guidata al Bot Telegram con **rilevamento automatico del `Chat ID`** e pulsante di test immediato.
   - Creazione **Reminder operativi** (visite, ricontatto agenzia con target offerta, scadenze aste, digest periodici) inviati sia in tempo reale sia tramite il job schedulato ogni 4 ore su GitHub Actions.
   - **Bookmarklet 1-Click** da trascinare nei preferiti per catturare annunci direttamente mentre navighi sui portali immobiliari.
   - **Sync GitHub opzionale dalla UI**: salva nuovi annunci e reminder direttamente nel repository GitHub dal browser/smartphone.

---

## Deploy automatico su GitHub Pages (100% Gratuito)

1. Crea un nuovo repository su GitHub (es. `https://github.com/vincenzodercole11/puglia-home-radar`).
2. Esegui `Pubblica_Su_GitHub.bat` (oppure da terminale):
   ```powershell
   git remote add origin https://github.com/vincenzodercole11/puglia-home-radar.git
   git push -u origin main
   ```
3. Nel repository GitHub apri **Settings → Pages** e sotto *Build and deployment → Source* seleziona **GitHub Actions**.
   - Il workflow `.github/workflows/deploy-pages.yml` pubblicherà automaticamente il sito ad ogni push su `main` all'indirizzo `https://<tuo-utente>.github.io/puglia-home-radar/`.
4. Per attivare i **Reminder e Alert Telegram 24/7 a PC spento**, vai in **Settings → Secrets and variables → Actions → New repository secret** e aggiungi:
   - `TELEGRAM_BOT_TOKEN`: il token ottenuto da `@BotFather`
   - `TELEGRAM_CHAT_ID`: il tuo Chat ID (puoi rilevarlo in 1 click dalla tab *Bot Token & GitHub Sync* del sito!)

## Sviluppo locale

```powershell
npm install
npm run dev
# Test del motore di monitoraggio e digest Telegram in dry-run:
npm run monitor:dry -- --digest
```
