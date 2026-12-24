# Inventario per rilascio consolidato — 2 dicembre 2026

Il rilascio consolidato frontend 44 è stato applicato dall'operatore il
2 dicembre; la verifica autenticata GM/giocatore dopo reload resta aperta.
Non sovrascrivere bundle immutabili.

## Esito 44

- `CONSOLIDATED_UI_44_RELEASE_OK`, backup
  `/opt/hollowgate/backups/20261202-consolidated-ui-44`.
- Indice pubblico e sul VPS SHA-256
  `730cc0e18ab28de93a37743662833ce825236d539045888438497bad183563f4`.
- JS principale pubblico `3cc8d20d2a3fa48e8f6dd097a015ea715dfd6586214f60d986c6ee7fc912c2b4`;
  renderer `52a0e909d274dcf5a216e192b833414d4e58ec006a5ff74997ab45af54cdf35e`.
  Tutti coincidono con il bundle locale e rispondono 200.
- Il JS pubblico contiene `PERSONAGGI DISPONIBILI` e la chiave di preferenza
  `hollowgate.session-sheet-groups.v1`. Endpoint giocatore e assegnazioni
  senza sessione: 401. `/ready`: database ready.
- API 43d, SQL e flag invariati. Dopo reload verificare GM (gruppi,
  salvataggio preferenze e PG personale in attivi) e Vincenzo (nessuna
  ricomparsa dei sei PG).

## Evidenza live

- API: rilascio assegnazioni 43d applicato (`ASSIGNED_SHEETS_43D_RELEASE_OK`
  riportato dall'operatore), SQL 052; Vincenzo ha confermato che la lista
  giocatore ora è corretta.
- UI: indice pubblico ancora SHA-256
  `a930e6cb6845924c6ec66969391b1dd9eba60f6aa371fa1da4f1ca4a5f91a9a3`
  (42b); `/ready` database ready il 2 dicembre. Non assumere che la build
  locale corrisponda ai file live.
- 43/43b/43c fallite e ripristinate; non riusarle. 43d è la baseline API.
- La verifica autenticata GM della privacy Note/immagini sorgente e della
  cronologia completa dopo reload resta distinta dai test di installazione.

## Solo locale / da integrare

1. **Schede GM**: nuovo gruppo `PERSONAGGI DISPONIBILI` (PG nativi non
   assegnati), altri PG collegati in `Personaggi`; preferenze aperto/chiuso
   per utente/campagna/ruolo in localStorage anche dopo nuovo login nello
   stesso browser. Nessuna assegnazione automatica. Test helper, TypeScript
   e build superati. Non ancora visto da utente GM live.
2. **Note, immagini e mappa**: la ricognizione privilegiata del 2 dicembre
   mostra SQL 046 (`read_member_map_note_image`, `sync_map_note_images`)
   già presente, `AUTH_VTT_NOTE_IMAGE_MAP_ENABLED=true` e moduli API
   identici al sorgente locale. Il documento 22 è storico, non lo stato
   live corrente. Resta da confrontare/accettare la UI e la privacy reale.
3. **Dadi Custom**: correzione all'inventario iniziale: rilascio 27 applicato
   il 28 novembre con SQL dice/002–006 e flag core/facce attivi; GM ha
   verificato dado, cartella, facce, formule, Note e rendering 3D nel browser
   reale. Rimangono difetti/accettazioni specifiche (timeline chat live,
   sessioni isolate, revoca, tiri segreti locali), non va installata una
   seconda volta la migrazione né descritta l'intera feature come assente.
   Audit in `CUSTOM-DICE-RESTORE-AUDIT-2026-11-27.md`.
4. **Visibilità PNG/Mostri**: la funzione SQL
   `narrative_visible_to_players(jsonb)` è presente live; il modulo API
   corrisponde byte-per-byte al locale. Il documento incident è storico;
   resta verifica UI sui payload importati e in due sessioni.
5. **Altre modifiche locali**: chat/presenza, menu/schede, editor Note,
   wizard, servizi e verificatori. Richiedono confronto per-file con la
   versione *effettivamente* installata; non interpretare `git diff` come
   delta live. I documenti QA precedenti contengono stati storici e a
   volte contraddittori.

## Dimensioni e controlli locali

- Git: 95 file tracciati modificati e 181 non tracciati nel repository;
  include release congelate, test e lavoro estraneo. Nessun reset/checkout
  distruttivo e nessun commit/push in questa ricognizione.
- API 345/345, VTT 623/623, PGlite 6 passati / 9 skip;
  TypeScript e build VTT passano.
- `git diff --check` sull'intero working tree **fallisce** per trailing
  whitespace, soprattutto nel wizard e in RichTextEditor; non correggere
  globalmente senza distinguere lavoro altrui.
- La build VTT locale ha indice `index-Bq9s9exn.js`; live usa la 42b.
  La ricognizione del 2 dicembre ha confrontato 19 moduli API critici
  contro SHA-256 locali: tutti identici, inclusi Note, dadi, visibilità,
  catalogo, personaggi e SQL 052. Il delta applicativo noto è quindi
  frontend-only; non riapplicare SQL 046/048/dice o alterare i flag.

## Gate per un unico rilascio sicuro

1. Congelare e acquisire manifest/hashes della baseline 43d API e 42b UI,
   Compose/config e migrazioni reali, senza stampare segreti.
2. Catalogare per funzione i delta locali, dipendenze SQL/API/UI e flag;
   separare finito, disabilitato e incompleto; non attivare Custom o
   Note mappa solo perché il codice è presente.
3. Assemblare una sorgente candidata isolata dalla baseline live,
   includendo solo il perimetro approvato. Nessuna copia cieca di
   `deploy/aruba/dist/vtt-pilot` o `src/` sul VPS.
4. Eseguire build pulita, controlli per-file, test API/VTT/SQL e browser
   GM+giocatore con dataset importato, attach/detach/revoca, Note e media.
5. Bundle immutabile con manifest, backup, clone PostgreSQL, avvio
   candidato, verifica locale/pubblica con attesa, smoke con stdin collegato,
   rollback che conserva dati. Un solo `sudo --apply` dopo preflight.
6. Dopo apply: hash pubblico, capacità/route protette, prova live dopo
   reload di Alfonso e Vincenzo. Il deploy non sostituisce l'accettazione.
