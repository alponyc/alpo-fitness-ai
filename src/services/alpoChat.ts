// Client-side service for the ALPO daily check-in chat.
// Talks to the `alpo-chat` Supabase Edge Function. The Gemini API key lives
// server-side only — this module never sees it.

import { supabase } from "@/integrations/supabase/client";

export interface ParsedMeal {
  time?: string;
  entry: string;
  calories: number;
  protein_g: number;
}

export interface ParsedWorkout {
  exercise: string;
  sets?: number;
  reps?: string;
  weight?: number;
  unit?: "lb" | "kg";
  duration_min?: number;
  calories_burned?: number;
  notes?: string;
}

export interface CoachFlag {
  type: "injury_risk" | "inflammatory_food" | "water_spike" | "low_protein" | "milestone" | "other";
  severity: "info" | "warn" | "block";
  message: string;
  swap?: string;
}

export interface ChatLedgerSnapshot {
  ledger_date: string;
  weigh_in_lbs: number | null;
  total_calories: number;
  total_protein_g: number;
  est_tdee: number;
  net: number;
  status: "open" | "closed";
  meals: ParsedMeal[];
  workouts: ParsedWorkout[];
}

export interface ChatResponse {
  reply: string;
  flags: CoachFlag[];
  ledger: ChatLedgerSnapshot;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: string;
}

/** Is the Gemini backend configured? (server-side check — never exposes the key.) */
export async function getGeminiStatus(): Promise<{ gemini_configured: boolean; model: string }> {
  const { data, error } = await supabase.functions.invoke("alpo-chat", {
    body: { action: "status" },
  });
  if (error) throw new Error(`alpo-chat status check failed: ${error.message}`);
  return data as { gemini_configured: boolean; model: string };
}

/** Send a check-in message. Returns the coach reply + updated ledger snapshot. */
export async function sendCheckIn(
  threadId: string,
  clientId: string,
  message: string,
  protocol?: string | null
): Promise<ChatResponse> {
  const { data, error } = await supabase.functions.invoke("alpo-chat", {
    body: {
      action: "chat",
      thread_id: threadId,
      client_id: clientId,
      message,
      ...(protocol ? { protocol } : {}),
    },
  });
  if (error) {
    // Surface the not-configured state cleanly for the settings UI.
    if ((data as { error?: string } | null)?.error === "gemini_not_configured") {
      throw new GeminiNotConfiguredError();
    }
    throw new Error(`check-in failed: ${error.message}`);
  }
  if ((data as { error?: string })?.error === "gemini_not_configured") {
    throw new GeminiNotConfiguredError();
  }
  return data as ChatResponse;
}

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super(
      "Gemini is not configured yet. Add your GEMINI_API_KEY as an Edge Function secret (get one free at https://aistudio.google.com)."
    );
    this.name = "GeminiNotConfiguredError";
  }
}

/** Create (or fetch) the active chat thread for a client. */
export async function getOrCreateThread(clientId: string): Promise<{ id: string }> {
  const { data: existing } = await supabase
    .from("chat_threads")
    .select("id")
    .eq("client_id", clientId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return existing as { id: string };

  const { data, error } = await supabase
    .from("chat_threads")
    .insert({ client_id: clientId, title: "Daily check-in" })
    .select("id")
    .single();
  if (error) throw new Error(`could not create chat thread: ${error.message}`);
  return data as { id: string };
}

/** Load recent messages for a thread (newest last). */
export async function getThreadMessages(threadId: string, limit = 50): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, role, content, created_at")
    .eq("thread_id", threadId)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`could not load messages: ${error.message}`);
  return (data ?? []) as ChatMessage[];
}
