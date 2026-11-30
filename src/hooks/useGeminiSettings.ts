// Gemini configuration status hook.
// The API key itself lives ONLY as a Supabase Edge Function secret (server-side).
// This hook probes the `alpo-chat` function's status action — it reports whether
// a key is configured without ever exposing it to the client.

import { useCallback, useEffect, useState } from "react";
import { getGeminiStatus, GeminiNotConfiguredError } from "@/services/alpoChat";

export type GeminiConfigState = "checking" | "configured" | "not_configured" | "error";

export function useGeminiSettings() {
  const [state, setState] = useState<GeminiConfigState>("checking");
  const [model, setModel] = useState<string>("");

  const refresh = useCallback(async () => {
    setState("checking");
    try {
      const s = await getGeminiStatus();
      setModel(s.model ?? "");
      setState(s.gemini_configured ? "configured" : "not_configured");
    } catch {
      setState("error");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    state,
    model,
    refresh,
    isConfigured: state === "configured",
    /** Where to get a key + where it goes. Shown in the Settings UI. */
    setupGuide: {
      getKeyUrl: "https://aistudio.google.com",
      steps: [
        "Go to Google AI Studio (aistudio.google.com) and sign in.",
        "Click 'Get API key' and create a key for the ALPO Fitness AI project.",
        "In the Supabase dashboard: Project Settings → Edge Functions → Secrets.",
        "Add secret GEMINI_API_KEY with your key value, then redeploy the alpo-chat function.",
        "Or via CLI: supabase secrets set GEMINI_API_KEY=<your-key> --project-ref <ref>",
      ],
      neverDo: "Never paste the key into the app, the repo, or any client-side file.",
    },
    NotConfiguredError: GeminiNotConfiguredError,
  };
}
