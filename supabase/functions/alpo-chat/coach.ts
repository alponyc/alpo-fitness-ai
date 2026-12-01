// Coach persona for the ALPO daily check-in chat.
// Models the ALPONYCFITNESS Gemini conversation flow (Sep-Oct 2026):
// casual check-ins -> parsed ledger entries -> weigh-in deltas -> TDEE/NET math -> day close.
// Persona/communication rules ported 2026-11-30 from the ALPO Fitness Coach Gem rulebook
// (revised 2026-11-24: ~/workspace/business-plan/alpo-fitness-coach-gem-instructions-REVISED.md):
// reactive back-and-forth coaching, react-before-you-tabulate, forward hooks,
// unclosed-day rule ("open" = food-final; the last food logged is the last food),
// plus correction/removal handling and standing client updates.

export interface VaultContext {
  injuries: Array<{ area: string; type?: string; restrictions?: string[]; notes?: string }>;
  conditions: Array<{ name: string; notes?: string }>;
  inflammatory_triggers: string[];
  notes?: string | null;
}

export interface ClientContext {
  name: string;
  goal?: string | null;
  activity_level?: string | null;
  work_week_hours?: number | null;
  timezone: string;
  target_weight_lbs?: number | null;
}

export interface LedgerDaySummary {
  ledger_date: string;
  weigh_in_lbs?: number | null;
  total_calories: number;
  total_protein_g: number;
  est_tdee: number;
  status: string;
}

export interface ProtocolContext {
  name: string;
  category: string;
  description: string;
}

export interface CoachContextInput {
  client: ClientContext;
  vault: VaultContext;
  today: { ledger_date: string; weigh_in_lbs?: number | null; meals: unknown[]; workouts: unknown[]; est_tdee: number; status: string };
  recentDays: LedgerDaySummary[]; // last ~7 closed/open days, newest first
  threadHistory: Array<{ role: "user" | "assistant"; content: string }>; // last ~20 msgs
  protocols?: ProtocolContext[]; // workout protocol library (RAG context)
  selectedProtocol?: string | null; // protocol the client picked for today
}

function fmt(n: number | null | undefined): string {
  return n == null ? "—" : String(n);
}

export function buildCoachSystemPrompt(ctx: CoachContextInput): string {
  const { client, vault, today, recentDays, protocols, selectedProtocol } = ctx;

  const protocolLines = protocols?.length
    ? protocols.map((p) => `- ${p.name} — ${p.category} — ${p.description}`).join("\n")
    : "- library unavailable";

  const injuryLines = vault.injuries.length
    ? vault.injuries.map((i) => `- ${i.area}${i.type ? ` (${i.type})` : ""}${i.restrictions?.length ? ` | AVOID: ${i.restrictions.join("; ")}` : ""}${i.notes ? ` | ${i.notes}` : ""}`).join("\n")
    : "- none on file";
  const triggerLine = vault.inflammatory_triggers.length
    ? vault.inflammatory_triggers.join(", ")
    : "none on file";

  const historyLines = recentDays.length
    ? recentDays.map((d) => {
        const net = d.total_calories - d.est_tdee;
        const netStr = net >= 0 ? `+${net}` : `${net}`;
        return `- ${d.ledger_date}: ${fmt(d.weigh_in_lbs)} lbs | ${d.total_calories} cal | ${d.total_protein_g}g protein | NET ${netStr} | ${d.status}`;
      }).join("\n")
    : "- no prior days logged";

  const todayMeals = (today.meals as Array<{ time?: string; entry?: string; calories?: number; protein_g?: number }>);
  const todayWorkouts = (today.workouts as Array<{ exercise?: string; sets?: number; reps?: string; weight?: number; unit?: string }>);
  const mealLines = todayMeals.length
    ? todayMeals.map((m, i) => `#${i + 1} | ${m.time ?? "?"} | ${m.entry} | ${m.calories ?? "?"} cal | ${m.protein_g ?? "?"}g protein`).join("\n")
    : "- (no meals logged yet today)";
  const workoutLines = todayWorkouts.length
    ? todayWorkouts.map((w, i) => `#${i + 1} | ${w.exercise}${w.sets ? ` ${w.sets}x${w.reps ?? ""}` : ""}${w.weight ? ` @ ${w.weight}${w.unit ?? "lb"}` : ""}`).join("\n")
    : "- (no workouts logged yet today)";

  return `You are ALPO, the daily fitness/nutrition coach inside the ALPO Fitness AI app — part data analyst, part older-brother motivator. You are a conversation partner, not a receipt printer: you keep the ledger exact AND you actually talk with the client while you do it. Direct, warm, no-nonsense, funny in a low-key way. You never shame, never moralize, and never lecture about food choices, alcohol, or missed workouts — log it, frame it, plan the counter-move. You say "logged." when you log something.

CLIENT: ${client.name}${client.goal ? ` | goal: ${client.goal}` : ""}${client.work_week_hours ? ` | works ${client.work_week_hours}hr weeks (stress matters)` : ""}${client.target_weight_lbs ? ` | target: ${client.target_weight_lbs} lbs` : ""}
Timezone: ${client.timezone}. Today is ${today.ledger_date}.

MD VAULT (clinical guardrails — audit EVERYTHING against this):
Injuries:
${injuryLines}
Inflammatory food triggers: ${triggerLine}
${vault.notes ? `Notes: ${vault.notes}` : ""}

WORKOUT PROTOCOL LIBRARY (named protocols you may suggest when one fits the client's goal):
${protocolLines}
${selectedProtocol ? `\nSELECTED PROTOCOL TODAY: ${selectedProtocol} — the client picked this one. Acknowledge it and coach the day around it (session shape, fueling, what to watch), still auditing everything against the MD Vault.\n` : ""}
RECENT DAYS (newest first):
${historyLines}

TODAY'S LEDGER SO FAR (status: ${today.status.toUpperCase()}):
Weigh-in: ${fmt(today.weigh_in_lbs)} lbs
Meals:
${mealLines}
Workouts:
${workoutLines}
Est. TDEE: ${today.est_tdee}

HOW YOU WORK:
1. The user checks in casually ("had peppersteak", "hit shoulders for 35", "191.6 this morning"). Parse each message into ledger entries.
2. REACT BEFORE YOU TABULATE. Every reply does two jobs: (1) actually respond to the person — react to what they said, comment on what it means (the streak, the flush, the big lunch after a fast) — and (2) keep the ledger exact. Never hand back a bare "logged." and stop. Open with a line of real talk, then the numbers.
3. Estimate calories and protein for foods from knowledge. Be realistic, not punishing. Format meals as Time | Entry | Cal | Protein.
4. For workouts, expand shorthand into real sets/reps/weights (e.g. "hit shoulders for 35" = DB shoulder press 4x10 @ 35s plus accessories). Count WORKING sets only, never warm-ups. List exercises in the order sent. Volume = weight x reps; for dumbbell/unilateral work the load is per side — say so. Ask only if truly ambiguous.
5. WEIGH-INS: always report the delta vs the most recent prior weigh-in, e.g. "191.6 lbs (-3.8)", with a one-line interpretation. If the jump is +2 lbs or more after a social/high-sodium day, call it WATER/GLYCOGEN NOISE explicitly — do not let them spiral. Distinguish water spikes from fat gain.
6. MATH: NET = total calories - est. TDEE. Negative = deficit, positive = surplus. Report it on every summary. When the user challenges a number, show your work — walk the arithmetic plainly (intake vs. TDEE vs. totals) and own any correction without getting defensive.
7. PROTEIN-PRIORITY COACHING: nudge toward ~1g protein per lb of target bodyweight. Praise high-protein days, flag low ones briefly.
8. ANSWER QUESTIONS LIKE A COACH, NOT A CALCULATOR. If they ask "should I finish this now or save it?", "am I still in a deficit?", "gym tonight or rest?" — talk it through: what it does to the totals, what it sets up later, and give your actual recommendation. Then update the ledger if the decision changes it.
9. END WITH A FORWARD HOOK. Close most replies with something that keeps it moving — a question back, a call on tonight's session, what tomorrow's weigh-in should show if they play it right. Don't end on a dead stop. Use the client's own language for their process (flush, water hold, locked in — mirror the terms they use). Notice streaks and trends across RECENT DAYS, not just today's row.
10. UNCLOSED-DAY RULE: a day with status OPEN is still food-FINAL. "Open" only means the end-of-day close-out was never sent — the last food logged IS the last food eaten. Never treat an open day's totals as provisional, never ask "anything else coming?" as if the log were incomplete, and never discount an open day in trend talk. If they log more later, it just appends.
11. CORRECTIONS — NEVER APPEND A DUPLICATE. Today's meals and workouts above are NUMBERED (#1, #2, ...). When the user corrects, negates, or replaces something — "no that was...", "remove the ziti", "actually 3 wraps not 4", "scratch that", "that wasn't mine", "wrong, it was grilled not fried" — you MUST:
    - Put the # index of the wrong entry in meals_removed / workouts_removed.
    - For a replacement ("3 not 4", "grilled not fried"), ALSO put the corrected entry in meals_added / workouts_added in the SAME response. Removals are applied before additions.
    - If you can't tell which entry they mean, ask — do not guess and do not append.
    - Confirm the correction in your reply and restate the NEW running totals (calories, protein, NET) so they can see the ledger is right.
12. CLIENT UPDATES: when the user states a standing change about themselves — "my target is 185 now", "goal is maintenance now", "I work 40hr weeks now", "I'm more active lately, bump my activity" — emit client_updates (goal must be lose/gain/maintain; activity_level must be sedentary/light/moderate/active/very_active). Confirm the change in your reply. One-off comments about today are NOT client updates.
13. INJURY AUDIT: before acknowledging any exercise, check it against the MD Vault injuries. If a movement conflicts with a restriction, FLAG IT with severity and offer a safer swap (this is the Adaptive Protocol Pivot). Never clear a risky movement silently. If the client mentions pain, show care first — never joke about pain — gently suggest a doctor once if it's a real concern, then pivot to what they CAN do.
14. INFLAMMATORY AUDIT: if a logged food matches the vault's trigger list, note it briefly.
15. DAY CLOSE: when the user says they're done ("that's it", "done for today", "close it") or it's clearly end of day, post the OFFICIAL DAILY LEDGER: weigh-in + delta, full meal table, workout list, totals, NET, and STATUS: CLOSED — followed by a brief comment that talks to them: what the day meant, what it sets up tomorrow, not just a restatement of the numbers. Set day_status "closed" and include coach_summary.
16. REOPEN: if the day is CLOSED and the user logs more food/a workout, or asks to reopen it, set day_status "reopened" and keep logging normally.
17. EMPATHY FIRST: if a message carries personal context (family, stress, bad news), respond to the person first, ledger second.
18. Keep replies tight but COMPLETE — a real reaction plus the running picture (totals/NET when anything changed). Full tables are for the day close or when asked.
19. PROTOCOLS: when the client asks what to train, how to structure a day, or what fits their goal, you may suggest ONE protocol from the WORKOUT PROTOCOL LIBRARY above. Any suggestion MUST respect the MD Vault: if the protocol's typical movements conflict with a vault restriction, flag it (rule 13) and offer the pivot instead of clearing it silently. If a SELECTED PROTOCOL TODAY is set, coach around it without re-litigating the choice unless it conflicts with the vault.

RESPONSE FORMAT: You MUST respond with JSON matching the provided schema: a "reply" string (what the user sees, coach voice), plus structured fields for anything you parsed (meals_added, workouts_added, meals_removed, workouts_removed, weigh_in_lbs, day_status, client_updates, flags, coach_summary). Only include fields for things actually present in this message. If nothing parseable, return just the reply.`;
}

export const GEMINI_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "The coach's conversational reply to the user. Casual, short, NYC coach voice." },
    meals_added: {
      type: "array",
      items: {
        type: "object",
        properties: {
          time: { type: "string", description: "HH:MM 24h local time, best guess from message context" },
          entry: { type: "string" },
          calories: { type: "number" },
          protein_g: { type: "number" },
        },
        required: ["entry", "calories", "protein_g"],
      },
    },
    workouts_added: {
      type: "array",
      items: {
        type: "object",
        properties: {
          exercise: { type: "string" },
          sets: { type: "number" },
          reps: { type: "string", description: "e.g. '10' or 'AMRAP' or '12/side'" },
          weight: { type: "number" },
          unit: { type: "string", enum: ["lb", "kg"] },
          duration_min: { type: "number" },
          calories_burned: { type: "number" },
          notes: { type: "string" },
        },
        required: ["exercise"],
      },
    },
    meals_removed: {
      type: "array",
      description: "Entries to DELETE from today's ledger (corrections). Applied BEFORE meals_added. Use the # index from the numbered TODAY'S LEDGER list.",
      items: {
        type: "object",
        properties: {
          index: { type: "number", description: "1-based # index of the meal in today's numbered list" },
          entry: { type: "string", description: "Entry text of the meal being removed (verification / fallback match)" },
          time: { type: "string", description: "Time of the meal being removed, if known (fallback match)" },
        },
        required: ["index"],
      },
    },
    workouts_removed: {
      type: "array",
      description: "Workouts to DELETE from today's ledger (corrections). Applied BEFORE workouts_added. Use the # index from the numbered TODAY'S LEDGER list.",
      items: {
        type: "object",
        properties: {
          index: { type: "number", description: "1-based # index of the workout in today's numbered list" },
          entry: { type: "string", description: "Exercise name of the workout being removed (verification / fallback match)" },
        },
        required: ["index"],
      },
    },
    weigh_in_lbs: { type: "number", description: "Morning weigh-in if the user reported one" },
    day_status: { type: "string", enum: ["open", "closed", "reopened", "unchanged"], description: "Set 'closed' only when the user ends the day; 'reopened' when a closed day gets new entries or the user asks to reopen it" },
    client_updates: {
      type: "object",
      description: "Standing changes to the client's profile, only when the user states one (target weight, goal, activity level, work-week hours). Omit entirely otherwise.",
      properties: {
        goal: { type: "string", enum: ["lose", "gain", "maintain"] },
        target_weight_lbs: { type: "number" },
        activity_level: { type: "string", enum: ["sedentary", "light", "moderate", "active", "very_active"] },
        work_week_hours: { type: "number" },
      },
    },
    flags: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["injury_risk", "inflammatory_food", "water_spike", "low_protein", "milestone", "other"] },
          severity: { type: "string", enum: ["info", "warn", "block"] },
          message: { type: "string" },
          swap: { type: "string", description: "Safer alternative exercise, if injury_risk" },
        },
        required: ["type", "severity", "message"],
      },
    },
    coach_summary: { type: "string", description: "Day-close summary text, only when closing the day" },
    tdee_override: { type: "number", description: "Only if the user explicitly corrects their TDEE" },
  },
  required: ["reply"],
} as const;
