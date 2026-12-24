# Immagini locali Note — rilascio 21

**Distribuito dall'utente il 2026-11-27 alle 12:24:06 UTC.**
Journal: `NOTE_IMAGES_RELEASE_OK: API + SQL 045 + frontend 21` e servizio
systemd concluso con successo. Accettazione funzionale autenticata pendente.
Le sezioni di preparazione sotto documentano il candidato prima dell'apply.
Il runner supporta preflight, rehearsal su clone e apply separati.
Il pacchetto viene assemblato da `production/package-note-images.py`, che
non sovrascrive candidati già esistenti.

## Esito VPS

- Preflight superato alle 12:16:30 UTC, nessuna modifica live in questa fase.
- Rehearsal PostgreSQL reale superato alle 12:17:00 UTC:
  `NOTE_IMAGES_CLONE_OK`, `BACKUP_RESTORE_CLONE_OK`,
  `NOTE_IMAGES_REHEARSAL_OK`; rollback fixture e fingerprint preservati.
- Backup rehearsal:
  `/opt/hollowgate/backups/20261127-note-images-services-21-rehearsal-20261127T121650Z-435667`.
- Apply confermato dal journal utente alle 12:24:06 UTC; unità terminata
  correttamente. Nessuna operazione privilegiata eseguita dall'assistente.
- Verifica pubblica indipendente dopo apply: indice e tutti i cinque asset
  coincidono con SHA256SUMS del pacchetto 21; `/ready` HTTP 200,
  database `ready`.
- Archivio trasferito con hash remoto verificato:
  `ab5eebf1165f93917acbb2d543abd2492ccc8c15efea0542a70c9012b36052d4`.
- Non ancora verificati con sessione live GM/giocatore: upload, salvataggio,
  riapertura e variazioni privacy. Le prove isolate non li sostituiscono.

## Storage e privacy

- Solo copia raster ottimizzata autorevole su Aruba, nessun originale,
  thumbnail o duplicato per partecipante. Deduplicazione SHA256 entro campagna.
- Sorgenti statiche JPEG/PNG/WebP: massimo 20 MiB, 32 milioni di pixel;
  output massimo 1600 px per lato, obiettivo browser 384 KiB, limite API 512 KiB.
  Le mappe grandi sono escluse: nessuna modifica al loro storage.
- Budget conservativo di 20 MiB/campagna e 256 MiB complessivi, inclusi
  addebiti stimati per righe/indici; non è una misura fisica del database,
  del WAL o dei backup. Massimo 100 riferimenti distinti per sotto-tab,
  compresi pending e immagini rimosse ancora recuperabili.
- Salvataggio documento e autorizzazione riferimenti nella stessa transazione;
  baseline privacy autore 043 conservata come routine privata.
- Pending con lease per singolo caricamento: due finestre possono caricare
  gli stessi byte; annullarne una non annulla la prenotazione dell'altra.
  Salvataggio conferma il riferimento e rimuove i lease.
- Riferimenti rimossi: 24 ore per Undo. Annullare un successivo ricaricamento
  non cancella questa finestra. Note nel cestino mantengono le immagini.
- Pulizia opportunistica durante upload/save/cancel/purge e manutenzione API
  ogni 5 minuti, massimo 10 campagne per passaggio, senza sovrapposizione.
  La manutenzione è attiva solo con flag immagini abilitato. Non vengono
  eliminati i byte ancora referenziati da documenti, anche archiviati.
- GET autenticato prima di qualsiasi 304: ETag, `Vary: Cookie`,
  `Cache-Control: private, no-cache, must-revalidate`. La cache non è
  l'unica copia: riaprire dopo averla svuotata recupera i byte server.
- Flag `AUTH_VTT_NOTE_IMAGES_ENABLED` false di default e capability
  `noteImages`; nessun riuso indiscriminato della libreria visual-assets.

## Prove locali eseguite

- Backend: 318/318 test.
- Frontend: 580/580 test, inclusi trasporto e annullamento per lease.
- Regressioni modello/source Note originali: 29 suite PASS.
- SQL PGlite: PASS, incluso smoke clone transazionale e rollback dei dati
  fittizi; privacy, dedup, quote byte/metadata, atomicità, cestino,
  manutenzione runtime, revoca accessi, doppio lease, cancel idempotente,
  cancel dopo commit e preservazione Undo.
- Build produzione: PASS. Entry `index-BSiSevDA.js`,
  `dice3dRenderer-BlkJY0u4.js`, CSS `index-BygB90ul.css`.
- Browser Aruba con immagini abilitate e disabilitate: PASS anche con
  audit editor (18 roundtrip, 12 formattazioni, 11 slash, 28 gutter,
  widget, tabelle, Archivio e tiri).
- Upload browser: sorgente PNG 2400×1800, anteprima 1600×1200 senza POST,
  annulla, quota/riprova, payload ottimizzato senza nome file, dedup,
  decodifica reale, riapertura dopo pulizia cache, annullamento upload tardivo.
  I trasporti server sono fixture isolate, non prove live.
- Browser funzionale mirato Schede PG/PNG/Mostri, dadi e Note: PASS.
- Mobile 390×844: PASS dopo aggiornamento del test alla home attuale e
  alle Schede incorporate (non il vecchio overlay separato). Apertura da
  home, riapertura e limiti rispetto alle due barre fisse verificati.
  La riga stretta si apre cliccando l'area libera a sinistra: il menu ⋮
  separato occupa la metà destra, incluso il centro geometrico. Nessun
  force click; nessuna modifica UI introdotta per far passare il test.
- Suite browser estesa non mirata: ora supera la prova mobile e il ritratto
  in lettura, ma STOP nel ritaglio al selettore `Immagine di Mara di prova`
  (riga 664 al momento della prova). Non dichiarata interamente passante.
  La prova mirata immagini PG/PNG/Mostri e le Note passano separatamente.
- `git diff --check`: PASS.

## Prima del rilascio

1. Completare controlli e regressioni residue; verificare backup/restore e SQL
   su clone PostgreSQL reale tramite runner eseguito dall'utente.
2. Assemblare pacchetto immutabile API+SQL e frontend con hash baseline API
   overlay 15 e indice frontend 20. Preservare i flag cestino live.
3. Verificare runner, integrità del trasferimento e preflight prima di apply.
4. Accettazione autenticata GM/giocatore dopo distribuzione. Nessuna parità
   completa dedotta dalle fixture. Dadi custom/cataloghi/copie fra campagne
   restano fuori da questo intervento.

Baseline frontend 20 verificata anche in lettura SSH:
`c46047f664b461b1a115a26c15ce01d5aa6070a2b305cc501dd2cb313e4ba339`.
Il preflight verifica inoltre gli hash dei tre moduli dell'overlay API 15,
l'assenza dei nuovi moduli e la presenza dei due flag cestino.
Il rehearsal crea un backup completo dedicato, ripristina un clone, applica
045 solo sul clone, esegue fixture senza credenziali dentro una transazione
con rollback e rimuove il clone. Conserva il backup root-only per diagnosi.
Apply ripete il backup/clone prima dell'installazione live.
