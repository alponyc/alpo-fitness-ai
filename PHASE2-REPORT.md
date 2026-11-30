# PHASE 2 REPORT — Real UI wired to the Phase 1 backend

Branch: `overhaul/trainer-saas-foundation` · Commit: Phase 2 (local only, not pushed).
Demo pages and demo profile flow untouched except where noted.

## What was built

### Service + resolution layer
- `src/services/trainerSaaS.ts` — typed service for the Phase 1 tables
  (`trainers`, `clients`, `daily_ledgers`, `md_vault`). `types.ts` predates the
  Phase 1 migration, so the tables are typed locally here (the `as any` cast on
  the Supabase client is confined to this module). Includes
  `ensureTrainerClientVault()` — idempotent onboarding sync — plus ledger
  reads, previous-weigh-in lookup, NET totals (intake − est. TDEE, matching the
  `alpo-chat` edge function), and vault read/upsert with JSONB normalization
  (conditions stored as `{name, notes}`, medications/triggers as string lists).
- `src/hooks/useActiveClient.ts` — resolves the signed-in user's trainer row
  and active client row for Phase 2 pages. States: loading / ready /
  no_client / signed_out / error — errors are shown honestly, never replaced
  with demo data.
- `src/components/Phase2States.tsx` — shared loading / error / no-client states.

### 1. Check-in chat — `/check-in` (`src/pages/CheckIn.tsx`)
Chat UI in the app's design language (black, red #FF0000, radius 0, uppercase
black headings, JetBrains Mono data). Wired to `src/services/alpoChat.ts`:
creates/loads the client's thread, loads history, sends via `sendCheckIn`,
renders the assistant reply, any returned flags (severity-styled cards with
swap suggestions), and the returned ledger snapshot strip. When Gemini is not
configured — from the `useGeminiSettings` status probe or a thrown
`GeminiNotConfiguredError` — the page shows the in-app setup guide (AI Studio
key → Supabase Edge Function secret steps). No replies are faked.

### 2. Daily ledger — `/ledger` (`src/pages/Ledger.tsx`)
Renders the real `daily_ledgers` row for the active client for a selected day
(day stepper + back-to-today): weigh-in hero with delta vs the previous
weigh-in on record, Open/Closed badge, CAL IN / PROTEIN / EST TDEE / NET strip,
meals table (Time | Entry | Cal | Protein) with totals, workouts list, and the
coach summary when present. Empty state when no ledger exists for the day.

### 3. MD Vault editor (`src/components/MdVaultEditor.tsx`, on `/medical`)
New "Vault Editor — Live Data" section at the top of the existing Medical
Vault page (demo sections below it untouched). Reads the client's real
`md_vault` row and upserts on save: injuries (area, type, severity, date,
restrictions, notes — add/remove), conditions (add/remove), medications &
supplements, inflammatory triggers, and vault notes. Save failures surface
in-page with "nothing was written."

### 4. Onboarding wiring (`src/pages/Onboarding.tsx`)
Completing onboarding still does the legacy demo `profiles` write first. It
then calls `ensureTrainerClientVault()`: creates the trainer row for the
signed-in user (Phase 1 model: every owner is trainer of their own personal
client row), the first client row (from the form: name, goal, age, gender,
activity level, start weight), and an empty `md_vault` row — idempotently, so
re-running never duplicates or wipes data. If the real sync fails (e.g.
migration not applied / backend unreachable), the error is shown in-page with
the raw message and a "Continue to demo dashboard" button — the demo flow is
never blocked and the failure is never hidden.

### 5. Navigation
BottomNav already carries 7 tabs, so Check-In and Daily Ledger were added to
the AppHeader profile dropdown (existing pattern), above Add Profile. No
existing tabs or menu items removed.

## Verification
- `npx tsc --noEmit` — clean (exit 0).
- `npm run build` — succeeds (1822 modules, built in ~8s; only the pre-existing
  >500 kB chunk-size warning).
- Environment note: this sandbox's `node_modules` shipped with corrupted
  native binaries (esbuild 4.7 MB truncated/segfaulting, @swc/core 6.8 MB vs
  36 MB/bus-error) and no `.bin` directory. Repaired locally by re-fetching
  the exact published binaries (`@esbuild/linux-x64@0.21.5`,
  `@swc/core-linux-x64-gnu@1.13.2`) into `node_modules` (gitignored — no repo
  change) and restoring the `.bin` symlinks for vite/tsc.

## New gaps discovered (beyond the known Phase 1 activation steps)
1. **No client switcher for Phase 2 pages yet.** `useActiveClient` defaults to
   the trainer's first client; the demo profile switcher switches `profiles`
   rows, not `clients` rows. A roster/client picker belongs with Phase 3.
2. **Medications shape is an assumption.** The migration leaves `medications`
   JSONB unshaped; the editor stores a string list and normalizes objects with
   a `name` field on read. If a richer med schema is wanted, decide before
   real data accumulates.
3. **Ledger is read-only in the UI.** Day close/reopen and manual meal edits
   are not built — today the only writer is the check-in edge function.
4. **Onboarding target weight / height / work week are not collected**, so the
   first client row leaves `target_weight_lbs`, `height_in`, and
   `work_week_hours` null. The form fields don't exist yet in the demo flow.
