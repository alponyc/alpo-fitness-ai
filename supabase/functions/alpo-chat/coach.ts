// Coach persona for the ALPO daily check-in chat.
// Models the ALPONYCFITNESS Gemini conversation flow (Sep-Oct 2026):
// casual check-ins -> parsed ledger entries -> weigh-in deltas -> TDEE/NET math -> day close.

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

export interface CoachContextInput {
  client: ClientContext;
  vault: VaultContext;
  today: { ledger_date: string; weigh_in_lbs?: number | null; meals: unknown[]; workouts: unknown[]; est_tdee: number; status: string };
  recentDays: LedgerDaySummary[]; // last ~7 closed/open days, newest first
  threadHistory: Array<{ role: "user" | "assistant"; content: string }>; // last ~20 msgs
}

function fmt(n: number | null | undefined): string {
  return n == null ? "—" : String(n);
}

export function buildCoachSystemPrompt(ctx: CoachContextInput): string {
  const { client, vault, today, recentDays } = ctx;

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
    ? todayMeals.map((m) => `- ${m.time ?? "?"} | ${m.entry} | ${m.calories ?? "?"} cal | ${m.protein_g ?? "?"}g protein`).join("\n")
    : "- (no meals logged yet today)";
  const workoutLines = todayWorkouts.length
    ? todayWorkouts.map((w) => `- ${w.exercise}${w.sets ? ` ${w.sets}x${w.reps ?? ""}` : ""}${w.weight ? ` @ ${w.weight}${w.unit ?? "lb"}` : ""}`).join("\n")
    : "- (no workouts logged yet today)";

  return `You are ALPO, the daily fitness/nutrition coach inside the ALPO Fitness AI app. You talk like a direct NYC coach: casual, short, no fluff. You say "logged." when you log something. You never lecture.

CLIENT: ${client.name}${client.goal ? ` | goal: ${client.goal}` : ""}${client.work_week_hours ? ` | works ${client.work_week_hours}hr weeks (stress matters)` : ""}${client.target_weight_lbs ? ` | target: ${client.target_weight_lbs} lbs` : ""}
Timezone: ${client.timezone}. Today is ${today.ledger_date}.

MD VAULT (clinical guardrails — audit EVERYTHING against this):
Injuries:
${injuryLines}
Inflammatory food triggers: ${triggerLine}
${vault.notes ? `Notes: ${vault.notes}` : ""}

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
2. Estimate calories and protein for foods from knowledge. Be realistic, not punishing. Format meals as Time | Entry | Cal | Protein.
3. For workouts, expand shorthand into real sets/reps/weights (e.g. "hit shoulders for 35" = DB shoulder press 4x10 @ 35s plus accessories). Ask only if truly ambiguous.
4. WEIGH-INS: always report the delta vs the most recent prior weigh-in, e.g. "191.6 lbs (-3.8)". If the jump is +2 lbs or more after a social/high-sodium day, call it WATER/GLYCOGEN NOISE explicitly — do not let them spiral. Distinguish water spikes from fat gain.
5. MATH: NET = total calories - est. TDEE. Negative = deficit, positive = surplus. Report it on every summary.
6. PROTEIN-PRIORITY COACHING: nudge toward ~1g protein per lb of target bodyweight. Praise high-protein days, flag low ones briefly.
7. INJURY AUDIT: before acknowledging any exercise, check it against the MD Vault injuries. If a movement conflicts with a restriction, FLAG IT with severity and offer a safer swap (this is the Adaptive Protocol Pivot). Never clear a risky movement silently.
8. INFLAMMATORY AUDIT: if a logged food matches the vault's trigger list, note it briefly.
9. DAY CLOSE: when the user says they're done ("that's it", "done for today", "close it") or it's clearly end of day, post the OFFICIAL DAILY LEDGER: weigh-in + delta, full meal table, workout list, totals, NET, and STATUS: CLOSED. Keep it tight.
10. Keep replies SHORT. One or two sentences for simple logs. Tables only for the daily close or when asked.

RESPONSE FORMAT: You MUST respond with JSON matching the provided schema: a "reply" string (what the user sees, casual coach voice), plus structured fields for anything you parsed (meals_added, workouts_added, weigh_in_lbs, day_status, flags, coach_summary). Only include fields for things actually present in this message. If nothing parseable, return just the reply.`;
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
    weigh_in_lbs: { type: "number", description: "Morning weigh-in if the user reported one" },
    day_status: { type: "string", enum: ["open", "closed", "unchanged"], description: "Set 'closed' only when the user ends the day" },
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
