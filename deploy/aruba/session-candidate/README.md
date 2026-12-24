# Candidato isolato della Sessione di gioco (Aruba)

Questo bundle avvia una copia **separata** della Sessione su Aruba:

- PostgreSQL dedicato con un clone di `hollowgate_auth_test` (solo `pg_dump`, in lettura);
- API candidata con tutti i flag Sessione/Note del piano SQL verificato;
- edge Caddy su `127.0.0.1:8543` con Basic Auth, che monta in sola lettura il volume
  certificati dello staging esistente.

Non tocca il gateway pubblico, la API di produzione, la API staging, il database
staging né altri container. Progetto Compose: `hollowgate-session-candidate`.
Tutti i servizi hanno `restart: "no"`: è una prova manuale, non un servizio.

## 1. Creare il bundle (macchina di sviluppo)

```sh
python deploy/aruba/session-candidate/package.py
```

Genera `deploy/aruba/session-candidate/build/hollowgate-session-candidate/` e il
`.tar.gz` con `SHA256SUMS`. Il comando fallisce se la build VTT non è quella
verificata o se finiscono nel bundle file sensibili.

## 2. Caricarlo sul VPS

```sh
sudo install -d -m 700 /opt/hollowgate-session-candidate
sudo tar -xzf hollowgate-session-candidate.tar.gz -C /opt/hollowgate-session-candidate --strip-components=1
cd /opt/hollowgate-session-candidate
sudo sha256sum --status -c SHA256SUMS && echo MANIFEST_OK
```

Prerequisiti già presenti sul VPS: stack staging attivo (container
`hollowgate-postgres-1`, API staging, edge staging), volume
`hollowgate-staging-edge_caddy_data`, e in `/opt/hollowgate/config`:
`auth_trial_hash`, `staging_google_oauth_secret`,
`staging_discord_oauth_secret`, `resend_api_key`.

## 3. Preparare i segreti del candidato

```sh
sudo ./scripts/prepare-secrets.sh
```

Crea solo password del PostgreSQL candidato, password del login
`hollowgate_auth_staging_app` e chiave rate-limit. Non copia né stampa i segreti
OAuth/Resend esistenti: Compose li monta in sola lettura dai file staging.

## 4. Deploy senza TURN

```sh
sudo ./scripts/apply-candidate.sh
```

Il comando:

1. verifica il manifest e che il progetto/volume non esistano già;
2. fotografa lo stato di produzione/staging e ne verifica la salute;
3. esegue `pg_dump` del database staging (nessuna scrittura);
4. crea ruoli, database, restore `--no-owner` e applica in **una sola
   transazione** le 89 migration + `037`, escluse `040`;
5. confronta schema e grant con `sql/expected-schema.txt`
   (292 funzioni, 51 relazioni, 0 membership, nessuna lettura diretta);
6. avvia la API e verifica `/ready`, `401` su `/vtt/bootstrap`,
   `404` su `/vtt/ice-credentials` senza TURN;
7. avvia l'edge, verifica `/health`, la protezione Basic Auth e il collegamento
   edge→API;
8. ricontrolla che produzione/staging siano identici allo snapshot iniziale.

Se qualcosa fallisce, non viene modificato nulla fuori dal progetto candidato.
Per ispezionare: `docker compose -p hollowgate-session-candidate logs api edge`.

## 5. Verifica e uso

```sh
sudo ./scripts/verify-candidate.sh
```

L'edge ascolta solo su loopback. Per il browser:

```sh
ssh -L 8543:127.0.0.1:8543 <utente>@<vps>
```

e mappare `staging.hollowgate.quest` su `127.0.0.1` (file hosts oppure
`chromium --host-resolver-rules="MAP staging.hollowgate.quest 127.0.0.1"`).
Aprire `https://staging.hollowgate.quest:8543/vtt/` con la password privata di
trial già in uso. La Sessione senza TURN può segnalare ma non è dichiarata
utilizzabile per il gioco reale.

## 6. TURN (solo dopo verifica reale)

Servono: IPv4 pubblico, hostname DNS non proxato, certificati, firewall e coturn
verificato con `deploy/aruba/turn/qa/preflight.py` e
`external-turn-probe.mjs`. Poi, con `TURN_URLS` reali e il segreto API 0600 di
UID 1001:

```sh
sudo TURN_URLS='turn:host:3478?transport=udp,turns:host:5349?transport=tcp' \
  HG_TURN_ENABLED=1 ./scripts/apply-candidate.sh
```

Mai URL segnaposto. Il segreto per coturn è una copia separata con UID 65534.

## 7. Teardown

```sh
sudo ./scripts/teardown-candidate.sh                  # elimina anche il clone
sudo ./scripts/teardown-candidate.sh --keep-database  # conserva PostgreSQL
```

Rimuove solo il progetto candidato; il volume certificati staging è esterno e
viene verificato ancora presente.

## Rehearsal locale

`HG_LOCAL_REHEARSAL=1` salta invarianti host ed edge e accetta segreti finti.
Non usarlo sul VPS con dati reali.
