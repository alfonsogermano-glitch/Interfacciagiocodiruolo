# Candidato 21 — immagini locali Note

Non eseguire apply prima del preflight e del rehearsal PostgreSQL.
Le operazioni sudo sono eseguite dall'utente, non dall'assistente.
Nessuna modifica alle mappe, a visual-assets o alle campagne di recupero.

## Pacchetto

- Archivio locale: `.local/hg-note-images-21.tar.gz` (1.806.154 byte).
- Destinazione trasferimento: `/home/hgadmin/hg-note-images-21.tar.gz`.
- SHA256: `ab5eebf1165f93917acbb2d543abd2492ccc8c15efea0542a70c9012b36052d4`.
- Estrazione prevista: `/opt/hollowgate/hg-note-images-21`.
- Baseline indice frontend 20:
  `c46047f664b461b1a115a26c15ce01d5aa6070a2b305cc501dd2cb313e4ba339`.
- Baseline API: i tre moduli dell'overlay 15, NON Git HEAD.
- Nuovi asset frontend additivi; nessun asset precedente rimosso.

Il solo avvio dell'uploader non dimostra il trasferimento: attendere il
messaggio `NOTE_IMAGES21_UPLOAD_VERIFIED` con hash remoto corrispondente.

## 1. Preparazione e preflight (shell VPS)

```bash
set -e
printf '%s\n' 'ab5eebf1165f93917acbb2d543abd2492ccc8c15efea0542a70c9012b36052d4  /home/hgadmin/hg-note-images-21.tar.gz' | sha256sum -c -
sudo test ! -e /opt/hollowgate/hg-note-images-21
sudo tar -xzf /home/hgadmin/hg-note-images-21.tar.gz -C /opt/hollowgate
sudo bash /opt/hollowgate/hg-note-images-21/release-all.sh --preflight
```

Se la directory esiste già, fermarsi e controllare lo stato: non cancellare
né sovrascrivere. Preflight controlla ownership/permessi/hash, API 15,
indice 20 locale/pubblico, SQL 043/044, assenza 045 e flag cestino.
Non modifica schema o dati di produzione.

## 2. Solo backup + restore su clone

Dopo preflight riuscito, eseguire tramite systemd per non dipendere
dalla stabilità della connessione SSH:

```bash
sudo systemd-run --unit=hg-note-images21-rehearsal --collect \
  /bin/bash /opt/hollowgate/hg-note-images-21/release-all.sh --rehearse
sudo journalctl -u hg-note-images21-rehearsal --no-pager -n 100
```

Attendere l'esito finale nel journal: `NOTE_IMAGES_REHEARSAL_OK` e uscita
con successo. Non interpretare il solo avvio della unità come successo.
Il dump completo viene conservato root-only sotto
`/opt/hollowgate/backups/20261127-note-images-services-21-rehearsal-*`.
Clone con nome `hg_note_images_21_qa_*`, restore completo, SQL 045, QA
transazionale con identità fittizie senza credenziali e fingerprint dei
dati esistenti; il clone viene rimosso al termine. Nessuna API live
ricreata, nessuna SQL applicata al database di produzione.

## 3. Apply — solo dopo revisione del risultato clone

Comando da usare soltanto dopo approvazione del risultato precedente:

```bash
sudo systemd-run --unit=hg-note-images21-apply --collect \
  /bin/bash /opt/hollowgate/hg-note-images-21/release-all.sh --apply
sudo journalctl -u hg-note-images21-apply --no-pager -n 150
```

Apply ripete backup + restore clone, costruisce overlay API da immagine
live verificata, applica SQL 045, abilita il flag immagini senza cambiare
i flag precedenti, ricrea soltanto l'API e verifica route non autenticate
401. Poi installa asset additivi e cambia atomicamente l'indice frontend.
Esito finale richiesto: `NOTE_IMAGES_RELEASE_OK`.

Backup definitivi dedicati:

- `/opt/hollowgate/backups/20261127-note-images-services-21`
- `/opt/hollowgate/backups/20261127-note-images-21-ui`

## Errori e rollback

Non ripetere apply alla cieca: i guard rifiutano tag, backup o SQL già
presenti. Nessun restore automatico del DB live: le immagini eventualmente
già salvate non devono essere perse. Fallimento API: ripristino immagine
precedente e disabilitazione flag, SQL/dati nuovi conservati. In tale stato
il servizio immagini non è disponibile fino al recupero dell'API nuova.

Fallimento solo frontend: ripristino atomico indice 20; API nuova compatibile
e SQL 045 restano attive per non perdere la lettura dei byte già salvati.
Esito esplicito `PARTIAL_RELEASE`, da esaminare prima di altre azioni.

## Accettazione autenticata dopo apply

1. GM e giocatore: file locale → anteprima senza upload → conferma → save.
2. Riapertura senza file originale e dopo pulizia cache; immagine visibile.
3. Lettura consentita solo dove è leggibile la nota; Nascondi/revoca
   rivalutano accesso anche con ETag già in cache.
4. Cestino e ripristino mantengono i byte; purge non elimina immagini
   condivise con altre note. Rimozione dal documento rimane recuperabile
   per Undo per 24 ore.
5. Testare errori di rete/quota senza falsi salvataggi riusciti.

Le prove locali non sostituiscono questa accettazione live.
