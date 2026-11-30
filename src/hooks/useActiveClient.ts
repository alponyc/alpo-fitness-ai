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
  getTrainerForUser,
  listClientsForTrainer,
  type ClientRow,
  type TrainerRow,
} from "@/services/trainerSaaS";

export type ActiveClientState = "loading" | "ready" | "no_client" | "signed_out" | "error";

export function useActiveClient() {
  const { user } = useAuth();
  const [state, setState] = useState<ActiveClientState>("loading");
  const [trainer, setTrainer] = useState<TrainerRow | null>(null);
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
      const t = await getTrainerForUser(user.id);
      if (!t) {
        setTrainer(null);
        setClients([]);
        setActiveClientId("");
        setState("no_client");
        return;
      }
      const rows = await listClientsForTrainer(t.id);
      setTrainer(t);
      setClients(rows);
      setActiveClientId((prev) => (prev && rows.some((c) => c.id === prev) ? prev : rows[0]?.id ?? ""));
      setState(rows.length > 0 ? "ready" : "no_client");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your client record.");
      setState("error");
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const activeClient = clients.find((c) => c.id === activeClientId) ?? clients[0] ?? null;

  return {
    state,
    error,
    trainer,
    clients,
    activeClient,
    activeClientId,
    setActiveClientId,
    refresh,
    isReady: state === "ready" && !!activeClient,
  };
}
