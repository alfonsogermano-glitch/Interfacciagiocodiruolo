# Chat corrections 30 — runbook

## Scope

This release publishes the chat corrections requested after the live acceptance:

- authoritative online presence, computed by the API after the campaign
  membership check, held in process memory only for 30 seconds;
- a 10-second heartbeat owned by the campaign session, not by the Chat panel;
- public-chat refresh every 3 seconds while the panel is visible;
- local Twemoji graphics for picker, messages, quotes and reactions;
- server-first deletion, with a red delete icon shown only to the author (or
  to the GM for any post);
- action menu inside the upper-right corner of every chat card;
- tooltips that follow the selected palette;
- a non-interactive dice watermark in the lower-right corner of roll cards.

No SQL migration, feature-flag change, password change or Supabase runtime is
part of this release. PostgreSQL remains authoritative for chat permissions.

## Operator command

The package must be extracted in the home directory of `hgadmin`:

```bash
cd ~
tar -xzf hg-chat-corrections-30.tar.gz
sudo bash hg-chat-corrections-30/release-chat-corrections-30.sh --apply
```

The script freezes itself under `/opt/hollowgate/releases/hg-chat-corrections-30`,
checks the live frontend and API baselines, tags the current API image as the
rollback image, builds the overlay image, switches the API, then installs the
frontend assets and the new `index.html` atomically.

Expected final line:

```text
CHAT_CORRECTIONS_RELEASE_OK: 20261130-chat-corrections-30; ...
```

If any step fails, the script attempts to restore the previous API image and
the previous `index.html`, then prints `ROLLBACK_OK` or `ROLLBACK_INCOMPLETE`.

## Rollback

```bash
sudo env BACKUP=/opt/hollowgate/backups/20261130-chat-corrections-30 bash /opt/hollowgate/releases/hg-chat-corrections-30/release-chat-corrections-30.sh --rollback
```

The stored rollback image and the previous `index.html` are used. Data is not
touched.

## Live acceptance still required

Use two genuinely separate browser sessions (for example the integrated browser
for the GM and Chrome incognito for the player):

1. Both open the same campaign chat. The online counter must show the other
   participant within about 10 seconds, without alternating placeholders.
2. Close one session. The other must stop showing that participant online within
   about 30 seconds. Reopening must restore it.
3. The player sends a roll. The GM chat must show it within about 3 seconds
   without closing and reopening the chat.
4. The player must not see “Cancella” on GM posts; the GM must see it on all
   posts. A player may delete only their own post.
5. Emoji must render as graphics in the picker, in text, in quotes and in
   reaction badges.
6. The action menu must sit inside the upper-right corner; tooltips must follow
   the selected palette; the delete icon must stay red; roll cards must show the
   lower-right dice watermark.

A commit or a successful health check is not a substitute for these two-session
checks.
