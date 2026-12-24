# Più PG reclamati dallo stesso account — release 46

- SQL 053 rimuove soltanto `UNIQUE(campaign_id,player_id)` da
  `character_claims`; `character_id` resta chiave primaria. Nessun PG
  esistente viene riassegnato o reso automaticamente disponibile.
- I PG disponibili continuano a richiedere
  `available_for_players=true`, appartenenza attiva alla campagna e
  assenza di assegnazione/reclamo; un reclamo precedente dello stesso
  account non nasconde gli altri.
- Nuova lettura autenticata `/vtt/my-character-claims` verifica la
  proprietà di ogni PG separatamente prima di permettere edit/rilascio.
- Rehearsal clone: `MULTIPLE_CLAIMS_REHEARSAL_OK`; due reclami,
  secondo candidato ancora visibile, rilascio del primo senza perdita
  del secondo. API completa avviata su clone nel copione di release.
- Test locali: 346 API, 625 VTT, TypeScript, build e browser con due
  reclami passati.
- Operatore: `MULTIPLE_CLAIMS_46_RELEASE_OK`, backup
  `/opt/hollowgate/backups/20261202-multiple-claims-46`.
- Hash indice pubblico e VPS:
  `724d4021a7cf22da3b28ca1f94768efc0b454504beeb8ff94b7b12db83b49e76`.
  Asset pubblico principale:
  `44a32acaa14088f190d2be63d73f018ced46004d7d9f017b9b6a0f6e7bbd51d8`;
  renderer:
  `48703fe534dcf4c384ac14aa07b690ff48223e6bd6ac14c080c30ff689a786b0`.
- `/ready`: database ready; nuove e precedenti route di claim
  restituiscono 401 senza login.

**Accettazione reale ancora aperta:** verificare con un account giocatore
che abbia due PG esplicitamente disponibili: primo reclamo, secondo
ancora visibile, secondo reclamo, modifica separata, reload e rilascio
di uno senza perdere l'altro. Non abilitare i sei PG importati solo per
costruire questa prova.

## Correzione 47 — conferma rilascio

Il giocatore ha confermato il funzionamento multi-PG ma ha riprodotto il
messaggio «Conferma richiesta personaggio non valida» dopo il rilascio,
risolto solo con refresh. Il server risponde correttamente con il solo
`characterId`; il client richiedeva erroneamente anche `campaignId` e
saltava il refresh locale. Corretto il contratto di conferma e il menu
della riga. Test browser: due reclami, rilascio, seconda scheda conservata,
primo PG nuovamente disponibile senza reload; 626 test VTT passati.

`RELEASE_CONFIRMATION_UI_47_RELEASE_OK`, backup
`/opt/hollowgate/backups/20261202-release-confirmation-ui-47`.
Hash indice pubblico `9b793d3f85aa14f38bd71a120ba571f0645cd5e39e7a57a2ecd62f8351d3ed47`;
JS `82cc36adcabb85f0d5e95338c0b98c5adf2b80721fd89d733caed97f29b156a1`;
renderer `dadcfbb3f8dccc5f9af16b8199479d646ba9bfdf86f4a262a7b2a71a0f7dd1b0`.
`/ready` database ready. Restano da confermare nel browser reale
l'assenza del messaggio e l'aggiornamento immediato della lista dopo il
rilascio.
