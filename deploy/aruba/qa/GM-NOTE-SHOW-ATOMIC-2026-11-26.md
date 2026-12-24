# Mostra Note GM — candidato 18 (SQL only)

Segnalazione: Nascondi sposta correttamente la nota in Note GM, ma Mostra
la sposta in Note campagna lasciandola privata; occorre premere Mostra ancora.

Causa riprodotta su PostgreSQL/WASM prima della correzione: SQL 043
mantiene `visibility='private'` anche passando a `scope='shared'`.
Il frontend mostra correttamente un secondo Mostra, ma il comando iniziale
non completa l'intenzione dell'utente. La prova browser con API simulate
non rilevava il difetto perché la fixture impostava già la radice pubblica.

## Correzione minima

SQL 044 sostituisce solo `move_gm_campaign_note_scope`:
- Nascondi: radice in scope GM e privata.
- Mostra: radice in scope shared e pubblica, nello stesso statement.
- Sotto-note restano private, senza pubblicazione indiretta dei documenti.
- Mantiene controllo GM + creatore della nota e lock sulla radice.
- Non cambia il salvataggio autore-only di SQL 043.
- Nessuna modifica massiva a dati esistenti, nessun nuovo frontend o API.
- Note GM già condivise ma private: il comando frontend Mostra esistente
  resta valido e pubblica la nota su esplicita azione dell'autore.

## Verifiche

Test PGlite con schema auth reale: riproduce il doppio passaggio precedente,
verifica nessuna scrittura dati durante installazione, verifica definizione
save_member_campaign_note invariata e smoke clone transazionale.
Un'unica chiamata Mostra rende la radice leggibile al giocatore; il figlio
privato resta illeggibile. Un errore iniettato nell'UPDATE dei figli annulla
anche scope/visibilità della radice: nessun effetto parziale.
Verifiche SQL 043 su note giocatore/autore/privacy mantenute.

Il runner 18 usa un nuovo backup completo, restore su clone, utenti fittizi
senza credenziali e rollback integrale delle fixture. Solo dopo il successo
installa SQL 044 sulla produzione. Nessun riavvio container, indice o asset.
Baseline: API invariata dal 15 e routine SQL 043 installate con il 17.

Browser Note con API simulate: un clic Mostra porta al successivo menu con
Nascondi, non con un secondo Mostra. 563 test frontend superati.
Questa prova integra ma non sostituisce la riproduzione/correzione SQL.

Pacchetto caricato: `/home/hgadmin/hg-gm-note-show-18.tar.gz`.
SHA256 locale/remoto:
`7497285682a27bf242011df2e031b5353b375552fcb179abb28004636144a628`.
Sintassi runner e git diff --check: OK.
Indice pubblico verificato ancora identico al 17, che non viene sostituito.
Preflight utente riuscito il 2026-11-26 alle 17:49:48 UTC. Servizio
`hg-gm-note-show-18` terminato con successo alle 17:50:25 UTC,
secondo il journal riportato dall'utente.
Verifica pubblica successiva: frontend ancora identico al 17, `/ready`
conferma API e database pronti. Il completamento del runner SQL è attestato
dal servizio; nessuna verifica autenticata su note reali eseguita
dall'assistente. Accettazione del singolo clic Mostra ancora da confermare.
