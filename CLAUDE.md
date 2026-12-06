# CLAUDE.md

Read this whole file before every task. If a request conflicts with a rule here, stop and ask me.

---

## 1. What we're building

A **multi-tenant loyalty and membership app for independent cafés**.
First client target: **Sacré Cœur Café** (Trois-Rivières, QC).

The promise to each café: *"Your own loyalty app, in your brand, ready in a day, no setup fee."*
The promise to each customer: *"This is MY café's app,"* not a generic loyalty app.

The business rule behind everything: **one codebase, one database, one deployment, many cafés.**
I build a feature once and every café gets it. A café's look and settings are **data**, never a fork or a copy of the code.

### The three people who use it

1. **Customer (member)**: a regular at the café. Uses the branded customer app on their phone.
   - Sees their punch card(s), points, membership status, café news.
   - Logs in with their phone number (SMS code). No password.
   - Can add a branded pass to Apple Wallet / Google Wallet.
   - After linking their card once, earns points automatically when they pay at the café.
2. **Café owner**: uses the dashboard.
   - Signs up themselves (email + password, verified email), creates their café as a **draft**,
     goes through onboarding (brand, rewards, live preview), then pays the subscription to **publish** it.
   - Invites employees with a single-use code/QR.
   - Sets their branding (logo, stamp image, colors, radius, fonts, wording, block order).
   - Creates reward programs (e.g. "buy 9 coffees, 10th free", "buy 5 bags, get 1").
   - Turns modules on/off (news, membership club...) and posts news.
   - Sees members and activity. Connects their Square account.
3. **Staff (barista)**: uses a tiny staff page on the café's phone/tablet.
   - One big button: "Scanner un membre" → scans the member's wallet pass QR → confirms who it is.
   - Can look up a member by phone if matching fails.

### Two surfaces

- **Customer app**: `/$slug` at the root, e.g. `/sacre-coeur` (see `docs/adr/0001-cafe-links-are-root-paths.md`; later also custom domains like `club.sacrecoeur.ca`). Every new page of ours must have its name in `RESERVED_SLUGS` (`src/lib/slug.ts`).
  Fully branded per café. Mobile-first, installable as a PWA, French first.
- **Dashboard + staff page**: `/dashboard/...` and `/staff/...`.
  Plain shadcn/ui with the default theme. **Never** café-themed.

---

## 2. How a purchase turns into points

The café keeps using Square as its POS. We never replace their checkout.

1. Customer pays normally on Square.
2. Square sends a webhook (`payment.created` / `payment.updated`) to our server route.
3. We store the payment (amount, time, location, card fingerprint) under that café.
4. We try to identify the customer:
   - **Card fingerprint already linked to a member** → credit points automatically. No action needed. (Main path.)
   - **First visit / unknown card** → customer scans the QR on the counter, enters their phone. We match them to the recent unclaimed payment at that café (closest in time; if several, they pick which amount was theirs). We then save that card fingerprint on their profile.
   - **Fallbacks** → staff scans the member's wallet pass, or looks them up by phone.
5. Points/stamps are added according to the café's reward programs. Optional SMS: "+1 grain, 7/9 avant ton café gratuit".

Notes:
- A member can have **several card fingerprints** (Apple Pay / Google Pay can differ from the physical card).
- Never store full card numbers. Fingerprints only.
- Webhooks must be verified (Square signature) and idempotent (the same event received twice must not double-credit).

---

## 3. Stack

- **TanStack Start** + **TypeScript** (strict). Server functions for app data, server routes for webhooks and OAuth callbacks.
- **Better Auth**:
  - organization plugin → each café = an organization; roles `owner`, `staff`
  - phone-number plugin → customer login by SMS code
- **Drizzle ORM** + **Neon** (Postgres). Migrations with drizzle-kit.
- **shadcn/ui** + **Tailwind v4** + **Motion** (`motion/react`).
- **Zod** for validating every input (forms, server functions, webhooks).
- **Square SDK**: OAuth, Payments webhooks, Customers API.
- **Cloudflare R2** (or S3) for logos, stamp images, photos.
- **Twilio** for SMS.
- **Resend** for emails (owner email verification, password reset).
- **Stripe** for café subscriptions (Checkout with trial, customer portal, Stripe Tax for GST/QST). Webhooks verified + idempotent, like Square.
- **`@aws-sdk/client-s3`** to upload images to R2.
- **Inngest** (or Vercel cron) for background jobs.
- **Wallet passes**: `passkit-generator` (Apple), Google Wallet API.
- Hosting: Vercel or Netlify, **Node runtime** for server routes (not edge).

Ask me before adding any dependency not on this list.

---

## 4. 🔒 TENANT LOCK: the most important rule

One café must **never** see, change, or affect another café's data. A leak here would end the business.

**Rules:**
- Every tenant-owned table has a non-null `cafe_id` column with a foreign key and an index.
- **Never** query tenant tables with the raw `db` object in app code.
  All tenant queries go through the scoped helper `forCafe(cafeId)` in `src/server/db/tenant.ts`, which requires a `cafeId` and adds it to every `where`/`insert`.
- The `cafeId` comes from the **server**: the authenticated user's organization (dashboard/staff) or the resolved café slug/domain (customer app). **Never trust a `cafeId` sent by the client.**
- Every server function and server route that touches tenant data must:
  1. resolve the current café on the server,
  2. check the user belongs to that café with the right role,
  3. use `forCafe(cafeId)`.
- Square webhooks: resolve the café from the Square merchant/location ID stored in our DB, never from anything in the request body we don't verify.
- Every new tenant table gets a test proving café A can't read or write café B's rows.

**Before finishing ANY task, run this tenant-lock check and report it in your answer:**
- [ ] Does every new/changed query on tenant data go through `forCafe(cafeId)`?
- [ ] Is `cafeId` resolved server-side, never taken from the client?
- [ ] Are role checks in place (owner vs staff vs member)?
- [ ] Does every new tenant table have `cafe_id` + index + an isolation test?

If any box can't be ticked, say so clearly instead of finishing silently.

---

## 5. Customization rules (how cafés feel custom without forking)

- **Brand = colors + radius + fonts, nothing more.** Every café uses the same blocks; there are no theme packs.
  The `/$slug` layout writes the café's brand as CSS variables on `:root` (`--primary`, `--primary-foreground`, `--background`, `--foreground`, `--card`, `--radius`, `--font-heading`, `--font-body`, plus derived ones like `--muted`, `--border`). shadcn components, including dialogs drawn in portals, inherit them automatically.
  In customer components, **never hardcode colors or fonts**. Use theme tokens (`bg-primary`, `bg-card`, `text-muted-foreground`, `font-display` for the heading font...).
- **Blocks** live in `src/blocks/` (`Hero`, `PunchCard`, `News`, ...). Each block is built from **shadcn/ui components** (`Card`, `Button`, `Badge`, `Dialog`...), styled only with theme tokens, and declares its own props.
  A block can have several **variants** (looks), e.g. Hero `centered` / `banner` / `minimal`.
  A new block = a component in `src/blocks/` + an entry in the catalog `src/lib/blocks.ts` (category, variants) + a case in `src/blocks/BlockList.tsx`.
- **Page layout is data**: `cafes.layout` is an ordered list of `{ id, type, variant }` (each type at most once; `hero` is required). A block a café doesn't use is simply not in its list.
- **Café info is data**: hours, address, phone, socials, "à propos" live in `cafes.info` (validated in `src/lib/cafe-info.ts`), separate from the layout, so removing a block never loses what the owner typed. Socials are stored as handles; we build every link ourselves.
- **Copy is data**: club name, points word ("grains"), welcome text come from `cafes.copy`. No café-specific hardcoded strings.
- **Reward programs are generic**: `{ counts: "category:coffee", needed: 9, reward: "1 café gratuit" }`. Never write logic specific to one café.
- **Feature flags**: `cafes.features` decides which modules are on.
- **Overrides**: a truly one-off component for one café goes in `src/overrides/<slug>/` and is loaded by slug. Rare. **Ask me first.**
- Rule of thumb: if two cafés could want it, it's a setting or a module. If only one café ever would, it doesn't go in the product.

---

## 6. Folder structure

```
src/
  routes/
    index.tsx              ← landing page (Cups marketing, plain shadcn)
    $slug.tsx              ← customer layout: loads café, injects brand on :root
    $slug/index.tsx        ← customer home: renders the café's blocks in its order
    dashboard/...          ← owner dashboard (plain shadcn, inside DashboardShell)
    staff/...              ← staff scan page (plain shadcn)
    api/stripe/webhook.ts  ← Stripe webhook (server route, verified + idempotent)
    api/square/webhook.ts  ← Square webhook (server route)
    api/square/oauth.ts    ← Square OAuth callback
  server/
    db/schema.ts           ← Drizzle schema
    db/index.ts            ← raw db client (only used inside tenant.ts and migrations)
    db/tenant.ts           ← forCafe(cafeId) scoped helper 🔒
    auth.ts                ← Better Auth config
    cafe.ts                ← resolve current café (slug/domain/org)
    rewards.ts             ← reward program engine (pure functions)
    matching.ts            ← payment ↔ member matching (pure functions)
  blocks/                  ← customer page blocks (Hero, PunchCard, News...), shadcn + theme tokens
  overrides/               ← rare per-café components (ask first)
  components/ui/           ← shadcn
  components/customer/     ← customer UI that isn't a block (phone login, onboarding)
  lib/cafe-config.ts       ← brand validation + theme → CSS variables
tests/
```

Keep business logic (rewards, matching) in **pure functions** so it's easy to test.

---

## 7. Testing and errors

- **Vitest** for unit + integration tests. Must-have tests:
  - tenant isolation (café A can't touch café B), for every tenant table
  - reward engine (stamps count, reward unlocks at `needed`, multiple programs)
  - payment matching (fingerprint match, time-window match, ambiguous case)
  - webhook idempotency (same event twice = credited once)
- **Playwright** later, for 2–3 key flows (customer links card, staff scans member, owner edits branding).
- **Sentry** for error tracking in production (server + client). Never swallow errors silently.
- Use a separate Neon branch/database for tests.

---

## 8. How to work with me

- I'm a junior dev. Explain non-obvious decisions briefly so I learn.
- When giving code changes, show the **FULL file**, not snippets.
- One focused task at a time. If a task is big, propose a short plan first.
- Ask before: adding dependencies, changing the DB schema, adding an override, anything touching auth or payments.
- Schema changes = Drizzle migrations, never manual DB edits.
- I'm not a designer: for customer UI, propose clean, polished defaults (good spacing, spring animations, mobile-first).
- End every task with: what changed, the 🔒 tenant-lock check, and what to test manually.

---

## 9. Build order / status

Phase 1: foundation (no Square yet)
- [x] Project setup: TanStack Start, TS strict, Tailwind v4, shadcn, Drizzle + Neon, Vitest, Sentry
- [x] Schema: `cafes`, `members`, `reward_programs`, `member_progress`
- [x] `forCafe(cafeId)` helper + isolation tests 🔒
- [x] Seed Sacré Cœur + a second fake café (to prove theming/isolation)
- [x] `/$slug` branded layout + blocks (Hero, PunchCard with Motion, News)
- [x] Reward engine (pure functions) + tests

Phase 2: accounts, self-serve cafés
- [x] Better Auth: café organizations (owner/staff), customer phone login
- [x] Customer onboarding: first name after the first SMS login
- [x] A. Owner signup + email verification (Resend) + create café as a draft (hidden from the public)
- [x] B. Owner onboarding wizard (`/dashboard/bienvenue`): logo (R2) → features → loyalty → infos → style → page (drag & drop blocks) → preview (signed QR link to open the draft on their phone)
- [x] C. "Publier mon café": Stripe Checkout with trial → café becomes active; subscription lifecycle (Suspended, Réactiver); "Gérer mon abonnement" (Stripe portal)
- [ ] C2. Unpaid drafts deleted after 30 days (issue #13)
- [x] Landing page (wireframe) + dashboard frame with breadcrumb
- [ ] Customer app redesign: clean, professional `/$slug`
- [ ] D. Invite employees: single-use code/QR, expires in 48 h, staff role only
- [ ] Dashboard: members list

Phase 3: Square
- [ ] Square OAuth (connect a café)
- [ ] Payment webhook (verified, idempotent) + store payments
- [ ] QR link flow + fingerprint matching + tests
- [ ] Staff scan page

Phase 4: polish
- [ ] Wallet passes (Apple + Google)
- [ ] PWA manifest per café, SMS notifications
- [ ] More blocks, custom domains

---

## Agent skills

### Issue tracker

Issues live in GitHub Issues for PhilippeCossette/Cups (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
