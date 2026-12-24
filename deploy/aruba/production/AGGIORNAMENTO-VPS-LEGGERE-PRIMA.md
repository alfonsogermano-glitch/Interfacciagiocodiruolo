# Aggiornamento VPS — stato verificato 1 dicembre 2026

## STATO CORRENTE: layout 39b applicato, accettazione giocatore aperta

L'utente ha ricevuto `PLAYER_SHEETS_LAYOUT_39_RELEASE_OK`.
Backup frontend: `/opt/hollowgate/backups/20261201-player-sheets-layout-39b`.
Nessuna modifica API/SQL/flag in 39b. Non rieseguire installer.
Chiedere reload completo GM/Vincenzo e riscontro sulla vista reale.
La prova browser precedente resta locale con fixture, non prova live.

## Candidato UI 39 caricato, NON ancora applicato

39 ha fallito il controllo pubblico per il glob CSS vuoto, con ROLLBACK_OK.
L'agente ha confermato il ripristino dell'index 38c via SSH.
Correzione 39b: `shopt -s nullglob`; test del ciclo su Linux remoto passato
con soli 2 JS e nessun CSS. Nessuna modifica frontend rispetto al candidato39,
solo launcher corretto. Bundle caricato/manifest verificato, archivio SHA-256:
`9e6d71ef39f9b0da1a7ad89d87d69db2bfeea48ebc4d434a54fa9f056265cc24`.
Comando CORRENTE:
`sudo bash ~/hg-player-sheets-layout-39b/release-player-sheets-layout-39b.sh --apply`.
NON rilanciare 39: backup e release immutabile esistono già.

38c è installato ma l'accettazione visiva giocatore è FALLITA (card archivio).
Correzione frontend-only 39 verificata nel browser locale, 617 test passano.
Dettagli e limiti: `../qa/PLAYER-SHEETS-VISUAL-FAILURE-2026-12-01.md`.
Pacchetto già caricato/checksum verificati, soli due nuovi asset JS.
Comando: `sudo bash ~/hg-player-sheets-layout-39/release-player-sheets-layout-39.sh --apply`.
Non cambia API/SQL/impostazioni. Dopo apply verificare sessione Vincenzo.

## STATO CORRENTE: 38c APPLICATO

L'utente ha ricevuto `PLAYER_SHEETS_38_RELEASE_OK` dal launcher 38c.
Backup: `/opt/hollowgate/backups/20261201-player-sheets-38c`.
Il 502 osservato durante il riavvio è stato seguito dal completamento dei
controlli di readiness nello script.
Controlli indipendenti successivi dell'agente:
- `/ready`: 200, database ready.
- Le due route Schede nuove senza sessione: entrambe 401 JSON.
- Index pubblico e file VPS: SHA-256
  `37a7090dafe06460f97807453cb322ea99c340829102b305b49fc3493841089b`.
Non rieseguire gli installer. Restano accettazione autenticata GM/Vincenzo,
controlli privacy per il giocatore, claim/save e verifica regressioni Custom.
Rollback se necessario:
`sudo bash /opt/hollowgate/releases/hg-player-sheets-38c/release-player-sheets-38.sh --rollback`.
Le sezioni seguenti documentano lo storico, non comandi da ripetere.

## Aggiornamento: candidato 38 caricato, NON ancora applicato

**38b si è fermato al controllo sintattico dei moduli nell'immagine**:
COPY manteneva file mode 0600 non leggibili dall'utente non-root del container.
Nessuna migrazione/switch live raggiunti. Correzione 38c caricata in
`~/hg-player-sheets-38c-fix`, archivio SHA-256
`eef005adea21ac68994855403b06d58dbb02e41139f62e766bbe412d0017225e`.
Comando corrente: `sudo bash ~/hg-player-sheets-38c-fix/prepare-player-sheets-38c.sh`.
COPY usa `--chmod=0644` nell'immagine (nessuna modifica permessi host).
Check/import dei tre moduli eseguiti con l'utente originale dell'immagine,
rete disabilitata, prima della migrazione live.
Canonical e backup separati 38c; non rilanciare 38 o 38b.
La correzione è preparata, NON ancora confermata applicata.

**38 si è fermato alla build, prima del SQL/switch API/UI**: BuildKit
interpreta `FROM sha256:...` come repository Docker Hub.
Non rilanciare 38: la sua directory backup esiste.
Correzione 38b caricata e verificata in `~/hg-player-sheets-38b-fix`.
Comando: `sudo bash ~/hg-player-sheets-38b-fix/prepare-player-sheets-38b.sh`.
Riusa payload immutabile 38 sul VPS, cambia solo launcher, verifica l'ID
live e assegna un tag locale alla base prima del build.
Canonical e backup nuovi: `hg-player-sheets-38b`,
`/opt/hollowgate/backups/20261201-player-sheets-38b`.
Rollback dopo applicazione:
`sudo bash /opt/hollowgate/releases/hg-player-sheets-38b/release-player-sheets-38.sh --rollback`.
La correzione è preparata, NON ancora confermata applicata.

- Clone VPS completato con `PLAYER_SHEETS_38_CLONE_QA_OK`.
- Prova root-owned: `/opt/hollowgate/backups/20261201T114648Z-player-sheets-38-rehearsal`.
- Tre moduli API live esportati e confrontati: auth-http differisce solo per
  route/capability Schede; claim service per la rilettura autorizzata.
- Test locali: 341 API, 615 frontend, TypeScript, build VTT e test SQL
  sulle migrazioni reali passano.
- Nuovo bundle distinto: `/home/hgadmin/hg-player-sheets-38`.
- Archivio remoto verificato SHA-256:
  `d9be95fc9cced71812228706114f6a5f0291063f9ea042692dcc20b4a6c8028e`.
- Manifest include script LF, SQL, tre moduli API/Dockerfile e frontend.
- Script: `release-player-sheets-38.sh`, hash manifest verificati e bash -n OK.
- Applica SOLO con `sudo bash ~/hg-player-sheets-38/release-player-sheets-38.sh --apply`.
- Backup previsto `/opt/hollowgate/backups/20261201-player-sheets-38`.
- Rollback con lo stesso script `--rollback`: ripristina API/frontend,
  mantiene SQL privacy e dati. Non ripristina automaticamente il dump live.
- Nessuna dichiarazione di conformità finché non passano sessioni GM/player.
- La UI narrativa giocatore è ancora semplificata: non dichiarare parità
  grafica o funzionale con il dettaglio GM originale.

## STOP: il pacchetto player-sheets-37 NON è distribuibile

Le precedenti istruzioni della conversazione erano errate. Non ripeterle.
Non eseguire `~/hg-player-sheets-37/release-player-sheets-37.sh --apply`.
Non copiare/rinominare lo script 36 per ottenere il 37.

## Accesso verificato direttamente

- PC: Windows PowerShell, repository `C:\Users\Alfonso\Interfacciagiocodiruolo`.
- SSH funzionante dall'agente con chiave: `ssh hgadmin@212.237.9.78`.
- `hollowgate-prod-01` è il nome interno del VPS, NON un nome DNS utilizzabile dal PC.
- Source VPS: `/opt/hollowgate/aruba-source`.
- Web live: `/opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot`.
- API: `hollowgate-production-private-aruba-api-1`.
- PostgreSQL: `hollowgate-postgres-1`.
- L'agente può usare SSH senza password. `sudo -n true` risponde invece
  `sudo: a password is required`; Docker non è accessibile senza sudo.
- Non chiedere password in chat, non modificare sudoers né permessi Docker.

## Diagnosi verificata, non ipotesi

Comando eseguito via SSH:

```bash
head -3 ~/hg-player-sheets-37/release-player-sheets-37.sh | cat -v
```

Le righe terminano con `^M`: sono CRLF Windows. Questo causa
`set: pipefail: invalid option name`. NON è un problema di copia mancante,
di shell PowerShell o di incompatibilità Bash.

La directory remota esiste già. NON ritrasferire migliaia di asset.
Convertire CRLF in LF risolverebbe la sintassi, ma NON rende sicuro il pacchetto.

## Difetto più grave del pacchetto 37

`package-player-sheets-37.py` deriva lo script da quello frontend-only del 35.
Include solo `vtt/` e uno script che cambia index/asset.
NON installa SQL 047, NON aggiorna API, NON prova il database su clone.
Lo script viene scritto DOPO la generazione di SHA256SUMS, quindi non è
neppure incluso nel manifest. `write_text` su Windows genera CRLF.
La descrizione precedente «rilascio coordinato pronto» era falsa.
Il frontend nuovo dipende da route che non sono presenti live.

## Stato live verificato via SSH

Index SHA-256:
`ea59e5aa9ca5aebc6b61e6b6bf77c81a76a16b72040ffc45d33644f76a2e744c`
(release 35). Il tentativo con CRLF non ha applicato il 37.
Il 36 è separato e non risolve Schede.

## Lavoro necessario prima di proporre un comando sudo

1. Leggere `deploy/aruba/qa/PLAYER-SHEETS-REQUIREMENT-2026-11-30.md`
   ma NON fidarsi delle sue precedenti affermazioni di packaging pronto.
2. Audit del SQL `047_vtt_player_sheet_reads.sql`: membership/revoca,
   tutti i PG attivi indipendentemente da disponibilità/claim, PNG/Mostri
   solo visibleToPlayers, nessuna Nota/campo GM nella risposta.
3. Audit scrittura: solo claim corrente; merge server-side preserva campi
   privati senza inviarli al giocatore. Test anche su risposte al salvataggio.
4. Verificare UI completa: il dettaglio narrativo aggiunto è semplificato,
   non prova parità con la scheda originale. Controllare media e Note.
5. Preparare bundle realmente coordinato SQL/API/frontend, preservando
   Custom e tutto il working tree locale non committato. Non fare git reset,
   checkout distruttivi o pull indiscriminati sul VPS.
6. Script LF UTF-8 senza BOM; manifest generato DOPO tutti i file,
   incluso script; archivio unico per trasferimenti rapidi.
7. Baseline API/immagine/config reale, backup, restore su clone PostgreSQL,
   migrazione e test sul clone PRIMA del database live.
8. Definire rollback API/frontend e politica SQL: non riaprire
   automaticamente i difetti privacy precedenti. Nessuna cancellazione dati.
9. Caricare il bundle via SSH/SCP all'IP e verificarne hash remoti.
10. Solo allora fornire UN comando sudo all'utente, dalla home VPS.
    L'agente non può superare autonomamente il prompt sudo.
11. Dopo applicazione: ready, hash, endpoint non autenticati, verifica reale
    con GM/Vincenzo. Build/test/mock non equivalgono a conformità live.

## Comandi diagnostici sicuri dal PC PowerShell

```powershell
ssh -o BatchMode=yes hgadmin@212.237.9.78 "hostname"
ssh -o BatchMode=yes hgadmin@212.237.9.78 "sha256sum /opt/hollowgate/aruba-source/deploy/aruba/dist/vtt-pilot/index.html"
```

Non incollare il prompt `hgadmin@...$` nei comandi. Non usare percorsi
Windows nella shell VPS, né comandi Linux direttamente in PowerShell.
Non disabilitare StrictHostKeyChecking per aggirare errori.
