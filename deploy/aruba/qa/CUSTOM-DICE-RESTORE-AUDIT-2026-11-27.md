# Ripristino dadi Custom Aruba — lavoro in corso

## Revisione correttiva 2026-11-28 (prevale sulle conclusioni precedenti)

### Accettazione browser live GM del 2026-11-30 (parziale)

- Prova successiva con cookie realmente isolati: Alfonso nel browser integrato,
  Vincenzo in Chrome incognito dell'operatore. Invito generato dal GM autorizzato,
  ingresso giocatore riferito dall'operatore. Vincenzo conferma immagini chat/
  citazioni visibili e libreria GM assente; pulsante Note disabilitato, quindi
  privacy della singola Nota non accettata tramite UI.
- Blocco live riprodotto: tiro `QA Vincenzo` salvato come pubblico e restituito
  dalla GET chat autenticata del GM, ma assente dalla timeline già aperta.
  Chiudendo e riaprendo Chat sul GM compaiono due tiri di Vincenzo. Problema
  di aggiornamento della timeline, non di salvataggio/lettura autorizzata.
  `SessionChatPanel.tsx` carica la timeline al mount/cambio campagna; il
  trasporto di campagna Aruba non attivo non fornisce aggiornamento remoto.
  Da correggere e rilasciare con verifica su due sessioni: NON segnare PASS
  per consegna automatica multiplayer. Nessuna riattivazione Supabase.
- Tentativo successivo di prova multiplayer: due schede mostravano Alfonso
  e Vincenzo, ma una verifica corrente di `/auth/me` su entrambe ha restituito
  Vincenzo (stesso ID). Il login più recente ha sostituito il cookie condiviso;
  la scheda GM mostrava solo stato UI precedente. Nessuna accettazione
  multiplayer ricavabile da queste schede. Tentativo invito non confermato;
  interrotte le operazioni e ricaricata la scheda con identità UI obsoleta.
  Servono due profili browser/sessioni cookie realmente isolati.
- Sessione reale GM dell'operatore, campagna autorizzata “La scuola degli Orrori”.
- Creato e salvato `QA Aruba 2026-11-30 — d6 Custom`; tiro presente nello
  storico. Il dado è ricomparso dopo ricaricamento completo e nuova entrata
  nella campagna: persistenza server confermata.
- Caricata sulla prima faccia una PNG QA generata localmente, senza usare
  immagini private preesistenti. Anteprima servita dall'endpoint nativo Aruba;
  salvataggio concluso e configuratore riaperto con immagine caricata,
  dimensioni naturali 512×512.
- Creata cartella `QA Aruba 2026-11-30`, comparsa nella libreria dopo il
  salvataggio. Elementi QA conservati; contenuti preesistenti non modificati.
- Le sei Note di campagna vengono caricate. Questo NON prova ancora
  funzionamento delle immagini Note preesistenti o dei loro menu.
- Prosecuzione live: salvata formula QA con Custom + d6 standard, tiro
  comparso nello storico e nella chat reale. Immagine QA caricata sulle sei
  facce (stesso ID blob osservato nelle sei anteprime) e dado salvato.
  Nuovo tiro con immagine caricata sia nella chat sia nello storico.
- Citazione inviata con testo `QA Aruba 2026-11-30 — verifica citazione
  faccia Custom`; testo e immagine ricomparsi chiudendo/riaprendo la chat.
  Console browser senza errori nel documento corrente.
- Rendering 3D live: overlay osservato in stato `complete`, canvas
  1457×1045. Successivo tiro dal widget Nota osservato prima in `playing`
  e poi in `complete`, con immagini del risultato caricate. Non equivale
  ad accettazione visiva di tutte le geometrie/d100.
- Creata Nota GM `QA Aruba 2026-11-30 — Note Custom`, prima sotto-tab,
  inserito Dado dal menu slash e selezionato Custom nel configuratore.
  Dopo chiusura/riapertura pannello, documento riletto con mark inlineDice
  mode=custom, ID corretto e sei facce image; tiro dal widget riuscito.
  Note preesistenti non modificate.
- Queste prove superano i relativi punti della lista residua seguente.
  Restano non accettati Archivio, immagini Note/menu/download/copia/Undo,
  cambio scope/logout, tiri segreti e sessione reale giocatore con revoca.
- Restano da accettare immagini dopo ulteriore reload, formule miste,
  chat/citazioni, risultato e rendering 3D, Note/Archivio, cambio scope,
  logout e sessione reale giocatore con revoca. La dicitura “3D ATTIVA”
  nello storico da sola non costituisce prova del rendering.

### Rilascio 27 applicato il 2026-11-28 (stato corrente)

- Pacchetto immutabile `hg-custom-dice-27`: archivio SHA-256
  `5073d9f6c00a7cb88d0577f46afa92f991e94e791e968bcddfda7e5ab64e3193`,
  manifest `e0e5780fc815b4ce8a2f546def0ea977c638e02a2cb99822b982cbcc24273e90`,
  frontend `9da7c565fbbd439dcd6591586f225e5d367bc0ad85b9551896a7077a48e08bdc`.
  Caricato sul VPS, checksum verificati, copia root-only in
  `/opt/hollowgate/releases/hg-custom-dice-27`.
- Preflight operatore `CUSTOM_DICE_PREFLIGHT_OK` alle 19:33:28Z. Apply
  `CUSTOM_DICE_RELEASE_OK` alle 19:34:11Z; backup
  `/opt/hollowgate/backups/20261128-custom-dice-27`.
- Il rilascio ha creato un nuovo backup completo e un nuovo clone, applicato
  SQL 002-006 al clone, eseguito smoke e concorrenza, avviato l'immagine API
  candidata isolata senza porte pubbliche e superato la QA HTTP con sessioni
  sintetiche (`CUSTOM_DICE_CANDIDATE_API_QA_OK`). Solo dopo ha applicato
  SQL 002-006 al database live in un'unica transazione.
- API live `hollowgate-api:custom-dice-27` running dalle 19:34:08Z. Diff env
  rispetto al backup: solo `AUTH_VTT_DICE_LIBRARY_CORE_ENABLED` e
  `AUTH_VTT_DICE_FACE_IMAGES_ENABLED` da assenti a `true`; tutti gli altri
  flag invariati. Schema verificato: tabelle, funzioni e trigger chat presenti.
- Verifica pubblica indipendente: `/ready` stabile tre volte; indice live e
  tutti e cinque gli asset identici al pacchetto; vecchio asset release 26
  ancora `200`; route Custom senza sessione `401`; suggerimento mappa
  `Puoi trascinare e rilasciare l'immagine sulla mappa di gioco` presente.
- Un `502` transitorio è comparso durante il riavvio del container API; il
  controllo `ready` con retry è passato prima del completamento e la
  verifica successiva è rimasta stabile.
- Evidenze root-only non rilette direttamente dall'agente: il controllo
  read-only dell'operatore ha terminato con `READ_ONLY_VERIFY_OK`.
- Resta NON dichiarata la parità funzionale completa: mancano accettazione
  browser autenticata GM/giocatore su Aruba, due sessioni reali, verifica
  delle immagini Note preesistenti, cambio campagna/logout, tiri segreti
  locali, citazioni e 3D con utenti reali.

### Rehearsal PostgreSQL reale completato dall'operatore

Output comunicato dall'operatore: `CUSTOM_DICE_RESTORE_CLONE_SMOKE_OK`.
Clone: `hg_dice_clone_20261128t181657z`.
Evidenze: `/opt/hollowgate/backups/20261128T181657Z-custom-dice-rehearsal`.
Il successo dello script comprende dump/restore, SQL 002-006, smoke,
test con sessioni PostgreSQL indipendenti e confronto SHA-256 dei dati
preesistenti. Questo supera il precedente blocco sul rehearsal reale.
I log root-only non sono stati riletti indipendentemente dall'agente.
In quella fase produzione, flag e schema restavano invariati: nessun rilascio
era stato applicato. Resta distinta l'accettazione multiplayer end-to-end con
sessioni reali.

- Consolidamento finale locale: il browser Custom nelle Note ha riprodotto
  un alias shadowing reale: la regola generica shared intercettava auth/campaign
  PRIMA della specifica NoteModifierMenu/ArchivioView. Corretto l'ordine e
  aggiunta asserzione di precedenza. Le vecchie dichiarazioni di collegamento
  di questi contesti non erano accettazione funzionale.
- PASS browser owner: Custom nel widget Nota (picker, snapshot immagine,
  salvataggio, riapertura, tiro senza reroll) e cella Archivio (picker/save/roll).
  PASS chat originale e citazione con faccia immagine. PASS d6 Custom con facce
  immagine nel renderer 3D fino alla risoluzione di `renderer.play`, non solo
  creazione canvas. Non prova parità geometrie/d100 né precisione visiva 3D.
- Corretto anche il client formule: duplicazione conserva folderId. Browser
  verifica formula mista spostata in cartella e copia nella stessa cartella.
- Nuova bozza SQL `dice/006_note_dice_face_references.sql`: salvataggio Nota e
  autorizzazione riferimenti atomici; letture ricalcolate sui permessi reali di
  Nota/genitore e membership corrente, nessuna pubblicazione generale e nessuna
  enumerazione della libreria altrui. Undo 24 ore accessibile agli editor,
  cestino preservato, riferimenti/costi quota e GC condividono gli stessi byte.
  Il gate immagini ora richiede anche 006. Routine GC facce collegata alla
  manutenzione runtime esistente, ogni cinque minuti, senza sovrapposizioni.
- SQL 006 si ferma se trova snapshot faccia immagine preesistenti nelle Note:
  serve revisione sul clone, non riscrittura/cancellazione automatica di URL
  storici o immagini private. In quella fase nessuna migrazione 002-006 era
  applicata al live; il rilascio 27 le ha poi applicate.
- PASS: 599 frontend, 335 backend, TypeScript/build, cinque integrazioni PGlite.
  La nuova integrazione usa tre attori e copre Note private/condivise/genitore,
  revoca, salvataggi negati atomici, assenza accesso diretto runtime, Undo,
  cestino/restore, quota byte/righe, GC e rifiuto gate prima di 006.
  Smoke clone SQL provato anche in PGlite con guard DB adattata SOLO nel test.
  Browser Note/editor/immagini/mappa/cestino/restore-all PASS con Custom attivi;
  modalità core off e sole immagini off già verificate separatamente.
- Limiti residui di accettazione: PostgreSQL reale e concorrenza sono stati
  eseguiti sul clone nel rehearsal dell'operatore e di nuovo nel rilascio 27;
  browser multiplayer con due sessioni reali non accettato. Test UI con API
  simulata e test PGlite separati non sono una prova end-to-end su Aruba né
  una dichiarazione di ripristino generale completato.

### Handoff operatore unico del rehearsal (storico, superato dal rilascio 27)

- Bundle SQL-only già caricato e reso read-only sul VPS:
  `/home/hgadmin/custom-dice-rehearsal-8cdfd990a9b2eb5b`
- Manifest SHA-256:
  `8cdfd990a9b2eb5bffc1df0fc565ee1d77c5f23f7f45685ee4a8cfb831149fab`
- Archivio SHA-256 locale/remoto corrispondente:
  `b01bbbc056385392f75c9810e9c11135ca4507676b075cb2082f3a8246875baa`
- Tutti gli otto file verificati sul VPS; entrambi gli script superano `bash -n`.
  Nessun backup/clone è stato ancora creato: `sudo -n true` richiede password.
- Comando dell'operatore, nel terminale SSH:

  ```bash
  sudo bash /home/hgadmin/custom-dice-rehearsal-8cdfd990a9b2eb5b/rehearse-custom-dice-clone.sh
  ```

- Lo script controlla headroom disco, effettua dump completo con checksum,
  ripristina un NUOVO database `hg_dice_clone_*`, applica SOLO lì 002-006,
  esegue smoke in rollback e test con due sessioni PostgreSQL indipendenti
  (upload dedup/lease, replay messaggio/pubblicazione, save Nota contro GC).
  Elimina solo i propri fixture ID dal clone e verifica SHA-256 dei dati
  preesistenti (utenti/campagne/Note/formule) prima/dopo. Clone e backup restano
  disponibili come evidenza, anche in caso di errore.
- Non modifica schema/flag/applicazione di produzione, non scambia frontend,
  non riavvia container, non elimina database. Non è un pacchetto di rilascio.

- Quinto passaggio: `DiceCapabilitiesContext` mantiene il comportamento legacy
  come default; il provider Aruba imposta library/faceImages esclusivamente
  dallo scope verificato corrispondente all'attore e alla campagna montati.
  Disabilitati realmente (attributo disabled) creazione Custom, nuova cartella,
  selettore Custom nei tiri rapidi, opzione Custom nelle formule e input immagini
  quando manca la rispettiva capability. I dadi standard rimangono utilizzabili.
- Browser shipping esteso PASS con API simulata: immagine copiata sulle sei
  facce via drag originale (un solo upload); cartella creata e dado spostato
  dentro tramite drag; formula d6 + Custom + modificatore salvata ed eseguita;
  storico con faccia immagine, ritira e payload pubblico con snapshot immagine
  sia in sourceItems sia nei gruppi. Valori numerici assegnati esplicitamente
  alle facce per l'aritmetica, senza indebolire le regole del motore.
- Chat pubblica attiva nella fixture: tre tiri pubblici generano tre POST;
  tiro rapido Custom segreto appare nello storico locale senza un quarto POST.
  NON è una prova di consegna multiplayer, pubblicazione SQL o UI citazioni.
- Tre modalità browser PASS: capability tutte attive, core disabilitato,
  solo immagini disabilitate. Nell'ultima un Custom testuale viene creato
  correttamente, senza alcun upload immagine.
- Limiti: il mover HTTP della fixture riusa `applyDiceLibraryMove`, quindi non
  verifica indipendentemente SQL/ordine misto; profondità/cicli/riordini completi,
  Custom Note/Archivio, citazioni UI, attori multiplayer e 3D restano da accettare.
  Animazione 3D deliberatamente disattivata nel test storico.
- Queste verifiche NON equivalgono a ripristino generale o verifica su Aruba.
  Produzione e flag invariati; rehearsal PostgreSQL reale ancora necessario.
- Quarto passaggio: aggiunto `apps/aruba-vtt-pilot/test/browser-custom-dice.mjs`.
  Usa il bundle shipping, i componenti originali, PNG generato e ottimizzazione
  browser reale, validatori API reali e route/storage in memoria: NON Aruba/DB.
  PASS: creazione con immagine, duplicazione senza nuovo upload, due upload
  deduplicati con lease distinti e annullamento, risposta upload dopo annullamento,
  cambio campagna durante upload (rilascio lease originale, nessun dado nella
  seconda campagna, nessun popup riaperto o errore tardivo).
- La variante `--core-disabled` ha riprodotto un bug reale: Promise.all della
  libreria falliva per capability Custom off e nascondeva le formule standard.
  Adapter corretto: letture opzionali restituiscono liste vuote senza rete,
  scritture ancora negate; mismatch di scope attivo ancora rifiutato.
  Test browser con formula standard preesistente PASS, senza richieste Custom.
- Scope pubblicato immutabile e revisionato; richieste pendenti e ID osservati
  non possono essere riutilizzati in una nuova sessione con gli stessi UUID.
  Test comportamentale della nuova generazione di sessione PASS.
- Verificati: 599 test frontend, TypeScript root e build PASS.
  Regressione browser Note/editor/immagini/mappa/cestino/restore-all PASS
  sulle fixture isolate (non la suite completa schede/ritratti).
- Ancora non accettati con capability Custom on: cartelle/ordinamento misto,
  formule composte, Custom nei widget Note/Archivio, tiri rapidi, storico/reroll,
  chat/citazioni e 3D. Nessuna prova concorrente PostgreSQL reale né rilascio.
  I pulsanti Custom non ancora resi indisponibili visivamente a capability off:
  le scritture sono bloccate, ma resta da rifinire il relativo stato UI.
- Terzo passaggio: riscritta la bozza SQL 005 (mai applicata in produzione).
  Eliminata la routine runtime `publish_dice_faces(...,p_allowed)` e il relativo
  hook JS separato. Trigger AFTER INSERT sul messaggio chat reale: autorizzazione,
  inserimento pubblicazioni e quote nella stessa transazione del messaggio.
- Pubblicazioni con FK composta al messaggio/campagna e cancellazione CASCADE;
  niente contesto `note-widget`. I riferimenti immagine devono essere canonici,
  della stessa campagna e leggibili dall'autore. La membership è ricontrollata
  durante lettura; immagini nei tiri non pubblici rifiutate.
- Snapshot del tiro e citazioni pubbliche hanno riferimenti indipendenti.
  Cancellare il tiro conserva i byte usati dalla citazione; cancellare l'ultimo
  riferimento permette la GC solo se mancano anche link/lease.
  Questo NON risolve snapshot locali privi di riferimenti persistenti server.
- Pubblicazioni addebitate a 512 byte/riga sia per metadata libreria sia per
  quote facce; i byte restano addebitati all'autore anche dopo rimozione dal dado.
- PGlite esegue il vero servizio JS chat con ruolo runtime, non solo routine
  isolate: rollback su privacy/quota, conflitti ID, dedup, citazioni, revoca,
  FK/privilegi e cleanup. Verificato limite metadata reale di 2 MiB (4096 righe
  da 512 byte nello scope GM) con rifiuto atomico della riga successiva.
  Fixture blob SQL sintetica: non è un test di decodifica raster.
- SQL 005/chat non è più la precedente bozza non atomica, ma resta DA RIVEDERE
  e DA PROVARE su PostgreSQL reale (in particolare concorrenza/lock/GC),
  insieme all'accettazione UI integrata prima di qualunque attivazione.
- Secondo passaggio: adapter immagini con controllo scope prima del decode,
  prima dell'invio e dopo risposta; lease separati per upload, senza mappa
  globale per assetPath. Rilascio idempotente e ritentabile dopo errore.
  Il configuratore mantiene tutti i callback per asset deduplicato senza
  salvarli nei metadati, scarta completamenti dopo annullamento/modifica
  della faccia e rilascia i lease nativi all'unmount. Il contatore upload
  mantiene Salva disabilitato finché ci sono caricamenti pendenti.
- Ripristinate invarianti client: lease UUID obbligatorio anche con dedup;
  output optimizer della dimensione quadrata realmente richiesta, non un
  qualsiasi raster minore di 512. La fixture mock 1x1 ora deve essere rifiutata.
- Verifiche secondo passaggio: 598 test frontend, TypeScript root e build PASS.
  `browser-dice-face-optimizer.mjs` PASS con Chrome reale: sorgenti generate
  PNG/JPEG/WebP, output WebP 512x512 da 3484/3452/3440 byte. Trasporto simulato:
  NON dimostra storage Aruba, lifecycle UI completo o pubblicazione dei tiri.
- Le criticità SQL 005/chat restano aperte. I lease client sono corretti nei
  test di concorrenza/scope, ma lifecycle completo configuratore/save/unmount
  necessita ancora accettazione browser integrata e verifica con DB reale.
- Il collegamento nel sorgente NON prova il ripristino funzionale: manca
  l'accettazione browser Custom con capability attive e PostgreSQL reale.
- Corretti duplicazione (esclusione metadati), invalidazione cache al cambio
  scope, controllo capability in memoria anziché sessionStorage e cleanup scope.
- Il client core ora valida immagini solo con capability esplicita e riferimenti
  della stessa campagna; scarta risposte durante revoca capability immagini.
- La route CRUD seleziona il servizio immagini quando il gate è attivo.
  L'envelope HTTP upload ammette 128 KiB base64, restando limitato a 180000 byte.
  I test HTTP usano servizi simulati: non provano validità raster o storage.
- Eliminati i caratteri `+` accidentali nel guard del relay legacy; il guard
  rifiuta ogni payload legacy e NON è un validatore dei tiri Aruba.
- Verificati in questa revisione: 595 test frontend, TypeScript root e build;
  11 test HTTP core/facce. Nessuna nuova accettazione browser o PGlite.
- Restano bloccanti: pubblicazione SQL 005/chat non atomica e privacy dei
  riferimenti, lease concorrenti e cleanup immagini, liste con capability off,
  prova UI completa e rehearsal PostgreSQL su clone prima di qualunque rilascio.
  Le precedenti affermazioni sulla sicurezza delle pubblicazioni e sul completo
  collegamento dei contesti NON costituiscono accettazione verificata.

## Stato e perimetro

Produzione NON modificata. Nessuna migrazione applicata e nessun nuovo flag
abilitato. La modifica al suggerimento delle immagini Note resta nel sorgente,
non ancora rilasciata.

Prima il servizio/libreria generale, poi riattivazione dei singoli utilizzatori.
Non dichiarare ripristino completo sulla base dei soli test locali.

## Punti d'uso trovati nel codice originale

| Contesto | Componenti / responsabilità |
| --- | --- |
| Scheda/pannello Dadi | `SessionDicePanel`, `CustomDieConfigurator`: creazione, modifica, duplicazione, eliminazione, aspetto, quantità rapida |
| Libreria comune | `DiceFormulaLibraryTree`, `diceFormulaLibrary`: cartelle, ordine misto formule/dadi/cartelle, spostamenti, massimo cinque livelli |
| Tiri veloci flottanti | `DiceQuickRollFloating`: libreria del proprio utente nella campagna attiva, quantità, cambio evento libreria |
| Barra dei dadi | `DiceToolbar`: aggiunta di un dado Custom alle formule e apertura configuratore |
| Formule composte | `DiceFormulaBuilder`, `DiceFormulaRow`, `resolveDiceFormulaItems`: riferimenti al dado per ID, snapshot al momento del tiro |
| Note | `NoteModifierMenu`, `tiptapInlineDice`: scelta Custom, snapshot, aggiornamento senza contaminare Undo |
| Archivio nelle Note/schede entità | `ArchivioView`, `ArchivioCellEditor`: celle dado Custom e tiro |
| Storico e ripetizione tiro | `DiceRollHistoryCard`, `DiceSessionContext`: facce visive, gruppi, snapshot, repeat |
| Chat e citazioni | `SessionChatPanel`: risultato e facce, citazioni, distinzione tiro pubblico/segreto |
| Multiplayer | `diceRealtime`, trasporto Aruba: validazione snapshot e autorizzazione campagna |
| Resa 3D | `dice3dProjection`, `dice3dCustomMaterials`, `dice3dRenderer`: geometrie, texture, d100 fisico a due dadi |

Non sono tutti moduli di persistenza: storico, chat e 3D consumano uno snapshot,
non devono poter enumerare la libreria privata del giocatore che ha tirato.

## Blocchi attuali su Aruba

- `vite.config.mjs` reindirizza `diceCustomDiceService` e
  `diceFormulaFoldersService` a `ArubaNoteRuntime.tsx`.
- I loader stub restituiscono liste vuote; mutazioni Custom/cartelle lanciano
  errori espliciti. Nessun archivio locale deve diventare una falsa persistenza.
- `ArubaDiceTools.tsx` monta il pannello originale ma segnala Custom/cartelle
  non disponibili. Motore standard e parte degli snapshot Custom sono presenti.
- `diceFaceAssetService.ts` originale dipende ancora dal vecchio storage:
  non basta rimuovere gli alias o riattivare Supabase.
- I contesti delle Note sono intenzionalmente separati e alcuni espongono
  identità/campagna nulle: reintegrazione da fare dopo il servizio generale,
  non mediante riattivazione globale dei contesti.

## Primo blocco implementato localmente

- `apps/aruba-api/src/custom-die-contract.mjs`: validazione rigorosa del nucleo
  numerico/icone/testo; d2–d999 numerici, facce personalizzate fino al d20,
  d100 a 10 decine + 10 unità, aspetto/skin, gruppi, quantità rapida.
- Campi identità non accettati dentro la definizione, niente URL arbitrari,
  file locali, originali o base64. Immagini facce rifiutate esplicitamente
  finché manca il loro ciclo storage/autorizzazione.
- `custom-die-service.mjs`: creazione, lettura, modifica atomica e rimozione,
  con identità attendibile separata da definizione e campagna.
- Bozza `sql/dice/002_custom_dice_core.sql`: dati privati per attore/campagna,
  controllo appartenenza corrente anche nelle modifiche/eliminazioni;
  nessun accesso diretto runtime alle tabelle e nessuna lettura indiscriminata GM.
- Le modifiche parziali sono unite alla definizione sotto lock e validate
  prima del commit; cambiare soltanto geometria non può salvare facce incoerenti.
- Limiti metadata nella bozza: 64 KiB per definizione canonica, 200 dadi e
  2 MiB per utente/campagna, 32 MiB complessivi; 512 byte stimati per riga/indici.
  Non sono quote delle immagini, che restano da progettare.
- Il servizio non è collegato alla UI. Il secondo blocco aggiunge solo API
  core dietro opt-in esplicito, senza capability di ripristino completo.

## Secondo blocco implementato localmente

- Bozza `sql/dice/003_custom_dice_library_folders.sql`: cartelle private,
  icone/rinomina, struttura fino a cinque livelli, spostamento e ordinamento
  misto di formule, dadi e cartelle, controlli cicli e intero sottoalbero.
- FK composite impediscono riferimenti cartella cross-owner/cross-campagna.
  Eventuali riferimenti cartella preesistenti nelle formule fanno fermare
  la migrazione per revisione, non vengono cancellati o reinterpretati.
- Rimozione cartella con contenuti conservati/promossi al livello superiore
  oppure rimozione esplicita di tutto il sottoalbero. Nessun accesso runtime
  diretto alle tabelle o alle routine interne.
- Creazione in cartella atomica per dadi e formule: destinazione rifiutata
  annulla anche l'inserimento. Gli aggiornamenti metadata conservano la cartella.
- Quote metadata unificate per definizioni e cartelle; limite 200 cartelle
  per utente/campagna. Un lock comune protegge quote, spostamenti e mutazioni.
- Le routine formule precedenti sono protette da ricontrollo membership
  corrente e lock condiviso. La routine create precedente diventa privata.
  Il vecchio reorder solo-formule resta valido per librerie solo-formule;
  rifiutato se potrebbe corrompere una struttura mista.
- `dice-library-service.mjs`, `dice-library-core-gate.mjs`: flag
  `AUTH_VTT_DICE_LIBRARY_CORE_ENABLED`, default disabilitato. Se true,
  richiede campagne, formule e migrazioni 002/003 complete all'avvio.
- Route autenticate `/vtt/campaigns/{c}/custom-dice`,
  `/dice-folders` e `/dice-library/move`; attore dalla sessione, Origin
  esatto in scrittura, limiti JSON, errori noti senza dettagli DB.
- Capability separata `diceLibraryCore`; NON `customDice`, perché immagini,
  UI e accettazione generale non sono ancora complete.
- `dice-library-core-client.mjs`: adapter di trasporto nativo preparato ma
  non montato nella UI; verifica scope/capability, risposte, conferme scrittura,
  ID già osservati e risposte tardive dopo cambio campagna/sessione.
  Niente cache locale autorevole o copie locali di fallback.

## Prove

- Suite backend completa: **333/333 PASS**.
- Suite frontend completa: **593/593 PASS**; TypeScript senza errori.
- `verify-dice-engine.mts` e `verify-custom-dice-quick-roll.mts`: **PASS**.
- Test contratto/servizio: compatibilità col validatore originale,
  forme malformate, metadati falsificati, errori autorizzazione e quota.
- PGlite con routine appartenenza reali: isolamento utente/campagna,
  libreria giocatore non enumerabile dal GM, revoca e disabilitazione account,
  preservazione dati dopo revoca, patch atomiche, duplicazione, limite 200,
  privilegi runtime e assenza di modifiche agli utenti preesistenti.
- Non ancora eseguito rehearsal su PostgreSQL VPS per questa bozza.
- SQL cartelle PGlite: confronto con `applyDiceLibraryMove` originale,
  dati precedenti preservati, rename/icon/null, profondità/cicli,
  cross-owner/campagna, revoca anche sulle vecchie formule, delete nei due
  modi, quota cartelle, rollback create+move e privilegi minimi.
- Client core: sette test di scope, trasporto, rigetto righe private/estranee,
  cambio campagna/logout durante richieste, ID stale e conferme scrittura.
- API core: flag disabilitato non interroga lo schema; verifica prerequisiti
  prima di attivazione; route assenti/default false, cookie e sessione corrente,
  Origin, metodi/body bounded, propagazione errori attesi senza dettagli SQL.

## Terzo blocco implementato localmente

- Bozza `sql/dice/004_custom_dice_face_storage.sql`: blob privati ottimizzati
  (fino a 512 px, 128 KiB, statici), lease per singolo caricamento, dedup per
  campagna, link die_id/image_id, 24 ore di Undo e GC opportunistica.
- Ogni definizione con facce immagine richiede riferimenti Aruba della stessa
  campagna; la validazione sostituisce l'immagine con una faccia neutra prima
  del controllo geometrico. URL esterni, path locali e base64 non sono accettati.
- Identità privata: GM proprietario della campagna NON può leggere la libreria
  o i caricamenti in sospeso di un giocatore. Il blob condiviso deduplicato non
  diventa leggibile quando scade il lease di un altro utente.
- Bozza `sql/dice/005_published_dice_faces.sql`: il tiro in chat pubblica
  riferimenti alle facce usate nello snapshot; i membri della campagna possono
  leggere quelle immagini, gli altri no. I byte restano dopo modifica/eliminazione
  del dado finché esiste la pubblicazione. Tiri segreti non pubblicano facce.
- `dice-face-image-service.mjs`: upload/read/cancel/maintenance con byte bounds,
  MIME/digest verificati e autorizzazione corrente prima del 304.
- `dice-face-image-client.mjs`: ottimizzazione browser prima dell'upload,
  rilascio del solo lease di quel caricamento e risposta confermata.
- Flag separati default false: `AUTH_VTT_DICE_LIBRARY_CORE_ENABLED` e
  `AUTH_VTT_DICE_FACE_IMAGES_ENABLED`; il secondo richiede il primo e le
  migrazioni 004/005. Nessuna capability di ripristino completo.
- Il vecchio trasporto realtime dei tiri segreti è bloccato su Aruba; restano
  locali finché non esiste un canale GM autorizzato.

- SQL facce/GC PGlite: privacy, dedup, lease, late cancel, rollback atomico,
  undici byte usati da sei facce, Undo 24h, repair GC, quote, GC scadenza,
  privilegi runtime.
- SQL pubblicazione PGlite: autore non autorizzato, tiri segreti non pubblicati,
  lettura solo ai membri, conservazione snapshot, revoca e GC finale.
- API immagini: route assenti di default, cookie/Origin correnti, 304 dopo
  riautorizzazione, errori noti, nessun dettaglio SQL.
- Client facce: scope verificato, solo byte ottimizzati, lease corretto,
  rifiuto di url/payload estranei e risposte tardive/cambio campagna.
## Quarto blocco implementato localmente

- Il pannello Dadi originale e il configuratore usano ora adapter Aruba:
  libreria Custom, cartelle e facce immagine passano dal trasporto nativo.
  Il vecchio servizio diceFaceAssetService non resta nel bundle.
- Scope sessione/campagna e capability pubblicati dal bootstrap verificato;
  senza flag la libreria resta vuota/disabilitata, non usa Supabase e non
  inventa dadi locali come fallback autorevole.
- Messaggio "Cartelle e dadi Custom non sono ancora disponibili" rimosso;
  resta solo il vincolo esplicito sui tiri segreti locali.
- RIPRISTINO GENERALE NON ANCORA ONLINE: i contesti sono ricollegati nel
  sorgente; servono accettazione browser con capability abilitata e rilascio
  dedicato con SQL 002-005 e flag espliciti.

## Quinto blocco implementato localmente

- Note e Archivio/schede usano lo scope verificato e l'adapter nativo per la
  libreria Custom; il vecchio stub che restituiva liste vuote non è più usato
  in quei percorsi. I tiri veloci usavano già l'adapter del pannello Dadi.
- Cronologia e citazioni della chat consumano snapshot già presenti nei tiri;
  le facce immagine pubbliche restano autorizzate solo nella campagna.
- Hook di pubblicazione dello scope spostato prima dei return condizionali:
  evita errori di ordinamento degli hook React quando la sessione cambia.
- Browser Note/editor/immagini/mappa PASS con scope disabilitato: nessun
  Accesso alla libreria Custom senza capability, nessun fallback locale.

## Blocchi successivi, prima di un rilascio generale

1. Cartelle e ordinamento misto: implementati/testati localmente; restano
   rehearsal su clone reale e verifica browser quando il pannello verrà collegato.
2. Facce immagine: ottimizzazione browser e copia autorevole minima Aruba;
   deduplicazione senza copie per partecipante, lease/cancel, quote e GC;
   riferimenti da snapshot pubblicati in chat/Note/storico conservati.
   Non riutilizzare indiscriminatamente visual-assets o immagini private Note.
3. API/client core e immagini preparati con flag default false; completare
   adapter dei componenti originali, capability completa e pannello Dadi.
   Poi ricollegare tiri veloci, Note, Archivio, storico e chat.
   Nessuna dipendenza Supabase runtime.
4. Browser generale: crea/modifica/duplica/elimina, riapertura/cache,
   immagini facce, cartelle, formule e tiro; poi tiri rapidi.
5. Reintegrazione Note/Archivio e controllo completo dei punti d'uso sopra.
6. Pacchetto immutabile, baseline live, backup + restore su clone reale
   prima di apply privilegiato utente; accettazione GM/giocatore live.

I tiri segreti restano un vincolo distinto: non pubblicarli accidentalmente
nel ripristino del dado Custom né promettere un trasporto GM non implementato.
