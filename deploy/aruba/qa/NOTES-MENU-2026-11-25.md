# Note: correzione menù, visibilità e cestino

Rilascio frontend preparato: `20261125-notes-menu-12`. Non ancora pubblicato.

## Cause verificate

- Il client Aruba usa già archiviazione logica: DELETE conferma `archivedId`.
  Non è stata trovata una cancellazione fisica nel percorso delle note campagna.
- Le due istanze delle liste Campagna/GM e il cestino caricavano dati indipendenti.
  Dopo cambio sezione o archiviazione le altre viste non venivano aggiornate.
- Il trigger del menù non chiamava la selezione della nota.

## Correzioni

- Notifica locale, limitata alla campagna, dopo conferma API di cambio sezione,
  archiviazione o ripristino. Le viste montate rileggono le API autorizzate;
  nessun dato privato è trasportato nell'evento.
- Aprire il menù di una riga seleziona quella nota e la relativa sezione.
- Nessuna modifica al database, alle immagini o ai servizi backend.
- Gli altri menù dell'app non sono inclusi nella correzione né dichiarati completi.

## Verifiche locali

- `npm test`: 550 pass, 0 fail.
- `npm run build`: OK (warning dimensioni bundle preesistente).
- Browser Chromium, API simulate, pannello Note originale:
  creazione, TipTap, cartella, selezione tramite menù, Nascondi verso GM,
  Mostra verso Campagna, cestinamento visibile immediato e ripristino.
- Comando mirato PowerShell:
  `$env:HG_E2E_BASE='http://127.0.0.1:4188/vtt/'; $env:HG_E2E_FOCUSED='0'; $env:HG_E2E_NOTES_ONLY='1'; node test/browser-original-notes.mjs`
- La suite browser completa non è passata: timeout nel percorso
  delle schede al selettore `Apri scheda campagna di Mara di prova`.
  Non è stata usata come prova di parità degli altri menù.

## Pubblicazione

Bundle locale `.local/hg-notes-menu-12.tar.gz`, script con preflight,
backup indice, mantenimento asset precedenti e rollback automatico.
Baseline indice pubblico letta: `ef12083f067ad577d6d517233c8c1cab415b2b7e12b433d248d63a46319a05e3`.
Le operazioni sudo su VPS restano a carico dell'utente.
