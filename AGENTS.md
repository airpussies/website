# air pussies website

Website of the **air pussies** Ultimate Frisbee team (Berlin, Germany). Live at `https://www.airpussies.berlin`.

## Architecture

- **Content** lives in [Contentful CMS](https://www.contentful.com) (space `f8cmlwci71xg`, content types: `Pages`, `News`, `Turnierbericht`). All editable copy is written in German, fetched at build time via `gatsby-source-contentful`.
- **Static site generation** with Gatsby 5 (React 18, JS, no TypeScript). Page routes:
  - Hand-written pages in `src/pages/`: home, `/news/`, `/turniere/`, `/was_ist_ultimate/`, `/kontakt/`, `/links/`, `/datenschutz/`, `/impressum/`, `/users/*`
  - Programmatic pages created in `gatsby-node.js` from CMS data:
    - `/news/:year/:slug/` → `src/templates/news.js`
    - `/turniere/:year/:slug/` → `src/templates/report.js`
  - All URLs lowercased (Netlify requirement), redirects maintained in `static/_redirects` (Netlify format).
- **Turnierverwaltung** (tournament management): the authenticated part of the site, see [Turnierverwaltung](#turnierverwaltung) below. Firebase Auth + Firestore (project `trnrvtng`) via the modular `firebase` v12 SDK. A single app client is initialized in `src/lib/firebase.js` (exports `auth`, `db`); consumers import the modular functions directly (`signInWithEmailAndPassword`, `getDoc`, `collection`, ...).
  - Firebase web config (project `trnrvtng`) is inlined in `src/lib/firebase.js` — public by design (readable from the deployed site).
  - `gatsby-node.js` sets `resolve.conditionNames` to prefer the `browser` build of the `@firebase/*` packages (avoids the `node` build that imports `undici`/`node:*` builtins, which webpack can't bundle).
- **Styling**: Bulma 0.9 (CSS framework) + one SCSS file (`src/components/layout.scss`), FontAwesome 5 **CSS** (webfont) loaded from CDN by the shared `Seo` component.
- **Hydration rules** (every page is server-rendered, then hydrated; any difference makes React throw #418/#423 and re-render the page client-side):
  - FontAwesome: use `css/all.css`, never the `js/all.js` build — it rewrites `<i>` into `<svg>` before React hydrates.
  - Format Contentful dates only via `formatDate` (`src/utils/helpers.js`): it takes the date as entered, in UTC. Netlify builds in UTC, visitors are in Berlin, so timezone-dependent formatting renders different days on server and client.
  - No block elements inside `<p>` (markdown HTML from `childMarkdownRemark.html` is `<p>`s — wrap it in a `<div>`).
- **SEO**: every page's `Head` export renders `<Seo>` (`src/components/seo.js`) — `lang`, title, description, canonical (or `noindex`), Open Graph/Twitter tags. Don't write head tags by hand.
  - JSON-LD: `SportsTeam` + `WebSite` (home), `SportsEvent` (tournaments), `NewsArticle` (news), `BreadcrumbList` (rendered by `Layout` from its `bc` prop). Use the `JsonLd` component; the team entity is exported as `team`.
  - Sitemap (`gatsby-config.js`) lists the pages Gatsby builds, minus `/users/*`; Contentful only supplies `lastmod`. `static/robots.txt` points to it and doesn't block `/users/` — those pages are `noindex` instead.
  - `npm run check:seo` (after a build) fails on missing/duplicate titles, missing descriptions or canonicals, invalid JSON-LD, or a sitemap that doesn't match the indexable pages.
- **Hosting**: Netlify (README) / also a GH-pages deploy script in `package.json`.

## Development

```bash
npm install
npm run develop      # gatsby develop
npm run build        # gatsby build
```

- Needs Node 20+ (firebase v12 requirement); tested on Node 22.
- Required env vars (see `.env`, **gitignored/local, contains secrets — see Security below**):
  - `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ACCESS_TOKEN` (both required for any `gatsby` command — build fails with `API.NODE.VALIDATION` if unset)
  - `CF_MGMT_TOKEN` (Contentful management token, used by `old_db/script.py`)
- `gatsby-config.js` calls `require("dotenv").config()` on load, so a plain `npm run build`/`develop` picks up `.env` automatically.
- Tests: `npm test` (Jest + Testing Library, jsdom). Firebase is mocked globally in `jest/setup.js` (in-memory Firestore in `jest/firestore-mock.js`), so tests never hit the real project — and don't prove the real SDK bundles; run `npm run build` for that. Babel presets live in `jest.config.js`, not `babel.config.js` (Gatsby would pick that up and drop `babel-preset-gatsby`). `jest/setup.js` fails any test whose code calls `console.log`: no debug output in shipped code (it once printed auth tokens and whole profiles); use `console.error` for real errors.
- SEO: `npm run build && npm run check:seo` (see SEO above).
- Format with `npm run format` (Prettier).

## Turnierverwaltung

A sign-up sheet per tournament: which of your teams go, the team's logistics (contacted / spot confirmed / fee paid) and, per team, a roster of players with status, travel, accommodation and a comment. Any signed-in user can read; **writing** events needs the team passphrase in your profile ("Pussiegeheimnis", see [Security rules](#security-rules)). Beyond that there are no roles: whoever may write may change anything.

### Flow

1. `src/templates/report.js` (every `/turniere/:year/:slug/` page, past or future) renders `<Turnierverwaltung event_id="{year}_{slug}">`.
2. `Layout` wraps every page in `UserProvider` (`src/context/UserProvider.jsx`), so it remounts on every navigation: `onAuthStateChanged` → `generateUserDocument` → context `{user, isLoading}`. `user` is `null` while loading and **`undefined` when signed out**; components check `isLoading || user === undefined`, the navbar `!!user` (loading counts as signed out: the static HTML is built in that state).
3. `tv/turnierverwaltung.js`: signed out → "nur registrierten Nutzern" box. Signed in → `generateEventDocument(event_id)` creates `events/{id}` = `{id}` if missing, then `watchEvent` (`onSnapshot`) keeps `evnt` current — every change, yours or someone else's, arrives there — and renders `Event`.
4. `tv/event.js` `Event`: one box per team in `evnt.teams` (sorted by name) with a trash button (removes the team, only while its roster is empty: no roles, so nobody can wipe a roster), three checkboxes, the FMP/MMP counters and `Pussies`. Below it, `CreateTeam` (`tv/teams.js`) offers the user's profile teams that aren't in the event yet.
5. `tv/pussie.js` `Pussies`: the roster, then a pre-filled row for the current user if they aren't on it ("du bist noch nicht dabei"), then an empty "Pickup hinzufügen" row with an editable name. `Pussie` is one row; its save button appears once a field changed. Only saved rows get a delete button (asks `window.confirm`); the two add forms don't, and the pickup form starts empty again after a successful add (its `key` changes).
6. Every change calls `setEventField(evnt.id, path, value)` (`src/lib/firebase_event.js`), which writes only that one field below `teams` (`[team, "pussies", name]`, `[team, "contacted"]`, …; `deleteField()` removes it). The new state comes back through the subscription, not from the write. Never write a whole team or event from client state: that wipes what others saved since the page loaded (`tv/concurrent_edits.test.js`). The UI must follow `evnt`: checkboxes are controlled, and `Pussie` rows are keyed by name + data so a row redraws when it changes (dropping unsaved typing in that row). Errors go to the red box in `Event` (`setError`/`setDetail` are passed down to `Pussies`).

### Data model (Firestore)

```
config/access         { secret }                    // the team passphrase; rules-only, clients can't read it
teams/{autoId}        { name }                      // created in the Firebase console only
users/{uid}           { displayName, email, sex: "female" | "male" | "none", secret, teams: [teamName] }
events/{year}_{slug}  { id, teams: { [teamName]: {
                          contacted, spot_confirmed, fee_payed: bool,   // default false
                          required_female, required_male: number,       // default 5
                          pussies: { [playerName]: {
                            state: "yep" | "maybe" | "perhaps" | "nope",
                            sex: "female" | "male" | "none",   // = FMP | MMP | not set
                            travel, accommodation, comment: string,
                            added_at: Timestamp, added_by: uid } } } } }  // set on add (Dec 2026+), not shown yet
```

- `sex` holds the player's **matching** (mixed ultimate): `female` = FMP, `male` = MMP; the UI only says FMP/MMP. The value `other` was dropped (Dec 2026) and is still in old profiles and rosters: always read `sex` through `matching()` (`src/utils/helpers.js`), which turns anything but `female`/`male` into `none` ("?", counted nowhere). There's no migration; a value is fixed the next time its owner saves.
- Teams are referenced by **name** everywhere (event keys, `users.teams`), never by doc id.
- Players are keyed by **name**: a signed-in user's row by their profile `displayName` ("Pussiename"), a pickup by whatever was typed. Adding a row (your own or a pickup) refuses an empty name or one already on that team's list (`addPussie`); editing a row keeps its stored fields. Renaming in the profile still orphans the old rows (and the "noch nicht dabei" row shows again); a saved row's name can't be edited (delete + re-add).
- Status labels: `yep` sicher, `maybe` wahrscheinlich, `perhaps` interessiert, `nope` bin raus. The roster sorts by that order, then by name. The FMP/MMP counters count only `yep` players of that matching against `required_*`: >90 % green, >65 % orange, else red.
- `/users/profile/` (`auth/profile_form.js`) edits Pussiename, `secret` ("Pussiegeheimnis": the write gate, see [Security rules](#security-rules)), Matching (`sex`: none/FMP/MMP) and team checkboxes from the `teams` collection. `sex` pre-fills the user's own roster row.
- Sign-up (`auth/sign_up_form.js`) creates the auth user plus the user doc with `displayName`, then goes to `/users/profile`.

### Tests

`src/components/tv/*.test.js`, `src/lib/firebase_*.test.js` run against the in-memory Firestore in `jest/firestore-mock.js`, which only implements `doc`, `collection`, `getDoc`, `onSnapshot` (writes notify it synchronously), `setDoc`, `updateDoc` (incl. the `FieldPath` form), `getDocs`, `FieldPath`, `deleteField` (`jest/setup.js` mocks a fixed set of `firebase/auth` functions). Using another SDK function (`runTransaction`, `query`, …) means adding it to the mock first.

### Quirks / improvement candidates

- New teams (the `teams` collection) can only be created in the Firebase console, on purpose: there are no roles, and teams are referenced by name, so typos and near-duplicates would stick.
- Two people adding the *same* team in the same second: the later write replaces the earlier (roster still empty then, so harmless in practice). `addTeamToEvent` refuses to overwrite a team the page already knows about; a transaction would close the gap.
- **Rows are keyed by name**, so a profile rename orphans the old rows. The full fix stores rows by uid (`pussies.<uid>` with `name` inside, pickups under a generated id), converting old name-keyed rows when their owner next saves them.
- **Lock (idea): only a row's owner may change or delete it.** It has to be Firestore security rules in `firestore.rules` (the web config is public, so a check in the page is no lock). Rows added since Dec 2026 carry `added_by` (uid) and `added_at` (server time, which rules can check against `request.time`); older rows have no owner. Rules can't loop over the nested `teams.*.pussies.*` maps, so this most likely means moving rows into their own docs (`events/{id}/players/{rowId}`), and deciding who may change team fields (checkboxes, counters) and ownerless rows.
- **TODO: test the security rules** against the Firestore emulator with `@firebase/rules-unit-testing` (`assertSucceeds` / `assertFails` per user: no passphrase, wrong passphrase, right passphrase, someone else's `users` doc), e.g. `firebase emulators:exec --only firestore "npm run test:rules"` (needs `firebase-tools` and a real Java runtime). Keep these out of `npm test`, which is jsdom with Firebase mocked. Worth doing before the first real rule change (the lock).
- Without the passphrase in your profile every save fails with "Operation fehlgeschlagen. (permission-denied)", with no hint why. The error could point to the Pussiegeheimnis.
- Rule gaps (kept as they were live): any signed-in user may create a `users` doc under *any* uid; anyone with the passphrase may delete a whole event doc; `events/{event}/teams/{team}` is an unused leftover.
- **Safari against `localhost`** (to investigate): the console shows `Fetch API cannot load https://firestore.googleapis.com/…/Listen/channel?…&AID=13… due to access control checks`. `AID=13` means the channel had already delivered data, so this is probably Safari's misleading message for a request the SDK cancelled (stream recycled, or unsubscribed on navigation), not a CORS block. Open questions: does the roster load and does a second window update live in Safari; was it a private window (Advanced Tracking Protection) or a content blocker; does Chrome work? If data really doesn't arrive in Safari only, try `initializeFirestore(app, { experimentalForceLongPolling: true })` in `src/lib/firebase.js`.

## Security rules

`firestore.rules` (deployed via `firebase.json` / `.firebaserc`, project `trnrvtng`) decides who may do what; the page's own checks are only UX.

- `users/{uid}`: read/write your own doc only.
- `teams`: listable by anyone.
- `events/{id}`: read when signed in; create/update/delete only if `users/{uid}.secret` (the profile's "Pussiegeheimnis") equals `config/access.secret`. `config/` has no `match`, so clients can't read the passphrase; `get()` in the rules can. Change the passphrase in the console (Firestore → `config/access`), no deploy needed.
- Deploy: `firebase deploy --only firestore:rules` (`firebase-tools`, logged in with access to the project). **A human deploys; agents never do.** Before deploying, check the change in the console's Rules Playground (e.g. an `update` on `/events/x` as a user with and without the passphrase). The console keeps earlier versions under Rules → history, for a rollback.
- The deployed rules are what counts: if someone edits them in the console, copy the change back into `firestore.rules`.

## Browser testing (Turnierverwaltung)

Unit tests mock Firebase, so changes to auth/Firestore code need a manual run against the real `trnrvtng` project:

1. `npm run build && npm run serve` → `http://localhost:9000/` (production build; `develop` hides SSR/hydration issues).
2. Signed out, open a tournament page (`/turniere/<year>/<slug>/`): the Turnierverwaltung shows "nur registrierten Nutzern".
3. Sign in at `/users/signin/` with the test account (see `CLAUDE.local.md`; its profile needs the passphrase as Pussiegeheimnis, or every save fails with `permission-denied`). **A human has to type the password**: Firebase Auth posts it to `identitytoolkit.googleapis.com`, which agents must not do. Sign in in the same localhost tab — the session is stored per origin.
4. `/users/profile/`: the user doc (Pussiename) and the team checkboxes load from Firestore.
5. A **past** tournament page (e.g. `/turniere/2026/wild-silver-wedding/`): teams and players load. Add the test user to a team via the "du bist noch nicht dabei" row → save, reload (persisted?), change status → save, delete → reload (roster back to before).
6. Navbar "Logout" → back on home, navbar shows "Login".

Gotchas:

- Every page writes to the live database. Opening a tournament page while signed in creates `events/{year}_{slug}` if missing. Always delete what you add.
- "Team hinzufügen" writes to the live event: remove the team again with its trash button (only possible while its roster is empty). Don't trigger password reset or sign-up (real emails / real accounts).
- The delete button calls `window.confirm`, which blocks browser automation. Run `window.confirm = () => true` on the page first.
- A row's selects are labelled `Status <name>` / `Matching <name>` (`Pickup` for the empty pickup row), but the same player can be on several teams: scope lookups to the team's `.box` (team name is the box's `h4`).
- The console should be clean. React errors #418/#423 are hydration mismatches — a regression (see "Hydration rules" above). To reproduce Netlify, build with `TZ=UTC npm run build`. Firebase problems show up as `FirebaseError` / "Operation fehlgeschlagen".

## Repo layout

```
gatsby-config.js        site + plugins + sitemap config
gatsby-node.js          programmatic route creation (news + turniere) + webpack conditionNames fix
src/pages/              hand-written static pages + user auth pages
src/templates/          CMS-driven templates (news.js, report.js)
src/components/         layout, nav, reports (list items), tv/ (tournament mgmt), auth/
src/context/            UserProvider (Firebase auth state)
src/lib/                firebase.js (app/auth/firestore clients) + Firestore access helpers (firebase_event, firebase_user)
src/utils/              small helpers
src/**/*.test.js        Jest tests, next to the code they cover
jest.config.js, jest/   Jest config, global firebase mocks, gatsby stub
scripts/check-seo.mjs   post-build SEO check (`npm run check:seo`)
firestore.rules         Firestore security rules (+ firebase.json, .firebaserc for `firebase deploy`)
static/                 icons, _redirects (Netlify), robots.txt
docs/                   screenshots

# local only (gitignored)
old_db/   one-off migration from old MariaDB to Contentful (2020): SQL dump, docker-compose,
          Python script + its Pipfile/Pipfile.lock
CLAUDE.local.md   test account credentials
public/   build output (~160 dirs of generated site), regenerated by `npm run build`
.env      Contentful + management tokens — never commit
yarn-error.log, .cache/, .idea/   build/IDE noise
```

## Security notes

⚠️ `.env` (gitignored, local) contains real Contentful tokens — never commit it. The team passphrase (write access, see [Security rules](#security-rules)) lives only in Firestore `config/access` — never write it into the repo, a commit message, a test or a doc. `src/lib/firebase.js` **is committed** with the Firebase web API key / project id (`trnrvtng`) hardcoded (Firebase web config is semi-public by design, but move it to env vars in a modernization).

## Known issues / modernization candidates

- No CI; lockfile is `package-lock.json` (npm). `yarn.lock` was removed — don't reintroduce a second lockfile.
- Class components still around (`src/templates/report.js`, auth forms) alongside function components.
- `old_db/` (incl. its Pipfile) is a finished 2020 migration artifact — candidate for deletion.
- Turnierverwaltung bugs and gaps: see [its quirks list](#quirks--improvement-candidates).
- `pathPrefix: "/website"` in config (GH-pages era) conflicts with Netlify root hosting; `npm run deploy` uses `--prefix-paths` but the `npm run build` (Netlify) path likely breaks.

## test account

Credentials for a Turnierverwaltung test account live in `CLAUDE.local.md` (gitignored, local only — never commit them; the repo is public).