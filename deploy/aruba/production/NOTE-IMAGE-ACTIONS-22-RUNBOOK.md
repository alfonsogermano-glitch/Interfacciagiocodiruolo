# Candidato 22 — azioni immagini Note e immagini libere sulla mappa

Non eseguire apply prima di preflight e rehearsal PostgreSQL riusciti.
Le operazioni sudo sono eseguite dall'utente, non dall'assistente.
Produzione resta al rilascio 21 finché non viene eseguito `--apply`.

## Pacchetto immutabile

- Archivio locale: `.local/hg-note-image-actions-22.tar.gz` (1.809.641 byte).
- SHA256: `e2f3559e3ce3ef97fbb5b2c52e9a8c3e0fe0db0d5199c54a40aa86fa6249b959`.
- Trasferito in `/home/hgadmin/hg-note-image-actions-22.tar.gz` con hash
  remoto verificato.
- Estrazione prevista: `/opt/hollowgate/hg-note-image-actions-22`.
- Baseline API: rilascio 21 (i cinque moduli dell'overlay 21) più
  `campaign-document-service.mjs` del rilascio corrente. Non usare Git HEAD
  come baseline dell'intero backend.
- Baseline indice frontend 21:
  `9cbc6d42ac3c3414ba31bb3fd789c212109ecd3cdcec0166e469b25afa9fa19e`.
- SQL nuova: `046_vtt_note_image_map_references.sql`. La SQL 045 già live
  non viene riapplicata.

Contenuto funzionale:

1. Scelta file → ottimizzazione → upload → inserimento diretto nella Nota,
   senza schermata di anteprima/conferma.
2. Menu immagine nella Nota: Scarica, Copia (pixel PNG negli appunti),
   Cancella (solo se la Nota è modificabile; Undo conservato).
3. Trascinamento dell'immagine dalla Nota alla mappa come oggetto libero,
   spostabile e ridimensionabile, subito visibile. La privacy della Nota
   non cambia e i byte ottimizzati non vengono duplicati.
4. Endpoint separato per le immagini condivise sulla mappa, autorizzato
   solo per immagini effettivamente presenti nella pubblicazione della
   scena; ETag/rivalidazione dopo il controllo accessi.

## 1. Estrazione e preflight (shell VPS)

```bash
set -e
printf '%s\n' 'e2f3559e3ce3ef97fbb5b2c52e9a8c3e0fe0db0d5199c54a40aa86fa6249b959  /home/hgadmin/hg-note-image-actions-22.tar.gz' | sha256sum -c -
sudo test ! -e /opt/hollowgate/hg-note-image-actions-22
sudo tar -xzf /home/hgadmin/hg-note-image-actions-22.tar.gz -C /opt/hollowgate
sudo bash /opt/hollowgate/hg-note-image-actions-22/release-all.sh --preflight
```

Se la directory esiste già, fermarsi e controllare lo stato: non cancellare
né sovrascrivere. Il preflight verifica ownership/permessi/hash del bundle,
stato API/PostgreSQL, hash dei sei moduli API rispetto alla baseline live,
flag documenti/cestino/immagini Note, assenza di SQL 046 e indice frontend
21 locale e pubblico. Non modifica schema o dati di produzione.

## 2. Solo backup + restore su clone

Dopo preflight riuscito, eseguire tramite systemd per non dipendere dalla
stabilità della connessione SSH:

```bash
sudo systemd-run --unit=hg-note-image-actions22-rehearsal --collect \
  /bin/bash /opt/hollowgate/hg-note-image-actions-22/release-all.sh --rehearse
sudo journalctl -u hg-note-image-actions22-rehearsal --no-pager -n 120
```

Attendere nel journal `NOTE_IMAGE_ACTIONS_REHEARSAL_OK` ed exit 0. Il dump
completo è conservato root-only sotto
`/opt/hollowgate/backups/20261127-note-image-actions-services-22-rehearsal-*`.
Il clone `hg_note_image_actions_22_qa_*` viene creato, ripristinato,
migrato con SQL 046, sottoposto alle QA transazionali Note e mappa, e
rimosso. Nessuna modifica al database, API o frontend di produzione.

La QA mappa verifica in particolare: condivisione esplicita, Nota ancora
privata, oggetto nascosto non leggibile dal giocatore, eliminazione della
Nota sorgente senza perdita dei byte usati sulla mappa, quota, Undo,
GC e privilegi minimi del runtime.

## 3. Apply — solo dopo revisione del rehearsal

```bash
sudo systemd-run --unit=hg-note-image-actions22-apply --collect \
  /bin/bash /opt/hollowgate/hg-note-image-actions-22/release-all.sh --apply
sudo journalctl -u hg-note-image-actions22-apply --no-pager -n 180
```

Apply ripete backup e clone, costruisce l'overlay API dall'immagine live
verificata, applica SQL 046, abilita `AUTH_VTT_NOTE_IMAGE_MAP_ENABLED=true`
conservando i flag precedenti, ricrea solo l'API e verifica che entrambe le
route immagini non autenticate rispondano 401. Poi installa gli asset
frontend additivi e scambia atomicamente l'indice. Esito finale richiesto:
`NOTE_IMAGE_ACTIONS_RELEASE_OK: API + SQL 046 + frontend 22`.

Backup definitivi dedicati:

- `/opt/hollowgate/backups/20261127-note-image-actions-services-22`
- `/opt/hollowgate/backups/20261127-note-image-actions-22-ui`

## Errori e rollback

Non ripetere apply alla cieca: i guard rifiutano tag immagine, backup o SQL
già presenti. Non viene mai ripristinato il database live: le immagini e i
riferimenti già salvati non devono essere persi.

- Fallimento API: ripristino dell'immagine precedente con flag mappa false;
  SQL 046 e dati restano. Il servizio immagini Note continua a funzionare.
- Fallimento solo frontend: ripristino atomico dell'indice 21; API nuova e
  SQL 046 restano attivi. Esito `PARTIAL_RELEASE`, da esaminare prima di
  qualsiasi altro tentativo.
- Un fallimento del preflight non modifica nulla.

## Accettazione autenticata dopo apply

1. GM: ricarica Ctrl+F5; Nota → Immagine → Da file → Scegli file.
   L'immagine deve comparire senza una seconda conferma e restare dopo
   salvataggio, chiusura e riapertura, anche dopo pulizia cache.
2. GM: clic destro sull'immagine → Scarica; verificare il file.
   Clic destro → Copia; incollare in un editor e verificare i pixel.
   Clic destro → Cancella; verificare che Undo la ripristini.
3. GM: trascinare l'immagine dalla Nota alla mappa. Deve diventare un
   oggetto libero, spostabile e ridimensionabile, visibile subito.
   Salvare, ricaricare e verificare posizione/dimensioni.
4. GM: nascondere l'oggetto sulla mappa; il giocatore non deve più
   riceverlo/leggerlo. Rimetterlo visibile e verificare che ricompaia.
5. Giocatore: aprire la mappa pubblicata e verificare l'immagine condivisa;
   verificare che l'URL della Nota privata resti negato.
6. Verificare che una Nota non leggibile/non pubblicata non esponga
   l'immagine anche con ETag già in cache.
7. Cestino/ripristino Note e rimozione dalla mappa: i byte condivisi non
   devono sparire prima della scadenza Undo e devono essere GC solo quando
   non più referenziati.

Le prove locali non sostituiscono questa accettazione live. La suite browser
estesa storica ha ancora il blocco noto sul vecchio percorso ritratto:
non dichiararla integralmente passante.
