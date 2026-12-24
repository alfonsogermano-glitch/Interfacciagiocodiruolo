# Note GM e tab — candidato frontend 19

Applicato dall'utente tramite systemd il 2026-11-26 alle 18:33:05 UTC.
Journal: UI_RELEASE_OK e servizio terminato con successo.
Verifica pubblica indipendente: indice e tutti i cinque asset corrispondono
al manifest 19; `/ready` conferma API e database pronti.
Accettazione funzionale autenticata ancora da confermare.

## Modifiche

- Note nel gruppo GM: nessun occhio barrato accanto al titolo e nessuna
  attenuazione del titolo. Il menu conserva Mostra per tornare in Campagna.
- Una nota GM già nella Campagna ma ancora privata conserva il relativo
  indicatore, per non nascondere uno stato reale distinto dalla sezione.
- Undo: slot assoluto esterno al tooltip, ancorato alla prima riga all'estremo
  destro della barra, con spazio riservato. Il wrapper relativo
  `aruba-tooltip-root` prima lo ancorava al punto del flusso dopo il "+".
- I menu delle sotto-tab usano EntityKebabMenu come le note principali:
  sfondo risolto dal tema, stessi spazi, font, icone e colore danger del cestino.
  I menu delle tab Personaggi non sono stati convertiti.
- Mostra/Nascondi nelle tab delle proprie note GM cambia `visibility` della
  sola sotto-tab tramite il servizio esistente; non sposta il contenitore.
  Lo stato mostrato sulla pillola è la privacy della sotto-tab, non la sezione
  ereditata dal contenitore.
- La proprietà delle sotto-tab resta ereditata dall'autore della nota padre:
  il GM non ottiene controlli di visibilità sulle note dei giocatori,
  nemmeno quando è creatore materiale della sotto-tab.
- Nascondere/mostrare la nota principale conserva il comportamento SQL 044;
  nessun aggiornamento SQL o nuovo servizio/capability.

## Prove

- Build riuscita; warning dimensioni bundle noto.
- 567 test frontend superati.
- Browser originale Note con fixture isolate: Undo a destra sulla prima
  riga anche con barra stretta a 240px, nessuna sovrapposizione al "+",
  annullamento effettivo del testo nell'editor.
- Stili calcolati della voce cestino tab/nota identici; colore danger verificato.
- Nascondi/Mostra tab salva privacy privata/pubblica senza chiamare la route
  di cambio sezione e senza spostare il contenitore.
- Nota nel gruppo GM senza EyeOff e con opacità 1; ripubblicazione con un clic.
- Browser Schede PG/PNG/Mostri, tab, azioni, immagini: regressione superata.
- Test PostgreSQL/WASM 043/044 superato: diritti autore invariati, figli
  privati non pubblicati indirettamente e atomicità in caso di errore.
- Sono prove locali; accettazione autenticata in produzione da confermare.

## Distribuzione

Frontend-only, baseline indice 17 (invariato dal rilascio SQL 18):
`5ab95bbea4fedc3e758e4e3c8f36944539326d5892d81450c92da9e16fbd7464`.
Runner con preflight/checksum, backup indice dedicato, asset additivi,
swap atomico e rollback indice su errore. Nessuna scrittura SQL, nessun
riavvio container o modifica delle immagini.

Archivio caricato in `/home/hgadmin/hg-note-tabs-19.tar.gz`;
SHA256 locale/remoto verificato:
`b0215b01fdb0effdb9aa511ec2f4d8201846a08838dbaed388f4d5e7896486e5`.
Preflight e applicazione privilegiati eseguiti dall'utente.
Backup indice: `/opt/hollowgate/backups/20261126-note-tabs-19-ui`.
Database e API non modificati dal rilascio. Nessuna operazione autenticata
su note reali eseguita dall'assistente durante la verifica pubblica.
