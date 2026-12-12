# Urban manager workspace

## Links
- [Sample demo](https://mrhemsing.github.io/urban/demo.html?v=2): fictional records, no saving.
- [Private app entry](https://mrhemsing.github.io/urban/app/): Google sign-in entry; backend access still requires owner approval.

## Implemented code
White/pink/grey responsive layout. Nine sections with editable records: tasks, calendar, meetings and notes, projects, individual staff profiles, HR, training, protocols and financial expenses. Staff-linked records, searchable/team-filtered lists, reversible archiving, checklists, daily/weekly/monthly task recurrence, Google sign-in, Firestore live data subscriptions, transactional conflict protection, and optional same-account Calendar authorization.

The original public demo is kept separate. The private app starts empty, not with demo staff or financial records.

## Activation blocker
Firebase web configuration for `urban-a7623` is connected. Google provider enablement, authorized domain, Firestore rules and the approved owner UID still need confirmation. The configuration flag enables the sign-in UI; it does not certify that backend setup is complete. Real-account login, real-device synchronization and live Calendar integration are **not verified**. Follow [SETUP.md](docs/SETUP.md) to activate with the project owner, provision the approved user UID and perform the live acceptance checks.

## Development
`npm ci`, `npm test`, `npm run test:rules` (Java + Firestore emulator), `npm run build`. Vite builds the `private-app/` sources into the checked-in `app/` folder for the current root-based GitHub Pages deployment. Use `npm run dev` for local UI development; no authentication bypass is included.

## Scope notes
Records save in Firestore only after activation. Google Calendar lists upcoming events and explicitly exports/updates one-hour meetings; it is not automatic bidirectional sync. Recurrence advances on completion, not through a background scheduler. File upload, HR payroll, full accounting, push reminders and backup automation are not implemented. See setup documentation for data/access behavior and remaining production checks.
