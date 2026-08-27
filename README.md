# Go Links

An internal URL shortcut service. People create memorable shortcuts —
`go/design-system`, `go/oncall`, `go/payroll` — and visiting one redirects to
the real destination.

Built for the "Choose One Project" prescreen exercise (Option 1).

- **API** — Express 4 + TypeScript, in `server/`
- **UI** — Angular 20 (standalone components, signals, reactive forms), in `web/`

![Directory](docs/directory.png)

---

## Running it

Requires Node 20.19+ or 22.12+ and npm.

```bash
npm run setup   # installs both workspaces
npm run dev     # API on :3000, UI on :4200 (proxied to the API)
```

Open http://localhost:4200.

In development the redirect handler lives on the API origin, so a shortcut is
`http://localhost:3000/design-system`. A miss bounces you to the UI's create
form with the slug prefilled.

### Production-shaped run

```bash
npm run build
npm start       # single origin on :3000 — API, UI, and redirects together
```

Now `http://localhost:3000/design-system` and the UI are the same origin, which
is how this would actually be deployed (behind a `go/` DNS entry or a search
keyword).

### Tests

```bash
npm test        # 32 API tests (vitest) + 6 UI tests (karma/jasmine)
npm run test:api
npm run test:web
```

### Configuration

| Variable     | Default                     | Purpose                                          |
| ------------ | --------------------------- | ------------------------------------------------ |
| `PORT`       | `3000`                      | API port                                         |
| `WEB_ORIGIN` | `""` (same origin)          | Where a missed redirect sends people             |
| `WEB_ROOT`   | `../web/dist/web/browser`   | Built UI to serve, when present                  |
| `SEED`       | `true`                      | Set `false` to start with an empty directory     |
| `SEED_OWNER` | `Nikhita96`                 | Owner stamped on the demo links                  |
| `LOG_LEVEL`  | `info`                      | `debug` \| `info` \| `warn` \| `error`           |

---

## API

All responses are JSON. Successful reads/writes are wrapped in `data`; every
response carries an `x-request-id` header.

| Method   | Path               | Notes                                                     |
| -------- | ------------------ | --------------------------------------------------------- |
| `GET`    | `/api/links`       | `?q=` full-text, `?owner=`, `?sort=recent\|popular\|slug`  |
| `POST`   | `/api/links`       | `201` + `Location`. `409` if the slug is taken             |
| `GET`    | `/api/links/:slug` | `404` if unknown                                           |
| `PATCH`  | `/api/links/:slug` | Partial update. Slug changes are rejected — see below      |
| `DELETE` | `/api/links/:slug` | `204`                                                      |
| `GET`    | `/api/health`      | Liveness                                                   |
| `GET`    | `/api/metrics`     | Counters snapshot                                          |
| `GET`    | `/:slug`           | `302` to the destination, or to the prefilled create form   |

Errors use one envelope, so the UI has exactly one shape to handle:

```json
{
  "error": {
    "code": "validation_failed",
    "message": "The request body is invalid.",
    "details": { "slug": ["That slug is reserved by the service."] }
  },
  "requestId": "0b4519b6-978d-472c-853d-2b310f5f6a9b"
}
```

`details` is keyed by field name, which is what lets the form render server-side
validation errors inline against the right input rather than as a banner.

---

## Decisions worth discussing

**Slugs are immutable.** `PATCH` accepts `url`, `description`, and `owner`, but
rejects `slug` outright. Renaming a shortcut silently breaks every message,
wiki page, and bookmark where someone already pasted it. Delete-and-recreate
makes that consequence explicit. The right way to support renames later is an
`aliases` table where the old slug keeps redirecting.

**Slugs are normalised before validation.** `/Design-System/` and
`design-system` are the same link, so casing and stray slashes can't produce
two entries that look identical in the list. `/` is a legal separator so teams
can namespace (`go/runbooks/checkout`).

**Only `http`/`https` destinations.** A go link is a trusted internal domain
pointing wherever its creator says. Accepting `javascript:` or `data:` would
turn the service into a delivery mechanism for anything, wearing a URL people
have been trained to trust.

**Redirect misses are an on-ramp, not a 404.** Typing `go/team-offsite` before
it exists sends you to the create form with the slug filled in. Directories
grow because the failure path is the creation path.

**302, not 301.** Browsers cache 301s aggressively and effectively forever;
a link's destination is expected to change over its lifetime. `Cache-Control:
no-store` on redirects for the same reason.

**Request bodies are `.strict()`.** An unknown field is a `400`, not a silent
drop — a client sending `hits: 9999` should be told it doesn't work rather than
believing it did.

**Storage is behind an interface.** Routes depend on `LinkStore`, not on the
`Map`. Swapping in Postgres is one new implementation plus one line in
`main.ts`; the tests construct the store directly and don't care either way.

**Ownership is modelled without auth.** There is no login (the brief explicitly
says not to add one), but every link records an owner, because the first
question anyone asks about a stale link is who owns it. `CURRENT_USER` in
`web/src/app/core/current-user.ts` is the single stand-in that a real session
would replace.

---

## Assumptions

- Single-tenant, trusted internal network. Anyone who can reach the service can
  create and delete links; that's the same trust model as a team wiki.
- Data lives in memory and resets on restart, seeded with five demo links.
- `go/` resolution in a real deployment is a DNS entry or browser search
  keyword pointing at this service. Here, the service's own origin plays that
  role.
- Link volume is small (hundreds to low thousands), so in-process search and
  sorting are fine.

## Tradeoffs I chose on purpose

- **In-memory store over SQLite/Postgres.** Persistence is the least
  interesting part of this problem and the most time-consuming to do properly
  (migrations, connection handling, test fixtures). The seam is there; the
  implementation is a stub. This is the one thing I'd change first for real use.
- **No auth, no Docker, no CI.** The brief asks not to, and the interesting
  decisions here are in the domain rules, not the infrastructure.
- **Hand-rolled logger and metrics** (~60 lines total) instead of pino and
  prom-client. At this size the value is in the *shape* — one structured line
  per request, correlation ids, counters that answer "is it used and is it
  erroring" — not in the library. Both are drop-in replaceable.
- **Tests concentrated on the API and the form.** Those hold the rules worth
  protecting: slug normalisation, URL scheme rejection, conflict handling, hit
  counting, error mapping. I skipped rendering tests for the list, which is
  mostly layout and would mainly test Angular.
- **`hits` is incremented in the redirect path.** With a real database this
  becomes a write on every redirect and belongs on an async queue. In memory
  it's free, and the usage signal is what makes pruning dead links possible.

## With another day

1. **Persistence** — SQLite via a second `LinkStore`, with the existing suite
   run against both implementations to prove the interface holds.
2. **Aliases** — keep old slugs redirecting after a rename, closing the gap the
   immutability rule leaves open.
3. **Optimistic concurrency** — `ETag`/`If-Match` on `PATCH`, so two people
   editing the same link don't silently overwrite each other.
4. **Rate limiting and a payload cap on create** — cheap insurance even inside
   the perimeter.
5. **A keyboard-first jump box** on the directory (`/` to focus, arrow keys,
   Enter to open) — the list is the page people will live in.
6. **Real ownership** — SSO identity instead of a free-text field, plus a
   "links you own that nobody has visited in 90 days" view, which is what the
   `hits` and `lastVisitedAt` fields exist to enable.
7. **Accessibility pass with a real screen reader.** I've done the structural
   work — landmarks, skip link, labelled controls, `aria-invalid` and
   `aria-describedby` on every field, live regions for results and toasts,
   focus moved to the first invalid input on submit — but I haven't verified it
   with VoiceOver, and that's the only test that counts.

---

## Layout

```
go-links/
├─ server/
│  ├─ src/
│  │  ├─ domain/link.ts          # the rules: slug + URL validation, schemas
│  │  ├─ store/link-store.ts     # persistence seam + in-memory implementation
│  │  ├─ routes/                 # links CRUD, redirect, health/metrics
│  │  ├─ middleware/             # request ids + logging, error envelope
│  │  ├─ lib/                    # errors, logger, metrics
│  │  ├─ app.ts                  # composition — routes wired in mount order
│  │  └─ main.ts                 # config, startup, graceful shutdown
│  └─ test/                      # API, redirect, and domain tests
└─ web/
   └─ src/app/
      ├─ core/                   # models, HTTP service, toasts, current user
      ├─ features/link-list/     # directory: search, sort, copy, delete
      ├─ features/link-form/     # create and edit
      └─ shared/                 # toast host, relative-time pipe
```

Mount order in `app.ts` matters: `/api` first, then static assets and the SPA's
own routes, and the catch-all slug redirect last — so a slug can never shadow a
real route. The reserved-slug list in `domain/link.ts` enforces the same rule
from the other direction.
