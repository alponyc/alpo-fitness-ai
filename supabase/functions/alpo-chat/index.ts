// ALPO daily check-in chat — Supabase Edge Function.
// Replicates the ALPONYCFITNESS Gemini conversation flow:
//   casual check-in -> Gemini parses entries (structured JSON) -> ledger updated ->
//   weigh-in deltas, TDEE/NET math, injury + inflammatory auditing, day close.
//
// AUTH: caller must be the trainer who owns the client, or the claimed
// client themself (both verified via RLS + the thread/client checks below).
// SECRETS: GEMINI_API_KEY is read from the function's environment (server-side only).
//   Set with:  supabase secrets set GEMINI_API_KEY=<key from https://aistudio.google.com>
//   NEVER put the key in client code or the repo.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildCoachSystemPrompt, GEMINI_RESPONSE_SCHEMA, type CoachContextInput } from "./coach.ts";

const GEMINI_MODEL = "gemini-3-flash-preview";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ChatRequest {
  action?: "chat" | "status";
  thread_id?: string;
  client_id?: string;
  message?: string;
  protocol?: string;
}

function todayInTz(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const apiKey = Deno.env.get("GEMINI_API_KEY") ?? "";

  let body: ChatRequest;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid JSON body" }, 400);
  }

  // Lightweight config probe (never reveals the key).
  if (body.action === "status") {
    return json({ gemini_configured: apiKey.length > 0, model: GEMINI_MODEL });
  }

  const { thread_id, client_id, message } = body;
  const selectedProtocol = typeof body.protocol === "string" && body.protocol.trim() ? body.protocol.trim() : null;
  if (!thread_id || !client_id || !message?.trim()) {
    return json({ error: "thread_id, client_id and message are required" }, 400);
  }
  if (!apiKey) {
    return json({
      error: "gemini_not_configured",
      hint: "Set GEMINI_API_KEY as an Edge Function secret (from https://aistudio.google.com). See PHASE1-REPORT.md.",
    }, 503);
  }

  // Supabase client acting AS the caller (RLS enforced).
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } }
  );

  // Verify ownership: thread -> client -> trainer == caller.
  const { data: thread, error: threadErr } = await supabase
    .from("chat_threads").select("id, client_id").eq("id", thread_id).single();
  if (threadErr || !thread || thread.client_id !== client_id) {
    return json({ error: "thread not found or access denied" }, 403);
  }
  const { data: client, error: clientErr } = await supabase
    .from("clients").select("*").eq("id", client_id).single();
  if (clientErr || !client) return json({ error: "client not found or access denied" }, 403);

  const { data: vault } = await supabase.from("md_vault").select("*").eq("client_id", client_id).maybeSingle();
  const ledgerDate = todayInTz(client.timezone ?? "America/New_York");

  // Ensure today's ledger exists.
  let { data: ledger } = await supabase.from("daily_ledgers")
    .select("*").eq("client_id", client_id).eq("ledger_date", ledgerDate).maybeSingle();
  if (!ledger) {
    const { data: created, error: createErr } = await supabase.from("daily_ledgers")
      .insert({ client_id, ledger_date: ledgerDate, est_tdee: 2800, status: "open", protocol: selectedProtocol })
      .select("*").single();
    if (createErr) return json({ error: "could not create daily ledger" }, 500);
    ledger = created;
  }

  // Protocol library (RAG context) — read for authenticated users; if the
  // table is unavailable the coach simply runs without it.
  // deno-lint-ignore no-explicit-any
  const { data: protocolRows } = await (supabase as any).from("workout_protocols")
    .select("name, category, description").order("id", { ascending: true });
  const protocols = (protocolRows ?? []).map((p: Record<string, unknown>) => ({
    name: String(p.name), category: String(p.category), description: String(p.description),
  }));
  const todaysProtocol = selectedProtocol ?? (ledger.protocol ? String(ledger.protocol) : null);

  // RAG context: last 7 ledgers + last 20 messages.
  const { data: recent } = await supabase.from("daily_ledgers")
    .select("ledger_date, weigh_in_lbs, meals, workouts, est_tdee, status")
    .eq("client_id", client_id).order("ledger_date", { ascending: false }).limit(7);
  const { data: history } = await supabase.from("chat_messages")
    .select("role, content").eq("thread_id", thread_id)
    .order("created_at", { ascending: false }).limit(20);

  const ctx: CoachContextInput = {
    client: {
      name: client.name, goal: client.goal, activity_level: client.activity_level,
      work_week_hours: client.work_week_hours ? Number(client.work_week_hours) : null,
      timezone: client.timezone ?? "America/New_York",
      target_weight_lbs: client.target_weight_lbs ? Number(client.target_weight_lbs) : null,
    },
    vault: {
      injuries: vault?.injuries ?? [], conditions: vault?.conditions ?? [],
      inflammatory_triggers: vault?.inflammatory_triggers ?? [], notes: vault?.notes ?? null,
    },
    today: {
      ledger_date: ledgerDate,
      weigh_in_lbs: ledger.weigh_in_lbs ? Number(ledger.weigh_in_lbs) : null,
      meals: ledger.meals ?? [], workouts: ledger.workouts ?? [],
      est_tdee: ledger.est_tdee ?? 2800, status: ledger.status ?? "open",
    },
    recentDays: (recent ?? []).map((d: Record<string, unknown>) => ({
      ledger_date: String(d.ledger_date),
      weigh_in_lbs: d.weigh_in_lbs ? Number(d.weigh_in_lbs) : null,
      total_calories: (d.meals as Array<{ calories?: number }> ?? []).reduce((s, m) => s + (m.calories ?? 0), 0),
      total_protein_g: (d.meals as Array<{ protein_g?: number }> ?? []).reduce((s, m) => s + (m.protein_g ?? 0), 0),
      est_tdee: Number(d.est_tdee ?? 2800),
      status: String(d.status ?? "open"),
    })),
    threadHistory: (history ?? []).reverse().map((m: { role: string; content: string }) => ({
      role: m.role === "assistant" ? "assistant" as const : "user" as const,
      content: m.content,
    })),
    protocols,
    selectedProtocol: todaysProtocol,
  };

  const systemPrompt = buildCoachSystemPrompt(ctx);
  const contents = [
    ...ctx.threadHistory.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
    { role: "user", parts: [{ text: message }] },
  ];

  // Gemini structured-output call.
  const gemRes = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: GEMINI_RESPONSE_SCHEMA,
        temperature: 0.7,
      },
    }),
  });
  if (!gemRes.ok) {
    const errText = await gemRes.text();
    console.error("Gemini API error:", gemRes.status, errText.slice(0, 500));
    return json({ error: "gemini_api_error", status: gemRes.status }, 502);
  }
  const gemJson = await gemRes.json();
  const rawText: string = gemJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { reply: "Hmm, say that again?" };
  }

  // Persist: user message, then assistant message with parsed payload.
  await supabase.from("chat_messages").insert({
    thread_id, role: "user", content: message, ledger_date: ledgerDate,
  });

  // Apply structured updates to today's ledger.
  // ORDER MATTERS: removals first — their indices refer to the numbered list
  // in the prompt, i.e. the ledger exactly as loaded above — then additions append.
  // A replacement is removal + addition in the same response, so corrections
  // never leave a duplicate behind.
  const meals = [
    ...applyRemovals(ledger.meals ?? [], parsed.meals_removed),
    ...((parsed.meals_added as unknown[]) ?? []),
  ];
  const workouts = [
    ...applyRemovals(ledger.workouts ?? [], parsed.workouts_removed),
    ...((parsed.workouts_added as unknown[]) ?? []),
  ];
  const updates: Record<string, unknown> = { meals, workouts };
  if (selectedProtocol) updates.protocol = selectedProtocol;
  if (typeof parsed.weigh_in_lbs === "number") updates.weigh_in_lbs = parsed.weigh_in_lbs;
  if (parsed.day_status === "closed") { updates.status = "closed"; }
  else if (parsed.day_status === "reopened") { updates.status = "open"; }
  if (typeof parsed.tdee_override === "number") updates.est_tdee = parsed.tdee_override;
  if (typeof parsed.coach_summary === "string" && parsed.coach_summary) updates.coach_summary = parsed.coach_summary;

  const { data: updatedLedger, error: updErr } = await supabase.from("daily_ledgers")
    .update(updates).eq("id", ledger.id).select("*").single();
  if (updErr) console.error("ledger update failed:", updErr.message);

  // Standing client-profile updates (target weight, goal, activity level,
  // work-week hours) — only values that pass the clients-table CHECK domains
  // are applied, via the same RLS client that already verified ownership.
  const clientUpdatesApplied: Record<string, unknown> = {};
  const cu = parsed.client_updates as Record<string, unknown> | undefined;
  if (cu && typeof cu === "object") {
    const patch: Record<string, unknown> = {};
    if (cu.goal === "lose" || cu.goal === "gain" || cu.goal === "maintain") patch.goal = cu.goal;
    if (cu.activity_level === "sedentary" || cu.activity_level === "light" || cu.activity_level === "moderate" || cu.activity_level === "active" || cu.activity_level === "very_active") patch.activity_level = cu.activity_level;
    if (typeof cu.target_weight_lbs === "number" && cu.target_weight_lbs > 0) patch.target_weight_lbs = cu.target_weight_lbs;
    if (typeof cu.work_week_hours === "number" && cu.work_week_hours >= 0) patch.work_week_hours = cu.work_week_hours;
    if (Object.keys(patch).length > 0) {
      const { error: cuErr } = await supabase.from("clients").update(patch).eq("id", client_id);
      if (cuErr) console.error("client update failed:", cuErr.message);
      else Object.assign(clientUpdatesApplied, patch);
    }
  }

  const reply = typeof parsed.reply === "string" ? parsed.reply : "Logged.";
  await supabase.from("chat_messages").insert({
    thread_id, role: "assistant", content: reply, parsed, ledger_date: ledgerDate,
  });
  await supabase.from("chat_threads").update({ updated_at: new Date().toISOString() }).eq("id", thread_id);

  const finalLedger = updatedLedger ?? ledger;
  const totalCal = (finalLedger.meals as Array<{ calories?: number }>).reduce((s, m) => s + (m.calories ?? 0), 0);
  const totalPrt = (finalLedger.meals as Array<{ protein_g?: number }>).reduce((s, m) => s + (m.protein_g ?? 0), 0);

  return json({
    reply,
    flags: parsed.flags ?? [],
    client_updates_applied: clientUpdatesApplied,
    ledger: {
      ledger_date: ledgerDate,
      weigh_in_lbs: finalLedger.weigh_in_lbs,
      total_calories: totalCal,
      total_protein_g: totalPrt,
      est_tdee: finalLedger.est_tdee,
      net: totalCal - (finalLedger.est_tdee ?? 2800),
      status: finalLedger.status,
      protocol: finalLedger.protocol ?? todaysProtocol,
      meals: finalLedger.meals,
      workouts: finalLedger.workouts,
    },
  });
});

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

// --- Correction/removal support -------------------------------------------
// The system prompt lists today's meals/workouts NUMBERED (#1, #2, ...), in
// the same order as the ledger arrays. A removal spec carries that 1-based
// index; when the entry text supplied with it doesn't match the entry at that
// index (or no valid index was supplied), fall back to a best text (+time)
// match so a correction never silently deletes the wrong row — and never
// deletes anything when nothing matches.
interface RemovalSpec {
  index?: unknown;
  entry?: unknown;
  time?: unknown;
}

function entryTextOf(e: unknown): string {
  if (e && typeof e === "object") {
    const o = e as Record<string, unknown>;
    return String(o.entry ?? o.exercise ?? "");
  }
  return "";
}

function entryTimeOf(e: unknown): string {
  if (e && typeof e === "object") return String((e as Record<string, unknown>).time ?? "");
  return "";
}

function textsMatch(a: string, b: string): boolean {
  return a.length > 0 && b.length > 0 && (a.includes(b) || b.includes(a));
}

function applyRemovals<T>(entries: T[], removals: unknown): T[] {
  if (!Array.isArray(removals) || removals.length === 0) return [...entries];
  const drop = new Set<number>();
  for (const raw of removals as RemovalSpec[]) {
    if (!raw || typeof raw !== "object") continue;
    const want = typeof raw.entry === "string" ? raw.entry.trim().toLowerCase() : "";
    const wantTime = typeof raw.time === "string" ? raw.time : "";
    const idx = typeof raw.index === "number" ? Math.floor(raw.index) : NaN;
    const idxValid = Number.isInteger(idx) && idx >= 1 && idx <= entries.length;
    if (idxValid && !drop.has(idx - 1)) {
      const atIdx = entryTextOf(entries[idx - 1]).toLowerCase();
      // Trust the index when no text was supplied, or when the text agrees
      // with what's actually at that index.
      if (!want || textsMatch(atIdx, want)) {
        drop.add(idx - 1);
        continue;
      }
    }
    // Fallback: first not-yet-dropped entry whose text matches (and whose
    // time doesn't contradict a supplied time).
    if (want) {
      for (let i = 0; i < entries.length; i++) {
        if (drop.has(i)) continue;
        if (!textsMatch(entryTextOf(entries[i]).toLowerCase(), want)) continue;
        const t = entryTimeOf(entries[i]);
        if (wantTime && t && t !== wantTime) continue;
        drop.add(i);
        break;
      }
    }
  }
  return entries.filter((_, i) => !drop.has(i));
}
