# Privacy Note — candidato 17, dopo arresto sicuro del 16

Correzione successiva al rilascio 15, applicata dall'utente tramite systemd:
servizio 17 terminato con successo il 2026-11-26 alle 16:43:09 UTC.
Verifica pubblica indipendente: indice e tutti i cinque asset corrispondono
al manifest 17; `/ready` conferma API/database pronti.
Accettazione funzionale autenticata ancora da confermare.

- GM su note di un giocatore: nessun comando privacy né Nascondi/Mostra.
- Giocatore autore: conserva i propri comandi privacy.
- GM su proprie note: conserva Nascondi/Mostra.
- La modifica dei contenuti e la rinomina da parte del GM restano consentite.
- L'indicatore personale della nota privata resta visibile anche al GM;
  non è un comando e non viene sostituito con il lucchetto.
- Stesse restrizioni nel menù delle tab; provenienza dal creatore canonico.
- Prima di salvare contenuti altrui si rilegge la privacy corrente.
- SQL 043 blocca modifiche di privacy altrui anche tramite chiamata API
  diretta e rifiuta atomicamente salvataggi con privacy obsoleta.
- Sotto-tab: invariata la proprietà editoriale ereditata dall'autore
  della nota principale; il creatore materiale della sotto-tab non può
  aggirarla. Transizioni di sezione conservano la privacy precedente
  conservativa; nessuna pubblicazione automatica dei figli.
- Nessun aggiornamento massivo di note o immagini; nessun nuovo backend,
  flag, dipendenza, riavvio container o servizio runtime.

## Prove

563 test frontend e 312 backend superati; build riuscita.
Browser Note: il GM non vede nessuno dei quattro comandi sulla nota
giocatore, rinomina consentita e privacy dell'autore preservata dopo due
cambiamenti remoti, nelle due direzioni.
Browser regressione Schede e immagini riuscito con fixture isolate.
SQL PostgreSQL/WASM: riproduzione del difetto precedente, blocco dopo 043,
autore autorizzato, GM contenuti consentiti, estranei e revocati respinti,
nessun diritto diretto UPDATE per il runtime, smoke clone con rollback.
Sono prove locali, non accettazione autenticata in produzione.

## Distribuzione

Tentativo 16 fermato il 2026-11-26 alle 16:39:01 UTC: lo smoke non ha
trovato due identità reali verificate nel clone. SQL 043 era stato installato
solo nel clone; il runner non era arrivato a SQL live né frontend.
Verifica pubblica successiva: indice ancora identico al pacchetto 15,
`/ready` 200 con database ready. Non ripetere 16 né cancellare il suo backup.

Pacchetto precedente `.local/hg-note-owner-16.tar.gz`, baseline frontend/API esatta 15.
Caricato in `/home/hgadmin/hg-note-owner-16.tar.gz`; hash locale/remoto:
`71e7c0c7f3204586b336bce2b0ca799ee367690a7a22da5c04e4d55069c46754`.
Il nuovo pacchetto 17 mantiene frontend e SQL 043 identici al 16, con nuovi
identificatori di backup e clone. Lo smoke ora crea due utenti fittizi senza
credenziali solo nella transazione annullata sul clone. Rifiuta esplicitamente
il database produzione `hollowgate`. Non attiva né modifica account reali.
Test PGlite ripetuto usando lo schema autentico 001 e meno di due account
reali verificati: OK; verificato rollback completo anche degli utenti QA.
Nuovo archivio caricato in `/home/hgadmin/hg-note-owner-17.tar.gz`;
SHA256 locale/remoto verificato:
`d58f569bd4bd85f642f2ee06863766be6441b9cbf34c572e016ee8bf4ae2417d`.
Preflight 17 eseguito dall'utente, seguito da applicazione tramite servizio
`hg-note-owner-17`, terminato con successo. Nessuna operazione autenticata
sulle note reali è stata eseguita dall'assistente durante la verifica pubblica.
Runner SQL: backup completo root-only, restore su clone PostgreSQL reale,
smoke transazionale con impronte note/cartelle/immagini preesistenti,
quindi sostituzione atomica delle sole due routine SQL.
Lo smoke crea identità, campagna e note QA solo nel clone e annulla tutto.
Frontend: asset additivi, backup indice, sostituzione atomica e verifica hash.

In caso di errore frontend si ripristina l'indice precedente ma non si
riapre automaticamente il difetto SQL di privacy. Routine precedenti
registrate nel backup per diagnosi dell'operatore. Non ripetere apply alla cieca.
