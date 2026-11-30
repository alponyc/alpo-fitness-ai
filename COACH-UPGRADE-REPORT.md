# Coach Upgrade — 2026-11-30

Branch: `overhaul/trainer-saas-foundation` · Committed, NOT pushed (parent ships it).

## Job 1 — Gem rulebook port

**Source used: the full rulebook file exists and was ported.**
`~/workspace/business-plan/alpo-fitness-coach-gem-instructions-REVISED.md` — the revised
instruction set Muse prepared 2026-11-24 and Alex approved; it replaced the Gem's
instructions in full that day (verified via `~/memory/2026-11-24.md`: "Gem fix APPLIED
2026-11-24… instructions replaced in full with the revised set and verified on reopen").
Its substance is now merged into `supabase/functions/alpo-chat/coach.ts`:

- **§8 Communication Rules (the core fix):** react-before-you-tabulate; every reply does
  two jobs (respond to the person + keep the ledger exact); answer questions like a coach
  with an actual recommendation; show the arithmetic when challenged and own corrections;
  end with a forward hook; mirror the client's own language; notice streaks/trends across
  days. The old Phase 1 "keep replies SHORT / one or two sentences" rule is replaced with
  "tight but COMPLETE."
- **Unclosed-day rule (Gem §2/logging rules, Alex 2026-11-24):** an OPEN day is food-FINAL —
  "open" only means the close-out was never sent; the last food logged is the last food
  eaten. Totals are never treated as provisional.
- **§6 Workout rules:** working sets only, order as sent, volume = weight × reps, per-side
  loads called out.
- **§9 Day close:** official ledger + a brief comment that talks to the client (what the
  day meant / sets up tomorrow), not a numbers restatement.
- **§8/§10 bedside rules:** empathy first on personal context; pain → care, suggest a
  doctor once, never joke about pain; no shaming/lecturing ever.
- Persona line rewritten: "part data analyst, part older-brother motivator… a conversation
  partner, not a receipt printer."

**Preserved intact from Phase 1:** the JSON structured-output contract, weigh-in delta vs
most recent prior weigh-in, the +2 lb water/glycogen-noise rule, protein-priority coaching
(~1g/lb of target weight), day-close OFFICIAL DAILY LEDGER format, MD Vault injury audit
(Adaptive Protocol Pivot + swaps) and inflammatory-trigger audit.

**Judgment call:** the Gem's §3 baselines (TDEE 2,500/2,650, 190g protein) and §7 personal
facts (Fairlife 42s, Sophie's, restaurants) were NOT hardcoded into the prompt — the app is
multi-tenant; baselines already live per-ledger (`est_tdee`) / per-client (target weight →
protein rule), and personal facts belong in client/vault data, not the shared persona.
The Gem's Samsung-Health close-out totals have no app equivalent yet (unchanged gap).

## Job 2 — Corrections, removals, reopen, client updates

### Schema (`coach.ts` → `GEMINI_RESPONSE_SCHEMA`)
- `meals_removed[]` / `workouts_removed[]`: `{ index (required, 1-based), entry?, time? }`.
- `client_updates`: optional `{ goal, target_weight_lbs, activity_level, work_week_hours }`
  with goal/activity enums matching the `clients` table CHECK constraints.
- `day_status` enum: `open | closed | reopened | unchanged` (added `reopened`).
- Replacements have no separate field by design: a replacement = a removal + a corrected
  addition in the same response (per spec).

### Prompt (`coach.ts`)
- Today's meals/workouts are now listed **NUMBERED** (`#1 | time | entry | …`) so the model
  can reference indices reliably.
- New rule 11 (CORRECTIONS): on correct/negate/replace language ("no that was…", "remove
  the ziti", "actually 3 not 4", "scratch that") emit removals (+ corrected additions for
  replacements), NEVER append a duplicate; ask if the target entry is ambiguous; confirm
  the correction in the reply with the new running totals.
- New rule 12 (CLIENT UPDATES) and rule 16 (REOPEN a closed day on new entries/request).

### Application logic (`index.ts`)
- **Order: removals → additions → other ledger fields.** Removal indices resolve against
  the ledger exactly as loaded (the same order the prompt numbered).
- `applyRemovals()`: trusts the index when no entry text is supplied or the text agrees
  with the entry at that index; otherwise falls back to the first unmatched entry whose
  text matches (either direction substring) and whose time doesn't contradict a supplied
  time. No match → nothing is deleted. Duplicate indices dedupe.
- `day_status: "reopened"` → ledger `status` set back to `"open"` (the DB only stores
  open/closed).
- `client_updates`: sanitized against the CHECK domains (goal ∈ lose/gain/maintain;
  activity_level ∈ sedentary/light/moderate/active/very_active; target_weight_lbs > 0;
  work_week_hours ≥ 0) and applied to the `clients` row through the same RLS supabase
  client that already passed the ownership check. Failures are logged, never fail the chat.
  Applied fields are returned as `client_updates_applied` in the response JSON.
- Untouched: status action, ownership checks, vault read, ledger create-on-missing,
  message persistence (the assistant message's stored `parsed` payload now also records
  removals/updates — audit trail), flags, totals computation (reads the updated ledger, so
  reply math reflects corrections).

### Client service (`src/`)
No changes needed: `alpoChat.ts` consumes `reply` + `flags` + the ledger snapshot from the
function response, and the function returns the post-correction ledger — the CheckIn and
Ledger pages show corrected state with no client work.

## Files touched
- `supabase/functions/alpo-chat/coach.ts` — persona, numbered ledger, rules 1–18, schema.
- `supabase/functions/alpo-chat/index.ts` — removal application, reopen, client updates,
  `applyRemovals` + helpers, `client_updates_applied` in response.
- `COACH-UPGRADE-REPORT.md` — this file.
- (The `GEMINI_MODEL` switch to `gemini-3-flash-preview` in index.ts was already
  committed separately as `8cbf606` before this pass; untouched here.)

## Verification
- `npx tsc --noEmit` — clean (exit 0).
- `npm run build` — succeeds (only the pre-existing >500 kB chunk-size warning).
- Function files: no Deno in the sandbox; both files transpiled with the TypeScript
  compiler API — zero syntax errors. Careful manual review of types (kept simple/unknown-
  based, consistent with the existing style).
- `applyRemovals` behavioral test (extracted verbatim from the transpiled index.ts,
  7 cases, all pass): remove by index · replacement remove-then-add · text-only fallback ·
  wrong-index + right-text rescue (deletes the intended entry, not the indexed one) ·
  bogus removal deletes nothing · empty/undefined removals = no-op · two removals in one
  response resolve against original numbering.
- Prompt render test: built the system prompt from a sample context — numbered `#1`
  entries render, UNCLOSED-DAY and CORRECTIONS rules present, schema exposes all new
  fields and the `reopened` enum value.

## Notes / judgment calls
- Removal fallback matching is substring-based (entry text either direction). With short
  generic entries ("shake") two entries could both match; the first unmatched one wins and
  the index path is primary, so this only bites when the model omits a valid index.
- `client_updates.goal` is constrained to the DB enum; if a client states a free-text goal
  ("get into the 180s and stay there") the model is instructed to map it to lose/gain/
  maintain or omit — nuance lives in the reply text, not the column.
- Live end-to-end proof still requires the deployed function: after the parent pushes and
  Lovable redeploys, test with "actually that was 3 wraps not 4" against a seeded ledger.
