# Affinamento menù Note — candidato 15

Applicazione privilegiata eseguita dall'utente tramite systemd.
Servizio terminato con successo il 2026-11-26 alle 17:18:32 locali VPS
(16:18:32 UTC). Indice pubblico e tutti i cinque asset verificati contro
il manifest del pacchetto 15; API e database pronti.
Accettazione funzionale autenticata ancora da confermare.

## Regole richieste

- Autore giocatore: solo asse privacy (privata/pubblica), mai Nascondi.
- Autore GM: solo asse Nascondi/Mostra, mai il comando privacy dei giocatori.
- La distinzione usa il creatore canonico; non confonde il creatore con
  l'editor proprietario ereditato dalle sotto-tab. Autore sconosciuto: nessuna
  attribuzione inventata.
- Il lucchetto non indica più privacy. La nota privata del giocatore usa
  l'indicatore personale con descrizione accessibile.
- Le vecchie note GM condivise ma private hanno il singolo comando Mostra:
  pubblicazione solo su azione esplicita, nessuna normalizzazione massiva.
- Menù cestino con Ripristina tutti e Svuota cestino dentro lo stesso popup.

## Presentazione popup

Il portale era fuori dalla radice che definisce le variabili del tema:
`var(--dash-panel)` poteva risultare trasparente su document.body.
I colori vengono risolti dal pulsante nel contesto effettivo; il portale ha
sfondo, bordo, ombra, spaziatura e larghezza espliciti. Non viene spostato sotto
un antenato trasformato, evitando regressioni delle coordinate position:fixed.

## Ripristino completo

- Nuova funzione SQL 042 e route POST `/vtt/campaign-notes/trash/restore-all`.
- Body esatto: `{campaignId,confirmation:"RESTORE_ALL_TRASH"}`.
- Cookie, Origin e autorizzazione GM nel database; capability disattiva di default.
- Ripristino atomico di note e alberi cartelle della sola campagna autorizzata.
- Preserva creatore, testo, documento TipTap e gerarchia valida.
- Come nel ripristino individuale, note ripristinate private; possono essere
  mostrate dal rispettivo comando dell'autore.
- Parentela nota non valida o cicli cartelle: rifiuto senza effetti parziali.
- Cartelle non più valide: scollegamento conservativo, come ripristino singolo.
- Nessuna modifica a dati attivi, altre campagne o immagini.
- Le liste cartelle si aggiornano sull'invalidazione locale dopo il ripristino,
  senza necessità di chiudere/riaprire Note.

## Prove

- Frontend: 563 test superati.
- Backend: 312 test superati.
- Build: OK (warning dimensioni bundle noto).
- SQL 042 compilato/eseguito in PGlite 0.6.0 isolato: autore e contenuti,
  scope, gerarchie, privacy conservativa, permessi runtime, rifiuti atomici,
  idempotenza e separazione campagne verificati.
- Anche lo smoke SQL che il runner eseguirà sul clone del VPS è stato
  eseguito nella fixture PostgreSQL/WASM: rollback verificato.
- Browser originale: menu autore GM/giocatore distinti; niente lock privacy;
  popup non trasparente con bordo/ombra e due voci; conferma/annullamento,
  rifiuto/riprova e ripristino note+cartelle senza reload.
- Regressione browser Schede/immagini/tab/menù completata.
- Test client senza capability copia continua a non chiamare servizi mancanti.

## Rilascio

Pacchetto `.local/hg-menus-15.tar.gz`. Baseline frontend 14:
`343a1e41f4f42fcd9a830eb8f93e6c26a733ea25fee7e8b912ac71c302ce0d72`.
Baseline sorgenti API: esattamente i tre file dell'overlay del pacchetto 14,
non il vecchio HEAD precedente ai rilasci.

Caricato sul VPS come `/home/hgadmin/hg-menus-15.tar.gz`; SHA256 locale e
remoto verificati:
`8bbddc7d73745ac3fcfefdf23d3925f14a951362b81a95221337c918ba5af425`.
Preflight eseguito dall'utente; successivo servizio `hg-menus-15` terminato
correttamente. Il Ctrl+C riportato dall'utente ha interrotto soltanto il journal.
Verifica pubblica indipendente: tutti gli hash del manifest corrispondono e
`/ready` restituisce database ready. Nessun ripristino/svuotamento reale è stato
eseguito dall'assistente per verificare il rilascio.

Runner: backup completo root-only, restore su clone, SQL 042 e smoke con
impronte di dati immutabili/autori/attivi/altre campagne/media, quindi API e
frontend. Il flag di svuotamento introdotto dal 14 viene mantenuto.
Rollback: immagine precedente, solo nuovo flag restore-all disabilitato.
Installare SQL 042 non ripristina né elimina alcun contenuto.

Per l'applicazione usare un servizio transiente systemd, indipendente dalla
connessione SSH, dopo preflight riuscito:

```bash
sudo systemd-run --unit=hg-menus-15 --collect /bin/bash /opt/hg-menus-15/release-menus.sh --apply
sudo journalctl -u hg-menus-15 -f
```

Ctrl+C interrompe soltanto la lettura del journal, non l'applicazione.
Non cancellare backup o riavviare apply dopo un'interruzione senza diagnosi.
