# Candidato azioni immagini Note e condivisione su mappa — NON distribuito

Produzione rimane al rilascio 21 (SQL 045). Nessun file del pacchetto 21,
nessuna API live e nessun dato reale modificati durante questo intervento.

## Richiesta e comportamento

- Dopo la scelta del file: ottimizzazione → upload → inserimento automatico.
  Rimossi anteprima/riassunto e secondo pulsante di conferma. Riprova resta
  disponibile solo dopo errore; niente upload del file originale.
- Click o tasto destro sull'immagine nella Nota: Scarica immagine,
  Copia immagine (pixel PNG negli appunti, non il solo URL), Cancella immagine.
  Download/copia rileggono attraverso l'autorizzazione corrente. Errori
  espliciti se autorizzazione revocata, CORS o clipboard non supportata.
- Cancella rimuove il nodo documento, non il blob condiviso; Undo e grace
  SQL 045 rimangono attivi. Comando assente per Note non modificabili.
- Decisione utente: trascinamento sulla mappa come immagine libera,
  spostabile/ridimensionabile e subito visibile, NON token.
  La pubblicazione sulla mappa non cambia scope/privacy della Nota.

## Mappa: implementazione e sicurezza

- Gli upload nativi delle Note possono essere trascinati dal GM sulla
  mappa usando il drag nativo reale; la Nota mantiene la propria immagine.
  Stessi byte autorevoli: nessuna copia binaria aggiuntiva su Aruba.
- Nuovo kind `image` negli oggetti grafici della mappa: riuso di movimento,
  resize, rotazione, livelli, visibilità e cronologia esistenti. Palette
  figure/conversione in tracciato non proposte per le immagini.
- Il drag è limitato alla campagna verificata e al GM proprietario come
  l'aggiunta degli altri oggetti grafici. Non promette pubblicazione da
  parte di giocatori senza il relativo servizio autorizzato.
- Il nuovo trascinamento riguarda immagini caricate nel servizio Note,
  non URL esterni arbitrari o file locali non ancora caricati.
- SQL 046 aggiunge riferimenti a `session-map-drawings`/`active-scene` e
  avvolge il salvataggio documenti in controllo riferimenti atomico.
  La routine precedente diventa privata; niente grant diretti alle tabelle.
- Endpoint separato `/vtt/campaigns/{c}/map-note-images/{id}/content`.
  Il giocatore può leggere solo immagini effettivamente visibili nello
  snapshot `active-scene`, non immagini di capitoli privati non pubblicati.
  L'endpoint originale della Nota mantiene i permessi originali.
- Eliminare definitivamente la Nota non elimina byte ancora usati dalla
  mappa. Rimozione dalla mappa conserva 24 ore per Undo; GC mantiene
  riferimenti ancora validi e conteggia anche i metadati nelle quote.
- Cache privata con ETag, `Vary: Cookie`, autorizzazione prima del 304
  anche per l'endpoint mappa. Nessun fallback pubblico per immagini private.
- Feature separata `AUTH_VTT_NOTE_IMAGE_MAP_ENABLED`, default false.
  Richiede flag immagini, servizio documenti e SQL 046; capability
  `noteImageMap`. Senza capability il frontend non abilita il drag.
- Nessuna modifica a mappe/background da 50 MB, visual-assets, ritratti,
  cataloghi legacy o Supabase runtime.

## Verifiche locali

- Build produzione PASS.
- 580 test frontend PASS.
- Backend: 320 test PASS, inclusi errori quota/autorizzazione del
  salvataggio documenti.
- 29 suite Note originali e suite livelli/bounds mappa PASS.
- Browser Note + audit editor PASS con nuove azioni:
  inserimento diretto ottimizzato, quota/riprova, dedup, cache clear,
  riapertura, annullamento upload tardivo, download confrontato byte per
  byte, clipboard PNG decodificata, delete/Undo e accesso revocato.
- Browser mappa PASS con drag nativo (non eventi sintetici di successo),
  oggetto libero visibile, movimento e resize persistiti, remount da
  documenti salvati dopo rimozione della Nota, nessun secondo blob.
- Browser funzionale immagini PG/PNG/Mostri + mobile 390×844 PASS.
- SQL PGlite PASS, incluse le fixture di
  `note-image-map-clone.sql`: condivisione esplicita, Nota ancora privata,
  oggetto nascosto non leggibile, purge Nota sicuro, quota/riferimenti,
  Undo, GC e privilegi minimi.
- HTTP mappa: default disabilitato, cookie obbligatorio e nuovo controllo
  autorizzazione prima del 304; nessun riuso della routine privata Note.
- Browser editor con entrambe le capability immagini assenti/disabilitate:
  audit completo PASS, nessuna dipendenza obbligatoria dal nuovo servizio.
- `git diff --check`: PASS.

## Prima del rilascio

Serve un NUOVO pacchetto API+frontend+SQL 046, baseline release 21
immutabile e backup dedicati. La SQL 045 già live non deve essere riapplicata.
Backup/restore e smoke su PostgreSQL reale mediante runner eseguito
dall'utente prima di apply; non usare i mock come accettazione live.

Smoke clone nuovo: `deploy/aruba/qa/note-image-map-clone.sql`.
La suite browser estesa storica ha ancora il blocco sul vecchio percorso
ritratto indicato nell'audit 21: non è dichiarata integralmente passante.
