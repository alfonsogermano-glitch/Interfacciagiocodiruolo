# Custom 27 — attivazione controllata, non dichiarazione di parità completa

Baseline: frontend 26 e servizi Note/mappe 22. SQL 002–006 già superate sul clone
`hg_dice_clone_20261128t181657z`; i checksum devono corrispondere esattamente.
Nessuna importazione di cataloghi storici/globali o dati Supabase.

## Un solo comando dell'operatore

```bash
sudo bash /home/hgadmin/hg-custom-dice-27/release-custom-dice.sh --apply
```

Il runner copia prima il bundle verificato in una directory root-only immutabile.
Si ferma su baseline diversa, artefatti già presenti o compose/env modificati.
Non sovrascrive lavoro sconosciuto e non permette tentativi alla cieca dopo errori.

Ordine:

1. Preflight hash frontend/API, schema assente, flag esistenti e prova del clone.
2. Immagine API costruita come piccolo overlay dell'immagine live esatta.
3. NUOVO backup completo e restore su NUOVO clone; smoke e concorrenza PostgreSQL.
4. API candidata isolata, senza porte pubbliche, collegata solo al clone.
   Sessioni GM/giocatori sintetiche; nessuna credenziale o fixture in produzione.
   Verifica HTTP CRUD, lease concorrenti, privacy Note, ETag, citazioni e revoca.
5. Soltanto dopo il successo: SQL 002–006 in un'unica transazione sul database live.
6. Swap API, controllo ready e conservazione di tutti gli altri flag.
7. Asset con hash additivi, vecchi asset conservati, swap atomico del solo indice UI.
8. Hash pubblici e controllo route native senza autenticazione: devono dare 401.

Le immagini Note esistenti, mappe e campagne recuperate non vengono riscritte.
Il suggerimento mappa incluso è:
`Puoi trascinare e rilasciare l'immagine sulla mappa di gioco`.

## Errori e rollback

Backup: `/opt/hollowgate/backups/20261128-custom-dice-27`.
Ispezionare prima i log; non rieseguire `--apply` alla cieca.
Gli errori durante lo swap ripristinano API/indice precedenti automaticamente.
Lo schema additivo e tutti i dati/byte rimangono: MAI un restore DB automatico.

Rollback manuale verificato rispetto alle sole versioni 26/27:

```bash
sudo bash /opt/hollowgate/releases/hg-custom-dice-27/release-custom-dice.sh --rollback
```

Il rollback rifiuta di sovrascrivere frontend/API successivi sconosciuti.
Disabilita le nuove capability ma non elimina dadi, riferimenti o immagini.

## Accettazione successiva

`CUSTOM_DICE_RELEASE_OK` prova attivazione/hash/readiness, non completa parità live.
Controllare con utenti reali GM/giocatore: libreria privata, Note condivise/private,
tiro pubblico e segreto, chat/citazioni, cambio campagna/logout e 3D.
I tiri segreti devono restare locali; nessun relay Supabase è autorizzato.
