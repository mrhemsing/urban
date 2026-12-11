# Urban manager workspace

## Links
- [Sample demo](https://mrhemsing.github.io/urban/demo.html?v=2): fictional records, no saving.
- [Private app entry](https://mrhemsing.github.io/urban/app/): intentionally locked until backend setup is completed.

## Implemented code
White/pink/grey responsive layout. Nine sections with editable records: tasks, calendar, meetings and notes, projects, individual staff profiles, HR, training, protocols and financial expenses. Staff-linked records, searchable/team-filtered lists, reversible archiving, checklists, daily/weekly/monthly task recurrence, Google sign-in, Firestore live data subscriptions, transactional conflict protection, and optional same-account Calendar authorization.

The original public demo is kept separate. The private app starts empty, not with demo staff or financial records.

## Activation blocker
No production Firebase project or Google configuration is connected. `private-app/public/config.json` defaults to `setupComplete: false`. The published private entry remains locked. Real-account login, real-device synchronization and live Calendar integration are **not verified**. Follow [SETUP.md](docs/SETUP.md) to activate with the project owner, provision the approved user UID and perform the live acceptance checks.

## Development
`npm ci`, `npm test`, `npm run test:rules` (Java + Firestore emulator), `npm run build`. Vite builds the `private-app/` sources into the checked-in `app/` folder for the current root-based GitHub Pages deployment. Use `npm run dev` for local UI development; no authentication bypass is included.

## Scope notes
Records save in Firestore only after activation. Google Calendar lists upcoming events and explicitly exports/updates one-hour meetings; it is not automatic bidirectional sync. Recurrence advances on completion, not through a background scheduler. File upload, HR payroll, full accounting, push reminders and backup automation are not implemented. See setup documentation for data/access behavior and remaining production checks.
