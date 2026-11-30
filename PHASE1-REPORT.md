# PHASE 1 REPORT — Trainer-SaaS Foundation + Gemini Chat Architecture

Branch: `overhaul/trainer-saas-foundation` (off `main`). Nothing pushed to `main`. Demo UI untouched.

## What was built

### 1. Multi-tenant data model (Supabase migration)
`supabase/migrations/20261005120000_*.sql` — new tables, old demo `profiles` table left in place:

- **trainers** — one row per trainer login (`user_id` → `auth.users`). Alex is trainer #1; his own personal client row lives under his trainer account ("Built for One. Ready for Many.").
- **clients** — the trainer's roster: name, contact, age/gender/height, activity level, goal, start/target weight, `work_week_hours` (stress metric), timezone, `invite_status`.
- **daily_ledgers** — the "Official Daily Ledger" per client per day: `weigh_in_lbs`, `meals` JSONB (time/entry/calories/protein_g), `workouts` JSONB (exercise/sets/reps/weight/unit/duration/calories), `est_tdee` (default 2800), `status` open/closed, `coach_summary`. Unique on (client_id, ledger_date).
- **md_vault** — clinical guardrails per client: injuries (area/type/restrictions), conditions, medications, `inflammatory_triggers`, notes. This is the RAG context source.
- **chat_threads / chat_messages** — check-in conversations; messages carry a `parsed` JSONB column with the structured extraction (meals/workouts/weigh-in/flags).
- **RLS**: trainers see only their own rows; all client-scoped tables resolve through a `SECURITY DEFINER` helper `trainer_owns_client()` — full tenant isolation, no cross-trainer reads.

### 2. Gemini-powered daily check-in chat
- **Edge function** `supabase/functions/alpo-chat/`:
  - `coach.ts` — system-prompt builder + Gemini `responseSchema`. Persona models the ALPONYCFITNESS flow: casual check-ins ("had peppersteak", "hit shoulders for 35"), parsed ledger entries, weigh-in deltas ("191.6 lbs (-3.8)"), TDEE/NET math, Open/Closed day status, protein-priority coaching, water-spike vs fat-gain distinction, injury + inflammatory auditing against the MD Vault (Adaptive Protocol Pivots: flag risky movement + safer swap).
  - `index.ts` — request handler: verifies caller owns the client, loads MD Vault + today's ledger + last 7 days + last 20 messages (RAG context injection), calls `gemini-2.5-flash` with `responseMimeType: application/json` + structured schema, upserts the ledger, stores user+assistant messages, returns `{ reply, flags, ledger }`. Also serves `action: "status"` (key-configured probe, never reveals the key).
- **Client service** `src/services/alpoChat.ts` — typed wrapper: `sendCheckIn`, `getOrCreateThread`, `getThreadMessages`, `getGeminiStatus`, `GeminiNotConfiguredError`.
- **Settings hook** `src/hooks/useGeminiSettings.ts` — config state (`checking|configured|not_configured|error`) + in-app setup guide pointing at Google AI Studio.

### 3. What's STUBBED (needs the user)
- **GEMINI_API_KEY is not set.** The chat returns a clean `gemini_not_configured` error until then. Setup: get a free key at **https://aistudio.google.com** → Supabase dashboard → Edge Functions → Secrets → add `GEMINI_API_KEY` → redeploy `alpo-chat`. (CLI: `supabase secrets set GEMINI_API_KEY=<key>`.)
- The edge function is **not deployed** yet — needs `supabase functions deploy alpo-chat` against the project (`ptpgirtumgiiuqclypke`) with a linked Supabase CLI session.
- The migration is **not applied** to the hosted DB yet — needs `supabase db push` (or run the SQL in the dashboard). After applying, regenerate TS types: `supabase gen types typescript --project-id ptpgirtumgiiuqclypke > src/integrations/supabase/types.ts`.
- No Supabase credentials were available in this environment, so migrations/edge function are **code-complete but unexecuted against the live project**.

### 4. Demo preservation
All existing pages (Splash, Onboarding, Auth, Dashboard, Kitchen, Scanner, MedicalVault, Research, Vitality, Settings) and components are untouched. New code is additive: `src/services/`, `src/hooks/useGeminiSettings.ts`, `supabase/functions/alpo-chat/`, one new migration.

## What Phase 2 (client app UI) needs
- Real chat UI page wired to `sendCheckIn` (replaces demo Scanner/Kitchen inputs for the client role).
- Daily ledger view rendering `daily_ledgers` (Time|Entry|Cal|Prt tables, weigh-in delta, NET, Open/Closed).
- MD Vault editor (injuries/restrictions form).
- Onboarding flow writing to `trainers` + `clients` + `md_vault` (replaces demo `profiles` writes).
- Migrate Alex's demo profile → trainer #1 + personal client row; seed MD Vault (left elbow surgery, 37.5hr weeks); import the Sep 29–Oct 4 ALPONYCFITNESS ledger as the first real data.

## What Phase 3 (trainer dashboard) needs
- Roster view (clients list, invite flow → `invite_status`).
- Per-client oversight: ledger history, flags feed (injury_risk/inflammatory/low_protein), protocol adjustments.
- Billing/subscription (Stripe) — out of scope for Phase 3 start; decide provider.
- Trainer-facing RAG: aggregate insights across the roster ("3 clients flagged low protein this week").

## Verification status
- [x] Branch created, all files committed locally (pending parent review before any push)
- [x] Migration SQL written (not applied to hosted DB — no credentials here)
- [x] Edge function written (not deployed)
- [x] `tsc --noEmit` — whole project typechecks clean (exit 0), including new `src/services/alpoChat.ts` and `src/hooks/useGeminiSettings.ts`
- [x] Edge function syntax check — no TS1xxx syntax errors in `supabase/functions/alpo-chat/` (Deno runtime not available here; deploy-time check still needed)
- [ ] End-to-end chat test — blocked on GEMINI_API_KEY + deployment (user action)
