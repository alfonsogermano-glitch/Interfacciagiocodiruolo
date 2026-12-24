# Audit editor Note Aruba — candidato core 20

**Non è una dichiarazione di parità totale.** Rilascio core 20 applicato
dall'utente tramite systemd il 2026-11-26 alle 19:40:43 UTC:
UI_RELEASE_OK e servizio terminato con successo, backup indice
`/opt/hollowgate/backups/20261126-editor-core-20-ui`.
Verifica pubblica indipendente: indice e tutti i cinque asset corrispondono
al manifest 20; `/ready` conferma API/database pronti.
Database e API invariati. Accettazione funzionale autenticata da confermare.

## Difetti riprodotti e correzioni

1. La build Aruba riusava i componenti originali ma non la parte editor
   di `src/styles/theme.css`: mancavano outline reset, stili semantici
   per righe/box/collapse/liste/tabelle/widget e token `--note-*`.
   Il plugin ora include direttamente gli intervalli CSS originali,
   controllando i delimitatori; esclude palette globali, reset tipografici
   e regole universali dei menu. Nessuna copia divergente del tema.
2. Il bundle utility del wizard era senza cascade layer: il suo
   `pointer-events-none` prevaleva sulle varianti hover delle celle Archivio.
   Prova con stile calcolato e native click: menu visibile ma non raggiungibile.
   I due bundle ora condividono i layer theme/utilities.
3. Riquadro esterno e outline browser davano l'aspetto di una casella di
   input. Le Note ora sono pagina libera; i Box di testo inseriti
   esplicitamente conservano invece il proprio bordo, come da regole.
4. All'apertura di una Nota con tab già presenti mancava un fallback di
   selezione nel relativo adapter. Ora viene selezionata la prima tab
   nell'ordine salvato, senza rubare il focus all'editor. Il contenitore
   è keyed per nota: niente selezione, ordine o history ereditati da un'altra
   nota. Le modifiche metadata sulla stessa nota non rimontano l'editor.
5. Il "+" laterale chiudeva il proprio menu anche sui picker secondari,
   prima della scelta. In più `applySecondary` scartava la scelta Icone
   su un anchor strutturale. Ora il picker resta aperto e l'icona nasce
   nel paragrafo affiancato, tramite la stessa operazione degli altri inline.
   Immagine come figlio diretto di blockRow non è consentita dallo schema:
   la voce è esplicitamente disabilitata, non un falso comando abilitato.
6. Il bridge dei tiri delle Note era collegato a uno stub null; anche il
   provider della sessione dadi avvolgeva solo la palette, non Note/Mappa.
   Ora il contesto comune avvolge l'intera area sessione e gli originali
   widget invocano il trasporto Aruba esistente. Parser, formule,
   riferimenti e RNG sono quelli originali. Formula prevale sul valore;
   riferimenti mancanti/ciclici non fanno tiri di ripiego; numeri semplici
   non producono tiri; risultati origin modifier non offrono Ritira.
   Invio chat conserva il capability gate esistente; niente Supabase.

## Matrice verificata

- 575 test frontend e 312 backend superati.
- 29 suite modello/source Note originali superate. Contratti visivi
  aggiornati solo per le richieste esplicite di pagina libera e policy autore.
- Suite browser originale: 1.076 documenti, 41.104 movimenti cursore,
  larghezze 1100/360, 36 scenari native mouse/tastiera, 20 trasformazioni
  Archivio, 11 operazioni CRUD e pannelli condivisi. Anche seconda esecuzione
  finale completata: PASS, report 2026-11-26T19:21:55.917Z.
- Suite Aruba: prima tab nell'ordine salvato anche cambiando Nota;
  18 fixture originali passano attraverso API save e rimontaggio;
  12 formattazioni tramite toolbar selezione; 11 inserimenti tramite "/";
  28 combinazioni + sinistra/destra su TextBox/Collapse;
  picker Icone su entrambi i lati; immagine da URL realmente decodificata;
  checkbox/radio/Punti con modifica e salvataggio;
  tabella con righe/colonne/griglia e clipboard reale;
  4 trasformazioni celle Archivio con native click e salvataggio;
  pannello Modificatore con valore/formula e duplicazione;
  tiri widget Dado e Modificatore verificati nello storico della sessione,
  con formula prioritaria rispetto al valore numerico e senza Ritira.
- La clipboard è condivisa dall'host dei due browser di test: l'esecuzione
  concorrente delle suite può sovrascriverla. Prova finale Aruba rieseguita
  dopo la suite originale, aspettando il completamento della scrittura
  asincrona: PASS. Nessun force click usato per aggirare difetti dei menu.
- Regresso Schede PG/PNG/Mostri, immagini, tab, menù, retry e uscita: OK.
- Prove browser/API isolate: nessuna scrittura su note reali di produzione.

## NON ancora ripristinato — blocchi reali, non mascherati

- Upload immagini da file dentro le Note: il vecchio percorso richiede
  Supabase; il runtime Aruba lo disabilita. Ora pulsante disabilitato con
  spiegazione, anziché un pulsante che promette un upload e poi fallisce.
  URL immagine funziona e viene salvato nel documento.
- Libreria dadi custom/cartelle: il runtime legacy ritorna liste vuote
  perché i servizi Aruba non sono stati migrati. La selezione dalla libreria
  NON è ripristinata. Il nuovo bridge supporta gli snapshot custom già
  contenuti nel documento, senza riattivare il catalogo storico/globale.
- Per le immagini private serve un servizio nativo autorizzato tramite la
  nota: riusare indiscriminatamente la libreria visual-assets della campagna
  rischierebbe di dare lettura delle immagini a chi non può leggere la nota.
  Nessun aggiramento con data URL/file nel JSON, grant larghi o proxy Supabase.
- Accettazione con sessione reale GM/giocatore da confermare dopo eventuale
  distribuzione. I mock non provano le autorizzazioni dei servizi live.

## Distribuzione prevista

Frontend-only; SQL/API invariati (043/044 e i diritti autore restano attivi).
Baseline indice del rilascio 19; nuovo backup indice dedicato, asset additivi,
swap atomico e rollback su hash/readiness errati. Non richiede migrazioni
o riavvii container. Non presentare il candidato 20 come ripristino completo
delle due integrazioni backend ancora mancanti.

Archivio locale: `.local/hg-editor-core-20.tar.gz`.
SHA256: `584893896ed52b13bfc531564b9eaa1e830ff5d28b585b0dba6492176eee35cd`.
Runner shell syntax e git diff --check superati.

Primi trasferimenti non riusciti: il trasferimento SSH/SCP
restituisce Connection reset. Primo file remoto trovato vuoto dopo il
primo errore; tentativi successivi senza checksum remoto riuscito.
In questa fase l'archivio non era verificato. Nessun comando privilegiato
o runner eseguito.
Verifica pubblica dopo il blocco: indice ancora esattamente il 19,
API/database pronti (`/ready` 200). Nessuna regressione live introdotta
da questi tentativi di trasferimento.

**Trasferimento successivo riuscito e verificato.** Il journal fornito
dall'utente conferma accessi hgadmin accettati; prova stdin da pochi byte
riuscita, prove da 4/64 KiB interrotte; disco con oltre 140 GiB disponibili.
Nessuna modifica a sshd, firewall, MTU o altri servizi.
Invio stop-and-wait con record base64 da 512 byte e conferma di ogni record:
1.758.578 byte trasferiti. SHA256 restituito dal server identico al locale:
`584893896ed52b13bfc531564b9eaa1e830ff5d28b585b0dba6492176eee35cd`.
L'archivio `/home/hgadmin/hg-editor-core-20.tar.gz` è ora verificato.
Preflight eseguito dall'utente alle 19:40:23 UTC; applicazione privilegiata
terminata con successo alle 19:40:43 UTC. Nessuna operazione autenticata su
note reali eseguita dall'assistente durante la verifica pubblica successiva.
La causa di rete specifica dei reset non è stata accertata.
