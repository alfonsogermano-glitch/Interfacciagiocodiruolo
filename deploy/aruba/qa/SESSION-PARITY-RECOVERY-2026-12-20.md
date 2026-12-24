# Sessione di gioco — recupero parità Vercel → Aruba

Stato: **audit avviato; nessun rilascio autorizzato da questo documento**.
Obiettivo: recuperare comportamento, dati e grafica della Sessione originale,
con le sole eccezioni richieste (icone Phosphor e palette nero/oro).
I vecchi documenti che dichiarano «100%» per home/campagne non certificano la
Sessione: la loro copertura visiva elenca solo home, campaigns, campaign-home.

## Sorgenti e montaggio verificati

| Area | Origine | Attuale integrazione Aruba | Da provare prima del rilascio |
|---|---|---|---|
| Workspace GM | `src/app/components/session/SessionWorkspace.tsx` | `ArubaOriginalSessionWorkspace.tsx` monta l'originale e registra il runtime mappa | Pubblicazione, riconnessione, persistenza, undo/redo e isolamento tra campagne |
| Workspace giocatore | Stesso componente, `isOwner=false` | `ArubaOriginalPlayerSessionWorkspace.tsx`, con trasporto verificato | Visibilità fog/token/POI e impossibilità di scrittura GM |
| Trasporto mappa | `campaignChannel` originale | `ArubaSessionCampaignChannel.ts` + runtime WebRTC | Ingresso/uscita, perdita canale, refresh, GM/player simultanei |
| Documenti e scene | `useCampaignDocument`, `useActiveScene`, `entitiesService` | Alias Vite verso servizi Aruba | Revisioni, conflitti, scene pubblicate e media reali |
| Barra e pannelli | `SessionRightSidebar`, chat, schede, note, dadi, incontri, combattimento | `ArubaSessionRightRail` e pannelli originali con adapter distinti | Ogni azione e permesso per GM/giocatore |
| Chat pubblica/privata | Pannelli originali | Alias Aruba per chat, allegati, presenza e canale | Realtime, immagini, emoji/reazioni, privacy e storico |
| Dadi | Motore e pannelli originali | Adapter Aruba per formule, skin, facce, 3D e cronologia | Persistenza, autorizzazioni e sincronizzazione fra utenti |

## Invarianti prima di dichiarare parità

1. **Nessun fallback inventato**: qualsiasi funzione originale non ancora
   trasportata va elencata, non presentata come recuperata.
2. **Ruoli e dati**: prove con due account e due campagne distinte; un giocatore
   non riceve fog, token o documenti riservati al GM e non invia comandi GM.
3. **Mappa**: scenari ripetibili per layer, fog, luce/visione, token, disegni,
   POI, zoom, griglia, ordinamento, undo/redo, salvataggio e riconnessione.
4. **Sessione**: avvio, ingresso, uscita, terminazione, cambio campagna, F5,
   disconnessione WebRTC e rientro senza duplicare eventi o riprodurre tiri.
5. **Pannelli**: chat e allegati, note, schede, dadi/formule/3D, incontri,
   combattimento e fasi nello stesso contesto campagna del workspace.
6. **Aspetto**: confronto visivo originale/Aruba sui pannelli di Sessione,
   non solo sulle pagine di ingresso; desktop e mobile, con eccezioni palette
   nero/oro e icone Phosphor.
7. **Rilascio**: test locali, prova GM/player con dati isolati, verifica remota
   in sola lettura, backup e rollback; nessun deploy come prova di parità.

## Primo controllo eseguito

`node --test test/session-entry-ui.test.mjs test/session-dice-rail.test.mjs
test/chat-dice-realtime.test.mjs test/campaign-home.test.mjs`:
24 test passati. Sono test contrattuali mirati, **non** una prova end-to-end
della Sessione completa né della corrispondenza visiva.

## Secondo controllo — mappa e trasporto

 - 45 test di mappa, visibilità, autorizzazioni e WebRTC passati.
 - Il test combinato disabilita «Note» perché la **fixture** non espone le
   capability delle note: non è una conclusione sul prodotto. Rieseguito
   `browser-original-notes.mjs` sulla build servita da `/vtt/` con
   `HG_E2E_NOTES_ONLY=1`: passa il pannello Note originale con menu,
   nascondi/mostra, cestino e ripristino su API fixture isolate. Aggiornati
   nel test l'ingresso diretto dalla card campagna e l'aspettativa del colore
   distruttivo alla variabile Aruba corrente. La prova completa senza
   `HG_E2E_NOTES_ONLY` non è verde: il caso browser non autenticato è andato
   in timeout prima di montare la pagina; restano da isolare la causa e le
    azioni Note in Sessione live con due ruoli.
 - Aggiunto `HG_SESSION_NOTES_FIXTURE=1` alla prova browser combinata HTTPS/
   WebRTC. Con capability e note isolate, GM e player aprono e chiudono il
   pannello sia dalla Sessione sia dalla mappa; il DataChannel resta aperto.
   Entrambi leggono una nota condivisa, solo il GM vede quella privata. Nella
   vista mappa il GM crea una nota condivisa con `POST /vtt/campaign-notes`;
   dopo la riapertura il player la vede. Anche il player crea una nota
   condivisa con il proprio `creatorId`; dopo la riapertura la vede il GM.
   Passa insieme a tutte le fixture token/ritratto/touch/disegno/fog/layer.
   Il test ora determina se le sezioni catalogo sono aperte dal DOM prima di
   cliccare, evitando di chiuderle durante il caricamento asincrono.
   La privacy è qui simulata dalla
   fixture HTTP: resta da provarla, come le modifiche concorrenti alle Note,
   con backend SQL e due account isolati.
 - `HG_SESSION_CHAT_FIXTURE=1` abilita la chat pubblica nella stessa prova
   HTTPS/WebRTC: il GM invia un messaggio dal pannello mappa (`POST` con
   `senderId` GM), il player lo legge, risponde con il proprio `senderId`
   e il GM vede la risposta riaprendo Chat. La prova passa insieme alle
   fixture Note e mappa; non certifica push realtime della chat, allegati,
   reazioni, chat privata o durabilità PostgreSQL. Questi scenari restano
   aperti.
 - `node --test qa/session-private-chat-pglite.test.mjs` passa su PGlite
   isolato con GM, destinatario, terzo membro e outsider. Sotto il ruolo
   `hollowgate_api_runtime`, la funzione SQL autorizza la lettura del thread
   soltanto ai due partecipanti; un terzo membro attivo non lo legge, l'invio
   a un outsider o attraverso un'altra campagna è negato, e la revoca elimina
   lettura e nuovi invii al destinatario. Il ruolo runtime non può leggere
   direttamente la tabella privata. Con
   `HG_SESSION_PRIVATE_CHAT_FIXTURE=1` passa inoltre il browser combinato:
   GM e player aprono un thread privato preesistente, il player risponde
   tramite `POST .../chat/private`, e il GM vede la risposta solo riaprendo
   quel thread (non nel feed pubblico). La prova passa insieme alle altre
   fixture Sessione. Il terzo membro è coperto dal test SQL, non da una
   terza UI browser; presenza/push realtime e PostgreSQL server reale restano
   da verificare.
 - `HG_SESSION_DICE_ROLL_FIXTURE=1` nella prova combinata: il GM seleziona
   un dado nel tiro rapido pubblico; il `POST` chat contiene un roll col
   mittente GM e il player ne vede la card aprendo Chat. Un secondo tiro
   impostato «segreto» appare nello storico GM ma non aggiunge alcun
   messaggio alla chat pubblica fixture. Passa insieme a chat privata,
   Note e mappa; manca ancora la prova completa di formule, facce/3D e
   sincronizzazione realtime su backend persistente.
 - `HG_SESSION_ENCOUNTER_FIXTURE=1` apre «Incontri» e «Combatti» nel pannello
   GM con capability capitoli/scene/narrativa; il player non riceve i due
   comandi. Con `HG_SESSION_COMBAT_MUTATION_FIXTURE=1` il GM aggiunge un PG
   dal pannello Sessione (`PUT combat`), lo ritrova aprendo la mappa
   (`GET combat`) e avvia il combattimento (`PUT combat`, `inCombat:true`).
   La prova passa insieme alle altre fixture. Un controllo iniziale aveva
   dato un falso allarme: la condizione esterna del test saltava la creazione
   nella vista Sessione; una seconda asserzione cercava il nome come testo,
   mentre il tracker lo mostra nel valore di un input. Entrambe corrette
   prima di attribuire il risultato al prodotto. Restano incontri modificati,
   turni, condizioni e prova con database persistente.
 - Il tracker ora copre anche «Prossimo Turno» (con un solo PG, round 1→2)
   e «Termina Combattimento»: il documento torna a `inCombat:false`,
   `round:1`, conservando il combattente. Prova browser fixture superata.
 - `HG_SESSION_PHASE_FIXTURE=1` nella prova browser: il GM apre «Fasi di
   Gioco» dal menu GM fuori dalla vista Sessione, passa da Introduzione a
   Investigazione (`PUT phases`), torna al menu e rilegge la fase salvata.
   Verificato inoltre che il bordo cremisi originale non resta visibile
   nella palette Noir Aruba; override limitati a questa route, senza
   modificare il componente originale. Le fasi non compaiono nella rail
   Sessione: l'accesso passa dal menu GM. Prova su fixture, non ancora
   PostgreSQL server reale.
 - Approfondimento «Incontri»: `SceneEncounterManager` originale è un
   pannello consultivo, non modifica il documento `active-encounter`.
   La prova browser ora carica una scena fixture «Atrio incontro prova»,
   la seleziona e ne controlla titolo e descrizione; verifica che la sola
   consultazione non crei un documento incontro. Il primo tentativo ha
   scoperto una lacuna **della fixture**: mancavano le risposte narrative
   `clues`/`events`, quindi il caricamento aggregato delle scene falliva
   benché il titolo del pannello fosse visibile. Aggiunte risposte vuote
   autorizzate; passa anche l'intera prova combinata. Pubblicazione e
   gestione dell'incontro attivo restano scenari distinti da verificare.
 - `HG_SESSION_ACTIVE_ENCOUNTER_FIXTURE=1` prova il percorso GM nella
   mappa originale: selezione scena, avvio (`PUT active-encounter`),
   pausa, ripresa e termine; il documento include gli ID del PNG e del
   Mostro collegati e viene rimosso al termine. È emerso e corretto un
   gap reale del boundary Aruba: `sceneEncounter.ts` ricadeva su
   `localStorage` perché il client Supabase legacy era bloccato; ora usa
   soltanto gli endpoint narrativi Aruba autorizzati. L'adapter converte
   anche le relazioni camelCase dell'API in `chapter_id`/`scene_id`/
   `environment_id` richieste dalla funzione originale. Passano build
   e prova browser con tutte le fixture combinate. La prova riguarda le
   scritture GM in una fixture HTTP: non certifica ancora la vista di
   stato incontro del giocatore né durabilità PostgreSQL/realtime.
 - Estesa la stessa prova alla proiezione player: dopo l'avvio il canale
   WebRTC fixture consegna la scena selezionata al giocatore, ma nessun
   frame di quella scena contiene l'ID del Mostro nascosto incluso nel
   documento GM `active-encounter`. Il player continua a non richiedere
   documenti owner. Passa anche con tutte le fixture combinate. Questo
   prova la pubblicazione/riservatezza della scena nella fixture, non
   una UI player dello stato `running`/`paused` dell'incontro né push
   persistente su PostgreSQL server reale.
 - Classificazione preliminare del gate `npm test` del 21 dicembre:
   i sette fallimenti sono test statici in
   `campaign-character-groups.test.mjs` (1),
   `character-premade-toggle.test.mjs` (1),
   `characters-visual-grouping.test.mjs` (2),
   `player-premades-visibility.test.mjs` (1) e `pilot.test.mjs` (2).
   Riguardano gruppi/premade dei personaggi, inset CSS della libreria,
   geometria Home e avvio wizard globale; non esercitano le interazioni
   della mappa. Non sono ancora classificati come falsi positivi:
   richiedono confronto UI/comportamentale prima di cambiarne le
   asserzioni o di considerare verde il gate completo.
 - 22 dicembre, verifica browser pubblica: aperti
   `https://hollowgate.vercel.app/` e `https://www.hollowgate.quest/`;
   entrambi mostrano «Accedi/Registrati», senza una sessione di test
   autenticata disponibile nel browser. Nessun confronto della Sessione
   dietro login è stato eseguito: per questa fase occorrono account
   **sintetici di prova** GM/player su entrambe le installazioni o
   l'accesso manuale dell'utente in tab dedicate, senza condividere
   password nella chat e senza usare campagne di produzione.
 - Sessione autenticata sul dominio Aruba, campagna «test» autorizzata
   dall'utente: il pulsante «Avvia sessione» risulta disabilitato.
   Lettura del solo bootstrap corrente (nessun segreto riportato):
   `backend: aruba-staging`, `capabilities.gameSession: false`, mentre
   chapters/scenes/documents sono abilitati. Perciò **non è possibile**
   fare oggi la prova GM↔player live su `www.hollowgate.quest`, anche con
   due browser isolati. Non attivare la flag in produzione prima di un
   rilascio controllato e del confronto su ambiente di test. Non è
   stato modificato alcun dato della campagna «test».
 - Il blocco PostgreSQL server persiste: nessun listener su
   `127.0.0.1:15432`, nessun `postgres`/`pg_ctl`/`initdb` nel PATH;
   `com.docker.service` risulta fermo. Nessun dato di produzione usato
   e nessun servizio avviato.
 - **Note concorrenti, rischio aperto:** `campaign-notes-service.mjs` non
   accetta una revisione attesa nel `save`; la funzione
   `save_member_campaign_note` in SQL 043 non fa compare-and-swap sul
   contenuto. Aggiunta e superata una riproduzione PGlite isolata in
   `qa/note-author-visibility-pglite.test.mjs`: su una nota condivisa
   dell'autore player, il GM salva un titolo nuovo, poi un salvataggio
   player basato su snapshot obsoleto lo sovrascrive. Il diniego al GM
   per cambiare la privacy dell'autore continua a funzionare. Questo
   test documenta **last-write-wins**, non prova sicurezza delle
   modifiche concorrenti; servono contratto di revisione, migrazione
   SQL/HTTP e comportamento UI di conflitto prima di dichiarare
    chiusa la lacuna. Nessun dato di produzione utilizzato.
  - Ricontrollo 22 dicembre: eseguito davvero il test PGlite (con
    `HG_PGLITE_MODULE` impostato; senza la variabile il runner lo
    segnala come SKIP): **1/1 PASS**, inclusa la riproduzione della
    sovrascrittura. Il percorso UI Aruba accoda i salvataggi per nota
    soltanto nel singolo browser (`ArubaCampaignEntityTabs.ts`), mentre
    `campaign-notes-client.mjs` invia PATCH senza versione; il servizio
    accetta solo titolo/contenuto/posizione/visibilità e la funzione SQL
    usa `updated_at=now()` senza confronto. La coda locale non risolve
    due editor distinti. La correzione deve includere una revisione
    monotona persistita e controllata atomicamente in SQL (evitare un
    confronto con timestamp troncati al millisecondo), risposta HTTP
    409 e UI che **mantenga il testo non salvato** e mostri il conflitto
    senza ricaricare la nota. Testare anche due scritture concorrenti
    effettive su PostgreSQL, oltre al caso sequenziale PGlite.
 - 22 dicembre: Docker Desktop è stato avviato e ha risposto
   temporaneamente; creato un container nuovo `hg-session-parity-qa-20261221`
   con immagine `postgres:17`, **senza volume**, porta pubblicata solo su
   `127.0.0.1:15432`. Il daemon si è arrestato prima della prima migrazione
   SQL, quindi nessuna prova browser su PostgreSQL è stata eseguita e non
   va dichiarata superata. Lo scenario reale ora rifiuta un database che
   contenga anche un solo utente o campagna prima di creare le due
   identità sintetiche; `node --check` passa. Prima del prossimo tentativo
   occorrono daemon stabile, container nuovo e schema di test applicato,
   senza riutilizzare dati preesistenti.
 - **Aggiornamento 22 dicembre, prova reale PASS:** il daemon è tornato
   disponibile; un nuovo container `hg-session-parity-qa-20261222`
   (`postgres:17`, nessun volume, binding `127.0.0.1:15432`) ha ricevuto
   lo schema Aruba e database vuoti distinti per ciascun tentativo. Le
   migrazioni `037` (riservata a `hollowgate_auth_test`) e `040` (dipende
   da tabelle legacy `npcs` assenti nello schema nativo) non sono state
   applicate; le altre necessarie allo scenario sono passate.
   `browser-combined-session-real-db.mjs` passa con due account sintetici
   distinti, cookie separati, API HTTPS reali, PostgreSQL server e
   signaling WebSocket/WebRTC locale: bootstrap GM/player, accesso
   Sessione, pannelli Incontri/Combatti, pubblicazione Capitolo/Scena,
   ricezione DataChannel, refresh/riconnessione player, diniego owner-only
   e revoca membership. I primi tentativi fallivano su selettori della
   UI cambiati (card campagna e pannello Schede giocatore), non su
   asserzioni di persistenza; corretti nel test. Il test ora richiede
   esplicitamente zero utenti e zero campagne prima di inserire fixture.
   **Non** certifica TURN pubblico, push chat/Note, loro durabilità,
   concorrenza Note o confronto visivo autenticato; nessun rilascio.
 - Gate complessivo rieseguito il 22 dicembre: **703/710 passati, 7
   falliti** (log `Temp/opencode/hg-pilot-full-test-20261222.log`).
    Sono sette casi statici su catalogo/precompilati, geometria Home,
    ingresso wizard globale e inset CSS; **non esercitano la Sessione
    di gioco**. Chiarimento dell'utente: la gestione Personaggi Aruba
    è stata aggiornata intenzionalmente e deve rimanere invariata.
    Questi test storici non sono criteri di parità della Sessione;
    il risultato 703/710 resta riportato come dato della suite
    complessiva, senza richiedere il ritorno al vecchio catalogo.
  - I sette fallimenti richiedono anche geometrie Home e forme del
    catalogo anteriori agli aggiornamenti Aruba; non ripristinare
    automaticamente quei layout e non cambiare Personaggi per soddisfare
    la suite storica. Separare i gate della Sessione dai gate generali.
 - Gate push HTTP mirato: `node --test test/campaign-stream-http.test.mjs
   test/chat-presence.test.mjs` in `apps/aruba-api` passa (6/6). Copre
   due sessioni autenticate, invalidazioni SSE pubbliche/private,
   isolamento del privato e chiusura alla revoca su bus simulato;
   **non** prova browser realtime con PostgreSQL server e non chiude
   la lacuna dei messaggi che appaiono senza riaprire Chat.
 - Esteso e ripetuto con esito PASS
   `apps/aruba-vtt-pilot/test/browser-combined-session-real-db.mjs`:
   il GM invia in Chat, il player apre il pannello e legge il messaggio,
   risponde con `POST` reale (HTTP 201), la lettura SQL autorizzata
   restituisce i due mittenti corretti e il GM vede la risposta
   riaprendo Chat. La prova usa due cookie/contesti Chromium distinti,
   API HTTPS e PostgreSQL server usa-e-getta; il container senza volumi
   è stato fermato. Conferma durabilità e scambio bidirezionale, **non**
   push immediato mentre il pannello rimane aperto.
 - Aggiornamento push immediato: stessa prova PostgreSQL server/HTTPS
   estesa con tre bus reali `LISTEN/NOTIFY` (`campaign`, `chat`,
   `private-chat`), configurati come in `apps/aruba-api/src/index.mjs`.
   **PASS**: entrambi i pannelli Chat rimangono aperti; il messaggio
   player provoca una GET autorizzata nel browser GM e compare senza
   riaprire, quindi il messaggio GM provoca una GET nel browser player
   e compare allo stesso modo. Il test continua a verificare mittenti
   e persistenza SQL. Questa prova chiude il gap del push immediato
   della chat **pubblica nell'ambiente locale isolato**, non verifica
   private chat/Note realtime sul server né il deploy pubblico.
 - Gate ricalcolati dopo richiesta di parità completa: la build VTT
   (`npm run build`) passa. La suite API completa passa **385/385**
   soltanto con `HG_PLAYWRIGHT_MODULE` indirizzato al modulo Playwright
   installato per la QA; senza la variabile fallisce importando
   `playwright-core` in `test/browser-realtime-proxy.mjs`. La suite VTT
    rimane **703/710**: i sette fallimenti su Home/catalogo/wizard non
    sono fallimenti della Sessione né motivano un rollback delle nuove
    regole Personaggi. Il browser
   Vercel/Aruba autenticato non fornisce ancora una Sessione comparabile
   su campagne sintetiche in entrambi gli ambienti; la Sessione sul
   dominio Aruba espone `gameSession:false`. Build e unit test verdi
    **non** equivalgono a parità funzionale/visiva della Sessione.
  - Correzione del perimetro concordato: il confronto in sola lettura
    delle pagine globali Vercel/Aruba aveva rilevato filtri Personaggi
    diversi e geometria Home diversa; **sono aggiornamenti intenzionali
    fuori dalla Sessione**. Non ripristinare filtri, paginazione o layout
    Personaggi del vecchio sito. Per la Sessione confrontare solo mappa,
    Note, chat, dadi, incontri, combattimento e i relativi flussi GM/player.
  - Gate mirato alla Sessione rieseguito separatamente: i file
    `*.test.mjs` in `apps/aruba-vtt-pilot/test` il cui nome contiene
    `session|chat|note|encounter|map|dice|presence|scene` passano
    **317/317** (`Temp/opencode/hg-session-scoped-tests-20261222.log`).
    È una selezione di unit/contract test per nome, non un certificato
    di copertura esaustiva o di parità visiva. I sette casi della
    suite globale restano fuori da questo gate e non giustificano
    modifiche alle nuove regole Personaggi.
  - Chat privata aggiunta alla prova **Chromium + HTTPS + PostgreSQL
    server** con due utenti e bus `LISTEN/NOTIFY` reali: PASS. GM e
    player aprono la stessa conversazione; il player risponde e il GM
    riceve il push a pannello aperto, poi il GM risponde e il player
    riceve il push a pannello aperto. La risposta rimane fuori dalla
    chat pubblica; rilettura SQL verifica mittente e destinatario.
    Dopo refresh e riconnessione, il player ritrova il messaggio;
    dopo revoca membership, `GET .../chat/private` restituisce
    `200 {messages:[]}` come previsto dalla funzione SQL
    `list_private_chat` (non 404), senza esporre contenuto. Database
    isolato nuovo per ogni tentativo, container senza volumi fermato.
    Non dimostra ancora allegati/reazioni private sul dominio, né
    la parità visiva Vercel/Aruba.
  - Note della Sessione aggiunte alla prova reale con il **pannello
    originale** abilitato insieme ai servizi Note/cartelle: GM e
    player aprono il pannello nel workspace mappa; vedono la nota
    condivisa ma soltanto il GM vede quella `gm`. Entrambi creano
    una nota con HTTP 201 e autore SQL corretto. Il GM apre il
    contenitore condiviso, crea la prima sotto-tab e scrive nel
    TipTap: PATCH 200 al documento figlio; il player vede il
    contenuto autorizzato. Dopo refresh/riconnessione, il player
    rilegge lo stesso testo; dopo revoca la lista Note è vuota.
    **PASS** su Chromium/HTTPS/PostgreSQL server isolati. Il primo
    tentativo del test cercava erroneamente un editor nella nota
    radice, che nel modello originale è un contenitore: corretto
    il test, non il prodotto. Questa prova **non** risolve le
    modifiche concorrenti né dimostra push Note cross-browser.
  - Analisi del push Note: `src/app/components/session/shared/useEntityTabs.ts`
    nel vecchio sito sottoscrive `useCampaignChannel` e applica i
    broadcast di `entity_notes` per altri browser, filtrando entità e
    timestamp e proteggendo le modifiche locali recenti. L'adapter
    `apps/aruba-vtt-pilot/src/ArubaCampaignEntityTabs.ts` sottoscrive
    soltanto `campaign-notes-events.mjs`, cioè `window.dispatchEvent`
    nel **medesimo tab**; nessuna notifica PostgreSQL→SSE per
    `campaign_notes` è installata. Il test reale sopra apre la nota
    player *dopo* il salvataggio GM, quindi non dimostra l'aggiornamento
    mentre entrambi hanno l'editor aperto. **Gap di parità confermato
    dall'architettura**, non coperto dai test PASS. Non introdurre
    polling o refresh cieco: progettare invalidazione post-commit
    autorizzata per campagna e ri-lettura che preservi bozze locali,
    con test a due browser, permessi, revoca e salvataggi incrociati.
  - Prima componente strutturale del push Note **solo locale, non
    rilasciata**: nuova migrazione
    `sql/082_vtt_campaign_note_change_events.sql` collega Note e
    cartelle all'esistente trigger `notify_campaign_change`.
    Eventi PostgreSQL sono post-commit e contengono esclusivamente
    l'UUID campagna; lo stream SSE autorizzato resta l'unico punto
    di distribuzione. La prova reale ora richiede SQL 082 e verifica
    con listener PostgreSQL che una modifica Note annullata con
    `ROLLBACK` non emetta nulla (barriera su canale indipendente),
    mentre la creazione/scrittura confermata emette solo l'UUID
    campagna. **PASS** in container PostgreSQL usa-e-getta. La UI
    non è ancora sottoscritta a questi eventi: non dichiarare push
    Note completo finché bozza locale, salvataggi incrociati e
    permessi sono coperti.
  - Contratto SQL per Note concorrenti **solo QA, non rilasciato**:
    `sql/083_vtt_campaign_note_revisions.sql` aggiunge una revisione
    monotona `bigint` incrementata su ogni UPDATE, una lettura
    autorizzata dalla lista Note esistente e un salvataggio guardato.
    Quest'ultimo prende il lock della riga, riusa la routine originale
    (con privacy/immagini/dadi) e annulla l'intera istruzione in caso
    di versione obsoleta; il rifiuto SQL è `HG001`. Prova ripetibile
    `qa/campaign-note-revision-postgres.mjs` **PASS** su database
    PostgreSQL usa-e-getta vuoto: due writer simultanei producono
    una revisione confermata e un conflitto; solo il vincitore invia
    una invalidazione dopo commit, senza payload Note. Non membro e
    giocatore revocato non leggono la revisione e non salvano.
    **Non** cablare SSE/HTTP/UI finché tutti e tre non mantengono
    l'editor non salvato in caso di 409; al momento la UI usa ancora
    il protocollo precedente e il gap è aperto.
  - Contratto HTTP Note guardato, **disattivato per impostazione
    predefinita**: `AUTH_VTT_CAMPAIGN_NOTE_REVISIONS_ENABLED=true`
    richiede SQL 083 all'avvio. Le letture autorizzate includono la
    revisione come stringa decimale (senza perdita di precisione);
    PATCH richiede la revisione esatta, restituisce la nuova revisione
    su successo e `409` senza contenuto remoto su snapshot obsoleto.
    Test service/HTTP **21/21 PASS**; prova integrata su PostgreSQL
    vuoto **PASS** per PATCH obsoleto e corrente. Il flag **non va
    attivato** finché il client/editor non invia la revisione e non
    conserva le bozze nei conflitti; il vecchio percorso resta attivo
    senza flag. Queste prove non equivalgono a parità Sessione.
  - Trasporto client Note revisionato **solo locale**: GET/POST
    validano la revisione decimale; l'adapter originale la conserva;
    il PATCH la invia solo quando disponibile e verifica la nuova
    revisione confermata. Un `409` del PATCH guardato produce un
    errore tipizzato, senza contenuto remoto. Test client **9/9 PASS**
    incluso round-trip oltre `Number.MAX_SAFE_INTEGER` e regressione
    del protocollo senza flag. Il hook `ArubaCampaignEntityTabs.ts`
    non usa ancora il token restituito per aggiornare in sicurezza
    la coda, non blocca le scritture successive al conflitto e non
    offre un flusso esplicito di recupero della bozza: **non attivare
    il flag** e non collegare il push Note finché questo gate rimane.
  - Primo adattamento della coda editor, **non ancora certificato**:
    `ArubaCampaignEntityTabs.ts` avanza il solo token di revisione
    dopo ogni conferma senza rimpiazzare il contenuto ottimistico;
    un `409` congela le scritture successive per quella Nota e
    mantiene la bozza nei refresh interni. La duplicazione prende
    la nuova revisione confermata. Build VTT **PASS**; manca ancora
    una prova browser concorrente con due editor aperti, un comando
    esplicito di confronto/recupero della bozza e la verifica di
    revoca durante la rilettura. Il flag server rimane spento:
    non interpretare la build come prova di assenza di perdita dati.
  - Rilettura autorizzata: `campaign-note-snapshot.mjs` mantiene la
    bozza protetta soltanto se la GET restituisce ancora quella Nota;
    una Nota assente per revoca/privacy non ricompare nella UI a
    causa della cache ottimistica. Test unitari trasporto/snapshot
    **10/10 PASS**. Rimane il problema di prodotto: una bozza non
    confermata su una Nota revocata non ha ancora un recupero sicuro
    per l'utente. Non considerare il conflitto risolto né attivare
    flag/push senza prova browser completa.
  - Prova browser guardata **PASS** con `HG_QA_NOTE_REVISIONS=1`,
    SQL 082/083, Chromium GM/player separati, HTTPS API e PostgreSQL
    reale: la sotto-tab creata dal player è aperta in entrambi i
    browser; il GM salva, il PATCH player sullo snapshot vecchio
    risponde `409`; l'editor player conserva il testo, non invia
    ulteriori PATCH automatici e la GET SQL conserva il vincitore GM.
    La prova usa una sotto-tab **di proprietà player**: una sotto-tab
    creata dal GM è correttamente in sola lettura per il player.
    Con lo stesso asset QA, un'ulteriore modifica GM a una nota
    condivisa compare nel pannello player già aperto via PostgreSQL
    NOTIFY → SSE → GET autorizzata, senza riaprire il pannello.
    L'adapter sottoscrive il canale SSE condiviso solo quando la API
    restituisce revisioni; il ramo legacy senza flag passa ancora
    l'intera prova browser. Build VTT PASS; container QA fermato.
    **Restano aperti** il recupero esplicito della bozza se il pannello
    viene chiuso, il caso revoca durante editing, TURN pubblico,
    confronto visivo autenticato Vercel↔Aruba e deploy controllato.
  - Recupero esplicito **parziale**: in caso di `409`, la barra
    sotto-tab espone `Scarica bozza prima di chiudere`, attivato
    soltanto per la Nota in conflitto. Scarica JSON TipTap e titolo
    correnti su azione dell'utente, senza storage browser permanente
    né invio server. La prova Chromium a due ruoli legge il file
    scaricato e conferma che contiene l'ultima bozza del player,
    non il testo del GM. **PASS** con PostgreSQL reale. Non esiste
    ancora reimportazione né merge automatico: chiudere prima di
    scaricare può ancora perdere il lavoro locale. Nessuna promessa
    di recupero automatico o parità completa.
  - Distinzione errori `409`: il solo conflitto SQL `HG001`
    diventa HTTP `{code:"NOTE_REVISION_CONFLICT"}`; quota immagini
    e altri `409` non congelano erroneamente la coda come conflitti
    di versione. Test API **21/21** e client/snapshot **10/10 PASS**.
    La prova PostgreSQL integrata ora verifica anche il codice HTTP;
    rivedere sul container isolato prima di abilitare il flag.
  - Bozza in conflitto alla chiusura del pannello: vault **solo in
    memoria del tab**, indicizzato da utente/campagna/Nota; una
    nuova GET autorizzata deve includere la Nota prima che la bozza
    venga riproposta. La GET che non la include elimina la bozza
    dallo scope relativo (revoca/privacy); nessun `localStorage` o
    `sessionStorage`. Prova Chromium reale PASS: player chiude e
    riapre il pannello dopo `409`, rivede l'ultima bozza e il
    pulsante di esportazione; il testo GM resta nel DB. Test unitari
    client/snapshot/vault **11/11 PASS**, build VTT PASS. Un
    **refresh della pagina o chiusura del tab** cancella comunque
    il vault: l'avviso invita a scaricare il file prima di farlo.
    Non esistono merge o reimport automatici; la revoca durante
    l'editing richiede ancora prova browser dedicata.
  - Revoca **durante** un conflitto ora coperta: primo run guardato ha
    rivelato che il workspace mappa si chiudeva ma il pannello Note
    già aperto manteneva la bozza visibile. L'adapter revisionato
    usa la perdita di presenza/SSE per eseguire una nuova GET
    autorizzata; la GET vuota rimuove Nota, bozza volatile e comando
    download. La prova Chromium+HTTPS+PostgreSQL è stata ripetuta
    con due browser, writer GM confermato, PATCH player `409` e
    revoca membership: testo e download spariscono dalla UI, e
    le Note API rimangono vuote. **PASS**; anche il percorso legacy
    senza flag PASS su schema isolato nuovo. Nessun deploy eseguito.
  - Ricognizione browser autenticato, su indicazione dell'utente:
    quattro tab OpenCode disponibili (due Vercel, due Aruba), entrambe
    le coppie con identità GM Alfonso. Vercel elenca campagne
    esistenti `La scuola degli Orrori`, `La notte più buia` e una
    partecipazione a `DNGN`; la prima mostra `Avvia sessione`
    abilitato ma segnala che una sessione precedente è stata chiusa
    per inattività. **Non** è stata avviata una sessione su quelle
    campagne, né creato/modificato alcun dato. Su Aruba la campagna
    `test` (autorizzata per QA) mostra `Avvia sessione` disabilitato;
    `GET /vtt/bootstrap` autenticato risponde HTTP 200,
    `backend: aruba-staging`, `capabilities.gameSession: false`.
    Queste tab confermano l'accesso GM ma **non** forniscono una
    Sessione Aruba pubblica né contesti player e campagne sintetiche
    equivalenti: confronto visivo autenticato e TURN restano
    bloccati, non PASS.
  - Con consenso esplicito dell'utente, avviata **temporaneamente**
    la Sessione GM Vercel nella campagna esistente
    `La scuola degli Orrori`, osservata dopo il caricamento della
    mappa: workspace live con Capitoli/Scene, `Preludio`, mappa
    bloccata, toolbar Muovi/Seleziona/Griglia/Misura/Disegna/PDI/
    Nebbia/Muri/Puntatore e rail Chat/Schede/Note/Dadi/Incontri/
    Combatti. Screenshot di riferimento acquisito nella tab
    OpenCode. Nessun incontro, spostamento token o modifica mappa
    eseguiti. La Sessione è stata **terminata subito dopo** e il
    pulsante `Avvia sessione` è tornato disponibile. Questa è una
    baseline GM reale di Vercel, **non** una prova comparativa:
    il dominio Aruba mostra ancora `gameSession: false`, quindi
    manca una Sessione Aruba autenticata da affiancarle.
  - Diagnosi dell'ingresso pubblico: il bottone non è rotto; l'API
    registra `gameSessionBootstrap` solo con
    `AUTH_VTT_GAME_SESSION_ENABLED=true`, che a sua volta richiede
    signaling autenticato. Il deploy pubblico restituisce
    `capabilities.gameSession:false`, quindi il client disabilita
    correttamente `Avvia sessione`. Non alterare la UI per aggirare
    la capability. Il profilo TURN opt-in è dichiarato **non
    distribuito** in `deploy/aruba/turn/README.md`: DNS/IP pubblico,
    certificato, due copie del segreto con owner distinti, firewall
    host/provider e test relay PC/Android vanno verificati dal VPS
    prima di abilitare TURN. Esiste un edge isolato su loopback
    (`compose.staging-edge-isolated.yaml`, 127.0.0.1:8443), ma il
    suo `Caddyfile.staging-isolated` consente solo un sottoinsieme
    delle API VTT e non costituisce ancora un deploy della Sessione
    con signaling/TURN. L'abilitazione sul dominio pubblico senza
    questi prerequisiti violerebbe il gate di parità.
  - Preparazione dell'edge di **prova isolata**, senza toccare quello
    in uso: `qa/prepare-isolated-session-gateway.py` genera un nuovo
    candidato dal Caddyfile privato, rifiuta input pubblico/non
    autenticato/già modificato e non sovrascrive alcun file. Il
    candidato passa Caddy 2.10.2 `adapt` con segreto QA sintetico;
    `qa/test_prepare_isolated_session_gateway.py` passa 2/2.
    Mantiene Basic Auth e asset statici separati; `/vtt/*` non statico
    va al backend, comprese richieste PATCH, stream SSE, WebSocket
    `/vtt/signaling` e POST `/vtt/ice-credentials`. **Non** è stato
    distribuito o verificato sul VPS: serve controllo delle route
    effettive, del database isolato, del certificato e del TURN
    pubblico prima di avviare qualsiasi container remoto.
  - Gateway privato provato anche **in esecuzione**, non soltanto
    validato staticamente: `qa/isolated-session-gateway-smoke.mjs`
    genera il medesimo candidato, avvia Caddy 2.10.2 usa-e-getta
    su `127.0.0.1:18080` con Basic Auth sintetico e backend stub
    locale; verifica 401 per API e asset senza credenziali,
    `/vtt/` e asset statici serviti senza passare al backend,
    GET bootstrap, POST ICE, PATCH campagna, SSE e HTTP 101 upgrade
    WebSocket `/vtt/signaling`. **PASS**, container fermato e
    credenziale QA temporanea eliminata. È una prova di ingress,
    **non** della API reale attraverso Caddy né di TLS, certificato,
    TURN o pubblicazione Aruba. Il gateway pubblico non è stato
    modificato.
  - Chat Sessione, allegato/reazione aggiunti alla stessa prova reale:
    il GM seleziona un file sintetico dall'input del pannello Chat,
    riceve HTTP 201 sia per i byte sia per il messaggio, e il player
    vede il file senza riaprire Chat. Letture HTTPS GM/player
    restituiscono byte identici a quelli caricati; dopo la revoca il
    player riceve 404 sul contenuto. Una reazione inviata dall'account
    player via endpoint autorizzato persiste nella lettura GM e
    provoca invalidazione GET immediata nel browser GM. **PASS** con
    PostgreSQL server isolato. Distinzione: l'upload dell'allegato è
    stato azionato nella UI; il toggle della reazione via HTTP,
    non cliccando il selettore emoji. Non certifica ancora UX della
    reazione né allegati nelle conversazioni private.
  - Aggiornamento reazione UI: la stessa prova reale ora esegue
    hover sul messaggio nel pannello Chat player, apre «Menu azioni»,
    «Reagisci con emoji», cerca «pollice in su» e seleziona l'emoji.
    Verifica HTTP PUT 200, persistenza SQL, invalidazione GET e badge
    visibile nel pannello GM aperto; dopo refresh/riconnessione del
    player verifica di nuovo il badge. **PASS**; la precedente
    distinzione «toggle solo via HTTP» è superata. Restano fuori
    allegati privati, confronto visivo autenticato e Note concorrenti.
  - Allegato **chat privata** aggiunto alla prova reale: il GM seleziona
    un file sintetico dall'input della conversazione privata, ottiene
    201 per byte e messaggio; il player vede il file via push senza
    riaprire il thread. SQL conferma mittente/destinatario e nessuna
    voce nella chat pubblica; entrambe le identità leggono gli stessi
    byte HTTPS. Il file è ancora visibile dopo refresh/riconnessione
    del player; dopo revoca la lettura dei byte dal cookie player
    restituisce 404. **PASS** con PostgreSQL server isolato; non è una
    prova del deploy pubblico o della parità visiva Vercel/Aruba.
 - `note-author-visibility-pglite.test.mjs` passa su PGlite isolato. Oltre
   ai controlli preesistenti (privacy dell'autore, transizione atomica GM,
   figlio privato), ora verifica esplicitamente che la nota GM non sia
   elencata al membro attivo, che l'estraneo non elenchi note condivise e
   che il membro revocato non le elenchi più. Questo prova le funzioni SQL,
   non la continuità live della Sessione su PostgreSQL server reale.
- Corretto il consumer `ArubaSessionActiveScene`: rifiuta pubblicazioni di
  altre campagne; un caricamento GM tardivo non può sovrascrivere una scena
  ricevuta nel frattempo dal canale. Due test aggiunti.
- Anche il ripristino del documento GM applica ora il filtro di campagna e
  struttura già usato per il canale; aggiunto un test per documento estraneo
  o malformato. Passano 10 test mirati e `tsc --noEmit`.
- Il test Chromium simultaneo `browser-shipping-session-map-ui.mjs` è passato
  con Chromium e Playwright installato **solo in Temp/opencode**: ingresso
  GM/giocatore, readiness verificata dal pulsante `Apri mappa` abilitato,
  pannelli in entrambe le viste, 24 screenshot (6 viewport × 2 ruoli ×
  campagna/mappa), DataChannel conservato durante il cambio pannello e revoca
  giocatore. Screenshot in `Temp/opencode/hg-session-parity-shots`.
  La fixture disabilita capitoli/scene e libreria formule: le catture mostrano
  «In attesa della mappa», non provano pubblicazione o modifica di una mappa
  reale. Selettori aggiornati alla UI attuale; le catture storiche sono intatte.
- Seconda esecuzione Chromium con `HG_SESSION_MAP_FIXTURE=1`: un capitolo con
  media locale viene pubblicato dal GM, il player riceve la revisione sul
  DataChannel verificato e monta `MapViewport`. Passano anche cambio pannelli,
  24 catture e revoca. Non verifica ancora mutazioni token/fog/layer né
  persistenza PostgreSQL. Il test usa un'immagine del sito come mappa fittizia.
- La fixture browser conserva ora i documenti GM in memoria: la stessa prova
  conferma `PUT active-scene` e successiva `GET` del capitolo pubblicato.
  Questo copre il contratto client di salvataggio/rilettura, **non** la
  durabilità del database né il ripristino dopo refresh.
- Con `HG_SESSION_MAP_FIXTURE=1 HG_SESSION_DRAW_FIXTURE=1`, Chromium esegue
  anche una modifica dalla toolbar GM: crea una linea, annulla, ripristina.
  Tre `PUT` distinti salvano `session-map-drawings`; il giocatore riceve in
  ordine la figura (stesso ID), la rimozione e il ripristino sul DataChannel.
  La verifica attende le risposte `PUT`, non soltanto il cambio di stato
  locale. Passa nella fixture HTTPS/WebRTC con due browser isolati.
- Con `HG_SESSION_FOG_FIXTURE=1`, la stessa prova copre «Copri tutta la mappa»
  e «Scopri tutta la mappa»: due `PUT session-map-fog`, stesso ID nebbia
  ricevuto dal player e successivo snapshot privo di quella nebbia. La
  combinazione disegno + undo/redo + nebbia passa. Fog parziale, esplorazione,
  token e ordine layer restano da coprire in browser.
- Con `HG_SESSION_PARTIAL_FOG_FIXTURE=1`, Chromium disegna anche una figura
  nebbia rettangolare parziale dal pannello GM: conferma `PUT session-map-fog`
  e lo stesso ID ricevuto nel payload giocatore. Passa insieme a disegno,
  undo/redo e fog totale; restano esplorazione e movimento/trasformazione fog.
- Con `HG_SESSION_LAYER_FIXTURE=1`, due disegni creati dal GM consentono
  l'azione «Livelli → In primo piano»: il test controlla che
  `session-map-object-order` cambi realmente, contenga entrambi gli oggetti
  e venga pubblicato al giocatore nello stesso ordine. La combinazione di
  layer, disegno, undo/redo, nebbia totale e parziale passa in Chromium.
- Con `HG_SESSION_TOKEN_FIXTURE=1`, il GM carica due token dal proprio
  documento: uno `visible:true` arriva al giocatore, l'altro `visible:false`
  non attraversa mai il DataChannel. `hiddenFromPlayers` **non è** il flag di
  visibilità del token posizionato: nasconde la scheda sorgente nel catalogo,
  come stabiliscono i contratti originali. Non modificarne la semantica.
- Con `HG_SESSION_TOKEN_TOGGLE_FIXTURE=1`, il GM usa il menu del token per
  mostrare e poi nascondere la pedina: due salvataggi `session-map-tokens`,
  apparizione e rimozione negli snapshot giocatore. La prova combinata con
  disegni, layer e fog passa; l'ordine del player esclude il token nascosto.
  Creazione token da drag/drop resta aperta.
- Con `HG_SESSION_TOKEN_MOVE_FIXTURE=1` e
  `HG_SESSION_TOKEN_RESIZE_FIXTURE=1`, il GM trascina la pedina pubblica e ne
  modifica la dimensione dalla maniglia della UI: ciascuna azione salva nuove
  coordinate/dimensione nel documento proprietario e pubblica gli stessi
  valori al giocatore. Con `HG_SESSION_TOKEN_ROTATE_FIXTURE=1` verifica anche
  l'angolo salvato e ricevuto. La prova con **tutte** le opzioni mappa attive
  passa in Chromium; restano creazione dal catalogo e rientro reale.
- **Creazione token ripristinata per PG GM:** la prova
  `HG_SESSION_TOKEN_CREATE_FIXTURE=1` aveva evidenziato che «Schede» mostra
  il PG ma non la sorgente di drag originale. Il pannello Aruba espone ora
  un handle sul ritratto PG e lo collega a `dropSessionMapToken` del
  `MapViewport`; durante il gesto il pannello lascia attraversare il
  puntatore e si attenua, quindi il drop è accettato soltanto sulla mappa.
  Chromium verifica il gesto reale, il `PUT session-map-tokens` con
  `entityId` della scheda e la pubblicazione al player. Passa anche la prova
  combinata con tutti gli altri scenari mappa, build, TypeScript e 10 test
  mirati. Il drag è esteso a PNG e Mostri dal catalogo Aruba: un PNG visibile
  arriva al player, un Mostro nascosto genera un token GM `visible:false`
  e non attraversa mai il DataChannel. Anche la prova combinata con entrambi
  passa. In viewport 390×844 il drag PG attraversa il pannello attenuato e
  crea un nuovo token. Con `HG_SESSION_TOUCH_TOKEN_FIXTURE=1` passa anche
  `Input.dispatchTouchEvent` di Chromium (touchStart/move/end nativi), non
  solo il mouse in viewport stretto. Una verifica successiva ha individuato
  la vera causa della mappa GM alta ~95 px: il wrapper Aruba della mappa
  collassava all'altezza intrinseca dell'immagine, anche con l'albero nascosto.
  `styles.css` assegna ora `height:100%;min-height:0` al solo
  `.aruba-original-session-workspace`. La prova mobile misura l'aumento
  dell'area mappa dopo «Nascondi pannello Capitoli e Scene» e ripete il drop
  touch; passano build, TypeScript e scenario browser combinato con tutte le
   fixture mappa. Gli screenshot mobile sono aggiornati. Lo stesso wrapper è
   usato dal player: la prova a 390×844 richiede ora anche un viewport mappa
   giocatore alto più di 500 px. Resta il confronto
  visivo autenticato con Vercel; non attribuire più i 95 px al 38vh originale.
  Il token PG creato in
  questa fixture inizialmente non aveva ritratto dedicato. Ora il backend
  espone `/vtt/character-portrait/:id/image?campaignId=:id` tramite la
  stessa lettura SQL autorizzata dell'endpoint JSON, con cookie obbligatorio,
  risposta `private, no-store`, MIME limitato e `nosniff`. Il drag PG salva
  nel token solo l'URL se il ritratto è stato effettivamente caricato, non
  il base64. Passano i test HTTP (anche 404 su SQL che nega l'accesso) e la
  prova browser con ritratto fixture: il player carica l'immagine; dopo
  refresh GM il riferimento persiste e il player la rilegge. La fixture
  nega inoltre la rilettura (401) dopo revoca del player. La fixture
  HTTP/browser non sostituisce una verifica PostgreSQL isolata della
  membership e revoca; né un confronto visivo con un ritratto reale.
  Rieseguito anche `node --test qa/portrait-personal-fallback-pglite.test.mjs`
  in `deploy/aruba`: passa su database PGlite isolato. Esercita la funzione
  SQL `read_authorized_character_portrait` con ritratto personale e gestito,
  GM, membro, outsider, campagna diversa, revoca e account GM sospeso.
  Il nuovo endpoint immagine richiama lo stesso servizio/lettura SQL; questa
  prova non verifica però la catena HTTPS/WebRTC con PostgreSQL server reale.
- Prova aggiuntiva con `HG_SESSION_REFRESH_FIXTURE=1`: dopo `reload` GM e
  nuovo ingresso nella campagna, `GET active-scene` conserva il capitolo.
  La fixture non persiste invece lo stato del signaling live: la UI torna a
  «Avvia sessione» e non permette di certificare la riconnessione col player
  ancora collegato. Questa limitazione resta **aperta**; non interpretare il
  successo della rilettura documento come ripristino della sessione live.
- Ispezione screenshot GM: nell'originale montato restano un accento azzurro
  nell'albero del capitolo e il comando rosso «Termina sessione». Sono gap
  grafici rispetto alla palette nero/oro richiesta; evitare di dichiarare
  la parità estetica finché l'intera Sessione non è stata confrontata.
- Gli accenti azzurri dell'albero e il pulsante rosso di fine sessione sono
  ora sovrascritti nel solo wrapper Aruba con variabili della palette oro.
  Build e prova Chromium con capitolo fittizio passano; il test verifica
  anche i colori calcolati nel browser. Resta il confronto visivo completo
  degli altri pannelli, non solo questi elementi.
- Abilitato localmente PGlite da cache npm in `Temp/opencode`: passa il test
  SQL isolato `note-images-pglite.test.mjs`, compresi divieto di scrittura
  giocatore, persistenza del documento `session-map-drawings`, riferimento
  da `active-scene` e controlli di privilegio. Non equivale alla prova
  browser su PostgreSQL reale né copre token/fog/layer in sequenza end-to-end.
- La prova su PostgreSQL locale richiede un database isolato sulla porta
  15432; ricontrollato il 21 dicembre: nessun listener; Docker CLI presente
  ma daemon Docker Desktop non avviato. Non è stato avviato un servizio
  di sistema né toccata una base dati esistente. Nessun dato di produzione
  è stato usato come fixture.

## Gate di regressione complessivo

`npm test` nel pilot (rieseguito il 21 dicembre): **702/709 passati, 7 falliti**. I fallimenti attuali sono
asserzioni statiche sulle vecchie forme di catalogo/campagne e spaziatura
Panoramica (`campaign-character-groups`, `character-premade-toggle`,
`characters-visual-grouping` ×2, `pilot` ×2,
`player-premades-visibility`). Non sono fallimenti della prova mappa, ma
 impediscono di dichiarare verde l'intero gate. Sono asserzioni statiche
 sul codice sorgente, non prove browser: non classificarle come obsolete senza
 confronto comportamentale, né modificarle solo per far passare il gate.
 Log locale: `%LOCALAPPDATA%\Temp\opencode\hg-pilot-full-test-20261221.log`
 (codifica UTF-16LE prodotta dal redirect PowerShell).
