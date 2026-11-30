# Mounted quick-roll history candidate 36

After release 35, browser inspection showed the **mounted**
`DiceRollHistoryDrawer` still displayed "Nessun tiro effettuato in questa
sessione". The earlier synchronization had changed an unused
`ArubaQuickDice` component. The active `ArubaDiceToolsProvider` now reads
authorized public rolls from the existing campaign chat API every three
seconds while visible, merges local pending/secret rolls without duplicates,
and orders oldest to newest (newest at the bottom). "Pulisci" hides only
this browser's results and never deletes server chat. The API still controls
who may read a campaign and secret rolls remain local.

- Baseline release-35 index SHA-256:
  `ea59e5aa9ca5aebc6b61e6b6bf77c81a76a16b72040ffc45d33644f76a2e744c`.
- Candidate index SHA-256:
  `d65717b2093c48a480a6ffb8af116066a4c3903566045d3a885f03a6329d529f`
  (`index-D8A_dZt3.js`, `index-Bc96x22N.css`).
- Archive SHA-256:
  `941971ebe040cd1b0de0127aff4e3abbe8fea835cfa3670f434767a2d62e87e1`.
- Remote extracted manifest and `bash -n` verified.
- TypeScript and 613 frontend tests pass. The isolated Custom browser fixture
  now inserts another member's public roll and checks that the **mounted**
  history shows it at the bottom; it passes including the 3D exercise. This
  does not substitute for two real accounts on Aruba.

No SQL, API, feature flags or stored data are changed. Controlled frontend
rollback returns to release 35:

```bash
sudo bash /opt/hollowgate/releases/hg-dice-history-36/release-dice-history-36.sh --rollback
```

Player Notes/Schede and the private unread dot still require a fully reloaded
Vincenzo session to verify release 35/36.
