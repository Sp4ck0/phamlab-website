# phamlab-website (frontend)

This repo is the **frontend only** — a React + Vite app that talks to the
Convex backend at `../phamlab` via a symlinked `src/_generated` (see
`vite.config.ts`'s `@convex` alias). Trip data itself lives in Convex, not
in this repo — pages/components should stay data-driven, not hardcode any
trip's real content.

## Type checking against the backend

`npx tsc -b` (also part of `npm run build` and CI) checks every `api.*` call
against the backend's real args and return types. For that, `tsconfig.app.json`
points `@convex/*` at `../phamlab/convex/_generated` itself, not at the
`src/_generated` symlink (through the link TypeScript silently types everything
`any`; `src/lib/apiTypes.check.ts` fails if that returns). So the backend must
be at `../phamlab` with its `node_modules` installed. In a worktree elsewhere,
put a `phamlab` folder (or a symlink to a checkout) next to it. The backend
compiled is whatever is at that path, so for a change that spans both repos,
point it at the backend's branch.

## Gated features

Every access-gated page (Trips, Boards, `/manage`, Dating Simulator) follows
the same shape — reuse it rather than inventing a new gating mechanism:

1. **Backend**: the permission lives as a field on `access_grants`
   (`tripIds`, `boardIds`, `isAdmin`, `datingAccess`) — a boolean for an
   all-or-nothing page, an id array for a page with multiple selectable
   sub-resources.
2. **Backend**: a `checkXAccess`-style query (e.g. `management.checkManagementAccess`,
   `dating.checkDatingAccess`) re-validates the access code against the
   database on every call — never trust a client-supplied "I'm authorized"
   flag. Any action that hits a paid/external API re-checks access itself,
   rather than assuming the UI already gated it.
3. **Backend**: self-serve toggles for the flag go through `management.ts`'s
   `upsertAccessCode`, so `/manage` stays the single place admins grant
   access — no one-off mutation per feature, unless the flag must stay
   backend-only (like `isAdmin`).
4. **Frontend**: wrap the page in `components/layout/GatedPage.tsx` (loading →
   not-authorized → content; add the new `checkXAccess` to its `AccessCheck`
   type) — there's no route-level auth wrapper. See `ManagePage.tsx`. It handles
   the trap in `useQuery(api.x.checkXAccess, code ? { code } : "skip")`: with no
   code the query is skipped and returns `undefined` forever, which must read as
   "Not authorized", not "Loading…". For other "you can't see this" screens use
   `GateMessage`.
5. **Frontend**: `SideNav.tsx` conditionally renders a `navgroup` for the
   feature based on the same `checkXAccess` query, so the link only shows up
   for codes that actually have access.

## Shipping a user-facing change: add a "What's new" entry

The "What's new" panel in the side nav reads the backend's `version_log`
table. Entries are not generated from PRs — after a user-facing feature or
fix is merged (and its backend, if any, is deployed), add one from the
`phamlab` repo:

`npx convex run admin:addVersionLog '{"area":"trips","version":"2026.10.28.10","title":"...","notes":"...","links":[{"label":"Website #71","url":"https://github.com/Sp4ck0/phamlab-website/pull/71"}],"date":"2026-10-28"}'`

`area` is one of `board | trips | dating | accent | manage | general | other`
and decides who sees it (the matching access gate; `other` goes with `manage`,
admins only; only `general` is public to people with no access code). Use
`other` for dev-only changes. Link every related PR (backend and website) so
one feature is one entry. A daily check posts to Slack for any merged PR whose
URL isn't linked by an entry, so don't skip this step.

**What never goes in an entry:** traveler names, trip destinations or event
details (a `trips` entry is seen by everyone who has any trip, not just that
trip's travelers), confirmation numbers, addresses, contact details, secrets,
or how our defenses work (rate limits, validation, CSP) — put the latter in
`manage`. The backend rejects emails, long numbers, token-looking text and any
link that is not a `github.com/Sp4ck0` PR or commit.

## Shared helpers

- A choice remembered per browser goes through `src/lib/storedChoice.ts`
  (`storedSwitch` for on/off, `readStored`/`writeStored`/`subscribeStored`
  otherwise), not its own `localStorage` try/catch.
- Tests that need a browser import `src/test/dom.mjs` (jsdom globals and
  `mount`) before loading the code under test with `await import(...)`;
  `src/test/storage.mjs` is a stand-in `localStorage`, optionally blocked.

## Text that AI browsers read

People use the site through AI browsers (ChatGPT's, for one), which read the
page's text straight from the DOM. They don't reliably skip what is hidden
with CSS, `aria-hidden` or `visibility`, so a warning kept in the page while
it isn't true gets reported as true (the offline bar once did this).

- Render a warning, error or status only while it is true
  (`{failed && <p>…</p>}`); don't keep it mounted and hide it. That includes
  its buttons and `aria-label`s.
- If it animates out, remove its content when the animation ends. An empty
  `role="status"` container can stay, and should when screen readers are to
  announce what appears in it. See the bar in `src/hooks/useOffline.tsx`.
- Test that the inactive text is absent from the DOM, not just invisible. See
  `src/hooks/useOffline.test.mjs`.

Real content that is only out of view (an unselected tab, a closed section) is
fine to keep mounted.

## Before pushing to git

The app is designed so this repo never needs to contain real trip data —
all names, addresses, confirmation numbers, and hotel/flight details are
fetched from Convex at runtime, gated by access control. Keep it that way:

- Never hardcode real names, addresses, phone numbers, confirmation
  numbers, or other trip-specific PII into components, fixtures, or test
  data in this repo
- Never commit `.env*` files, Convex deploy keys, or other secrets (the
  `.gitignore` already excludes `.env.local` and `*.local` — don't
  override that)
- Never commit `src/_generated` as a real symlink target's contents —
  it's gitignored on purpose; regenerate it locally with
  `ln -s ../../phamlab/convex/_generated src/_generated`

Before every push, run `git status` and `git diff --cached` and actually
read the diff — don't just `git add -A` and push blind. If anything above
shows up in the diff, stop and remove it before committing.
