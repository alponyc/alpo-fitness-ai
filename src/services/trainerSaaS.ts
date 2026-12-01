// Phase 2 service layer for the Phase 1 trainer-SaaS tables.
//
// src/integrations/supabase/types.ts was generated before the Phase 1
// migration and only knows the demo `profiles` table. Regenerating it needs
// the live project, so the Phase 1 tables are typed locally here instead.
// All reads/writes still go through the shared Supabase client (RLS enforced
// server-side); the `as any` casts are confined to this module so the rest of
// the app sees clean, typed interfaces.

import { supabase } from "@/integrations/supabase/client";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export interface TrainerRow {
  id: string;
  user_id: string;
  display_name: string;
  business_name: string | null;
  email: string | null;
  created_at: string;
  updated_at: string;
}

export type ClientGoal = "lose" | "gain" | "maintain";
export type ClientActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type ClientGender = "Male" | "Female" | "Other";
export type InviteStatus = "invited" | "active" | "paused" | "archived";

export interface ClientRow {
  id: string;
  trainer_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  age: number | null;
  gender: ClientGender | null;
  height_in: number | null;
  activity_level: ClientActivityLevel | null;
  goal: ClientGoal | null;
  start_weight_lbs: number | null;
  target_weight_lbs: number | null;
  work_week_hours: number | null;
  timezone: string;
  invite_status: InviteStatus;
  created_at: string;
  updated_at: string;
}

export interface LedgerMeal {
  time?: string;
  entry: string;
  calories: number;
  protein_g: number;
}

export interface LedgerWorkout {
  exercise: string;
  sets?: number | null;
  reps?: string | null;
  weight?: number | null;
  unit?: "lb" | "kg" | null;
  duration_min?: number | null;
  calories_burned?: number | null;
  notes?: string | null;
}

export interface DailyLedgerRow {
  id: string;
  client_id: string;
  ledger_date: string; // YYYY-MM-DD
  weigh_in_lbs: number | null;
  meals: LedgerMeal[];
  workouts: LedgerWorkout[];
  est_tdee: number;
  status: "open" | "closed";
  coach_summary: string | null;
  created_at: string;
  updated_at: string;
}

export interface VaultInjury {
  area: string;
  type: string;
  date?: string;
  severity?: "low" | "moderate" | "high" | string;
  restrictions: string[];
  notes?: string;
}

export interface VaultCondition {
  name: string;
  notes?: string;
}

export interface MdVaultRow {
  id: string;
  client_id: string;
  injuries: VaultInjury[];
  conditions: VaultCondition[];
  /** Stored as JSONB; the app edits it as a plain list of names/labels. */
  medications: string[];
  inflammatory_triggers: string[];
  notes: string | null;
  updated_at: string;
}

export interface MdVaultInput {
  injuries: VaultInjury[];
  conditions: VaultCondition[];
  medications: string[];
  inflammatory_triggers: string[];
  notes: string | null;
}

// ---------- helpers ----------

function asNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeStringList(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        return String(o.name ?? o.label ?? o.entry ?? "").trim();
      }
      return String(item ?? "").trim();
    })
    .filter(Boolean);
}

function normalizeConditions(v: unknown): VaultCondition[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (typeof item === "string") return { name: item };
      if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        return { name: String(o.name ?? "").trim(), notes: o.notes ? String(o.notes) : undefined };
      }
      return { name: "" };
    })
    .filter((c) => c.name);
}

function normalizeInjuries(v: unknown): VaultInjury[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      return {
        area: String(o.area ?? "").trim(),
        type: String(o.type ?? "").trim(),
        date: o.date ? String(o.date) : undefined,
        severity: o.severity ? String(o.severity) : undefined,
        restrictions: normalizeStringList(o.restrictions),
        notes: o.notes ? String(o.notes) : undefined,
      } as VaultInjury;
    })
    .filter((i): i is VaultInjury => !!i && !!i.area);
}

function normalizeLedger(row: Record<string, unknown>): DailyLedgerRow {
  return {
    ...(row as unknown as DailyLedgerRow),
    weigh_in_lbs: asNumber(row.weigh_in_lbs),
    est_tdee: asNumber(row.est_tdee) ?? 2800,
    meals: Array.isArray(row.meals) ? (row.meals as LedgerMeal[]) : [],
    workouts: Array.isArray(row.workouts) ? (row.workouts as LedgerWorkout[]) : [],
  };
}

function normalizeVault(row: Record<string, unknown>): MdVaultRow {
  return {
    id: String(row.id),
    client_id: String(row.client_id),
    injuries: normalizeInjuries(row.injuries),
    conditions: normalizeConditions(row.conditions),
    medications: normalizeStringList(row.medications),
    inflammatory_triggers: normalizeStringList(row.inflammatory_triggers),
    notes: row.notes ? String(row.notes) : null,
    updated_at: String(row.updated_at ?? ""),
  };
}

/** Local YYYY-MM-DD (not UTC) for a Date. */
export function toLocalISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayISODate(): string {
  return toLocalISODate(new Date());
}

// ---------- trainers / clients ----------

export async function getTrainerForUser(userId: string): Promise<TrainerRow | null> {
  const { data, error } = await db
    .from("trainers")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`could not load trainer record: ${error.message}`);
  return (data as TrainerRow | null) ?? null;
}

export async function listClientsForTrainer(trainerId: string): Promise<ClientRow[]> {
  const { data, error } = await db
    .from("clients")
    .select("*")
    .eq("trainer_id", trainerId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`could not load clients: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    ...(r as unknown as ClientRow),
    age: asNumber(r.age),
    height_in: asNumber(r.height_in),
    start_weight_lbs: asNumber(r.start_weight_lbs),
    target_weight_lbs: asNumber(r.target_weight_lbs),
    work_week_hours: asNumber(r.work_week_hours),
  }));
}

export interface EnsureOnboardingInput {
  userId: string;
  email?: string | null;
  name: string;
  goal?: ClientGoal | null;
  age?: number | null;
  gender?: ClientGender | null;
  activityLevel?: ClientActivityLevel | null;
  startWeightLbs?: number | null;
  businessName?: string | null;
}

export interface EnsureOnboardingResult {
  trainer: TrainerRow;
  client: ClientRow;
  vault: MdVaultRow;
  createdTrainer: boolean;
  createdClient: boolean;
  createdVault: boolean;
}

/**
 * Idempotent onboarding sync (Phase 2):
 * signed-in owner -> trainers row -> first (personal) client row -> empty
 * md_vault row. In the Phase 1 model every signed-in owner is the trainer of
 * their own personal client row ("Built for One. Ready for Many."), so the
 * trainer row is the container for both solo and trainer accounts.
 * Existing rows are returned untouched (never wipes vault/ledger data).
 */
export async function ensureTrainerClientVault(
  input: EnsureOnboardingInput
): Promise<EnsureOnboardingResult> {
  // 1) Trainer row
  let trainer = await getTrainerForUser(input.userId);
  let createdTrainer = false;
  if (!trainer) {
    const { data, error } = await db
      .from("trainers")
      .insert({
        user_id: input.userId,
        display_name: input.name,
        business_name: input.businessName ?? null,
        email: input.email ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(`could not create trainer record: ${error.message}`);
    trainer = data as TrainerRow;
    createdTrainer = true;
  }

  // 2) First client row (the owner's personal client record)
  const clients = await listClientsForTrainer(trainer.id);
  let client = clients[0] ?? null;
  let createdClient = false;
  if (!client) {
    const { data, error } = await db
      .from("clients")
      .insert({
        trainer_id: trainer.id,
        name: input.name,
        email: input.email ?? null,
        age: input.age ?? null,
        gender: input.gender ?? null,
        activity_level: input.activityLevel ?? null,
        goal: input.goal ?? null,
        start_weight_lbs: input.startWeightLbs ?? null,
        timezone: "America/New_York",
        invite_status: "active",
      })
      .select("*")
      .single();
    if (error) throw new Error(`could not create client record: ${error.message}`);
    client = data as ClientRow;
    createdClient = true;
  }

  // 3) Empty MD vault row (only if none exists — never overwrite)
  const existingVault = await getMdVault(client.id);
  if (existingVault) {
    return { trainer, client, vault: existingVault, createdTrainer, createdClient, createdVault: false };
  }
  const { data, error } = await db
    .from("md_vault")
    .insert({ client_id: client.id, injuries: [], conditions: [], medications: [], inflammatory_triggers: [], notes: null })
    .select("*")
    .single();
  if (error) throw new Error(`could not create MD vault: ${error.message}`);
  return {
    trainer,
    client,
    vault: normalizeVault(data as Record<string, unknown>),
    createdTrainer,
    createdClient,
    createdVault: true,
  };
}

// ---------- daily ledgers ----------

export async function getLedgerForDate(
  clientId: string,
  ledgerDate: string
): Promise<DailyLedgerRow | null> {
  const { data, error } = await db
    .from("daily_ledgers")
    .select("*")
    .eq("client_id", clientId)
    .eq("ledger_date", ledgerDate)
    .maybeSingle();
  if (error) throw new Error(`could not load daily ledger: ${error.message}`);
  return data ? normalizeLedger(data as Record<string, unknown>) : null;
}

/** Most recent ledger before `beforeDate` that has a weigh-in (for delta). */
export async function getPreviousWeighIn(
  clientId: string,
  beforeDate: string
): Promise<{ ledger_date: string; weigh_in_lbs: number } | null> {
  const { data, error } = await db
    .from("daily_ledgers")
    .select("ledger_date, weigh_in_lbs")
    .eq("client_id", clientId)
    .lt("ledger_date", beforeDate)
    .not("weigh_in_lbs", "is", null)
    .order("ledger_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`could not load previous weigh-in: ${error.message}`);
  if (!data) return null;
  const w = asNumber((data as Record<string, unknown>).weigh_in_lbs);
  return w === null ? null : { ledger_date: String((data as Record<string, unknown>).ledger_date), weigh_in_lbs: w };
}

export function ledgerTotals(ledger: DailyLedgerRow) {
  const totalCalories = ledger.meals.reduce((s, m) => s + (Number(m.calories) || 0), 0);
  const totalProtein = ledger.meals.reduce((s, m) => s + (Number(m.protein_g) || 0), 0);
  const workoutCalories = ledger.workouts.reduce((s, w) => s + (Number(w.calories_burned) || 0), 0);
  // NET matches the alpo-chat edge function: intake - est. TDEE.
  const net = totalCalories - ledger.est_tdee;
  return { totalCalories, totalProtein, workoutCalories, net };
}

// ---------- recent ledgers / weight history ----------

/** Most recent daily ledgers for a client, newest first. */
export async function getRecentLedgers(clientId: string, limit = 14): Promise<DailyLedgerRow[]> {
  const { data, error } = await db
    .from("daily_ledgers")
    .select("*")
    .eq("client_id", clientId)
    .order("ledger_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`could not load recent ledgers: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[]).map(normalizeLedger);
}

/** Weigh-in history (newest first) — only days that recorded a weigh-in. */
export async function getWeightHistory(
  clientId: string,
  limit = 14
): Promise<{ ledger_date: string; weigh_in_lbs: number }[]> {
  const { data, error } = await db
    .from("daily_ledgers")
    .select("ledger_date, weigh_in_lbs")
    .eq("client_id", clientId)
    .not("weigh_in_lbs", "is", null)
    .order("ledger_date", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`could not load weight history: ${error.message}`);
  return ((data ?? []) as Record<string, unknown>[])
    .map((r) => ({ ledger_date: String(r.ledger_date), weigh_in_lbs: asNumber(r.weigh_in_lbs) }))
    .filter((r): r is { ledger_date: string; weigh_in_lbs: number } => r.weigh_in_lbs !== null);
}

// ---------- coach flags (persisted in chat_messages.parsed) ----------

export interface PersistedFlag {
  type: string;
  severity: string; // 'info' | 'warn' | 'block'
  message: string;
  swap?: string;
  ledger_date: string | null;
  created_at: string;
}

/**
 * Coach flags are not a separate table: the alpo-chat edge function persists
 * each assistant reply's structured payload — flags included — in
 * chat_messages.parsed. This aggregates them per client, newest first.
 * Returns only flags the coach actually raised; nothing is synthesized.
 */
export async function getFlagsForClient(clientId: string, messageLimit = 100): Promise<PersistedFlag[]> {
  const { data: threads, error: tErr } = await db
    .from("chat_threads")
    .select("id")
    .eq("client_id", clientId);
  if (tErr) throw new Error(`could not load chat threads: ${tErr.message}`);
  const threadIds = ((threads ?? []) as { id: string }[]).map((t) => t.id);
  if (threadIds.length === 0) return [];

  const { data, error } = await db
    .from("chat_messages")
    .select("created_at, ledger_date, parsed")
    .in("thread_id", threadIds)
    .eq("role", "assistant")
    .not("parsed", "is", null)
    .order("created_at", { ascending: false })
    .limit(messageLimit);
  if (error) throw new Error(`could not load coach flags: ${error.message}`);

  const flags: PersistedFlag[] = [];
  for (const row of (data ?? []) as Record<string, unknown>[]) {
    const parsed = row.parsed as Record<string, unknown> | null;
    const raw = parsed && Array.isArray(parsed.flags) ? (parsed.flags as Record<string, unknown>[]) : [];
    for (const f of raw) {
      if (!f || typeof f !== "object") continue;
      flags.push({
        type: String(f.type ?? "other"),
        severity: String(f.severity ?? "info"),
        message: String(f.message ?? ""),
        swap: f.swap ? String(f.swap) : undefined,
        ledger_date: row.ledger_date ? String(row.ledger_date) : null,
        created_at: String(row.created_at ?? ""),
      });
    }
  }
  return flags;
}

// ---------- MD vault ----------

export async function getMdVault(clientId: string): Promise<MdVaultRow | null> {
  const { data, error } = await db
    .from("md_vault")
    .select("*")
    .eq("client_id", clientId)
    .maybeSingle();
  if (error) throw new Error(`could not load MD vault: ${error.message}`);
  return data ? normalizeVault(data as Record<string, unknown>) : null;
}

export async function upsertMdVault(clientId: string, input: MdVaultInput): Promise<MdVaultRow> {
  const payload = {
    client_id: clientId,
    injuries: input.injuries,
    conditions: input.conditions,
    medications: input.medications,
    inflammatory_triggers: input.inflammatory_triggers,
    notes: input.notes,
  };
  const { data, error } = await db
    .from("md_vault")
    .upsert(payload, { onConflict: "client_id" })
    .select("*")
    .single();
  if (error) throw new Error(`could not save MD vault: ${error.message}`);
  return normalizeVault(data as Record<string, unknown>);
}
