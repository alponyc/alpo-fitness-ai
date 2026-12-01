// Resolves the signed-in user's Phase 1 trainer row + active client row.
//
// The demo ProfileContext (profiles table) still drives the legacy pages.
// Phase 2 pages (Check-In, Ledger, MD Vault editor) need the REAL client id
// from the `clients` table — this hook is that bridge. If the Phase 1
// migration has not been applied yet, the queries fail and the hook reports
// `error` honestly instead of inventing a client.

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  getMyClientContext,
  type ClientRow,
  type MyClientMode,
  type TrainerRow,
} from "@/services/trainerSaaS";

export type ActiveClientState = "loading" | "ready" | "no_client" | "signed_out" | "error";

// The active client selection persists across pages (localStorage) so roster
// navigation — Roster Flags card → that client's Ledger / Check-In / Vault —
// lands on the right client after the route change remounts this hook.
const ACTIVE_CLIENT_KEY = "alpo.activeClientId";

function storedClientId(): string {
  try {
    return localStorage.getItem(ACTIVE_CLIENT_KEY) ?? "";
  } catch {
    return "";
  }
}

function storeClientId(id: string) {
  try {
    if (id) localStorage.setItem(ACTIVE_CLIENT_KEY, id);
  } catch {
    // storage unavailable (private mode) — selection just won't persist
  }
}

export function useActiveClient() {
  const { user } = useAuth();
  const [state, setState] = useState<ActiveClientState>("loading");
  const [trainer, setTrainer] = useState<TrainerRow | null>(null);
  const [mode, setMode] = useState<MyClientMode>("trainer");
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [activeClientId, setActiveClientId] = useState<string>("");
  const [error, setError] = useState<string>("");

  const refresh = useCallback(async () => {
    if (!user) {
      setState("signed_out");
      setTrainer(null);
      setClients([]);
      setActiveClientId("");
      return;
    }
    setState("loading");
    setError("");
    try {
      // Trainer path first; if the user has no trainer row, an invited /
      // claimed client row resolves instead (and an unclaimed invite
      // matching their email is claimed on the spot).
      const ctx = await getMyClientContext(user.id, user.email ?? null);
      if (!ctx) {
        setTrainer(null);
        setClients([]);
        setActiveClientId("");
        setState("no_client");
        return;
      }
      const rows = ctx.clients;
      setTrainer(ctx.trainer);
      setMode(ctx.mode);
      setClients(rows);
      setActiveClientId((prev) => {
        if (prev && rows.some((c) => c.id === prev)) return prev;
        const stored = storedClientId();
        if (stored && rows.some((c) => c.id === stored)) return stored;
        return rows[0]?.id ?? "";
      });
      setState(rows.length > 0 ? "ready" : "no_client");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your client record.");
      setState("error");
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const selectClient = useCallback((id: string) => {
    storeClientId(id);
    setActiveClientId(id);
  }, []);

  const activeClient = clients.find((c) => c.id === activeClientId) ?? clients[0] ?? null;

  return {
    state,
    error,
    trainer,
    mode,
    /** True when the signed-in user is a pure client (no trainer row). */
    isClientOnly: mode === "client",
    clients,
    activeClient,
    activeClientId,
    setActiveClientId: selectClient,
    refresh,
    isReady: state === "ready" && !!activeClient,
  };
}
