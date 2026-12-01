import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, BookOpen, ExternalLink, KeyRound, Loader2, MessageSquare, Send, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { listWorkoutProtocols, type WorkoutProtocolRow } from "@/services/trainerSaaS";
import RAGBadge from "@/components/RAGBadge";
import EthicalGuardrail from "@/components/EthicalGuardrail";
import { Phase2Error, Phase2Loading, Phase2NoClient } from "@/components/Phase2States";
import { useActiveClient } from "@/hooks/useActiveClient";
import { useGeminiSettings } from "@/hooks/useGeminiSettings";
import {
  GeminiNotConfiguredError,
  getOrCreateThread,
  getThreadMessages,
  sendCheckIn,
  type ChatMessage,
  type ChatLedgerSnapshot,
  type CoachFlag,
} from "@/services/alpoChat";
import { cn } from "@/lib/utils";

interface UiMessage extends ChatMessage {
  flags?: CoachFlag[];
  pending?: boolean;
}

const flagStyles: Record<CoachFlag["severity"], string> = {
  block: "border-primary bg-primary/10",
  warn: "border-primary/50 bg-primary/5",
  info: "border-border bg-secondary",
};

const FlagCard = ({ flag }: { flag: CoachFlag }) => (
  <div className={cn("border px-3 py-2.5 space-y-1", flagStyles[flag.severity])}>
    <div className="flex items-center justify-between gap-2">
      <span className="text-[9px] font-black uppercase tracking-widest text-primary">
        {flag.type.replace(/_/g, " ")}
      </span>
      <Badge className="bg-primary text-primary-foreground text-[9px] border-none font-black uppercase">
        {flag.severity}
      </Badge>
    </div>
    <p className="text-xs text-foreground/90 leading-relaxed">{flag.message}</p>
    {flag.swap && (
      <p className="text-[10px] text-muted-foreground font-mono-data uppercase">SWAP: {flag.swap}</p>
    )}
  </div>
);

const GeminiSetupCard = () => {
  const gemini = useGeminiSettings();
  return (
    <Card className="border-primary/40 bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
          <KeyRound className="w-4 h-4 text-primary" />
          GEMINI SETUP REQUIRED
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground leading-relaxed">
          The check-in coach runs on Gemini, and no API key is configured on the server yet.
          The key lives only as a Supabase Edge Function secret — it is never entered in this app.
          No coach reply has been faked.
        </p>
        <ol className="space-y-1.5 list-none">
          {gemini.setupGuide.steps.map((step, i) => (
            <li key={i} className="flex gap-2 text-[11px] text-foreground/90 leading-relaxed">
              <span className="text-primary font-black font-mono-data">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="text-[10px] text-primary font-black uppercase tracking-wider">{gemini.setupGuide.neverDo}</p>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => window.open(gemini.setupGuide.getKeyUrl, "_blank")}
            className="bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-wider h-8"
          >
            <ExternalLink className="w-3 h-3 mr-1.5" />
            GET A FREE KEY
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={gemini.refresh}
            className="border-border text-[10px] font-black uppercase tracking-wider h-8"
          >
            RE-CHECK STATUS
          </Button>
        </div>
        {gemini.model && (
          <p className="text-[10px] text-muted-foreground font-mono-data uppercase">MODEL: {gemini.model}</p>
        )}
      </CardContent>
    </Card>
  );
};

const CheckIn = () => {
  const navigate = useNavigate();
  const { state, error, activeClient, refresh } = useActiveClient();
  const gemini = useGeminiSettings();
  const [threadId, setThreadId] = useState<string>("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [latestFlags, setLatestFlags] = useState<CoachFlag[]>([]);
  const [ledger, setLedger] = useState<ChatLedgerSnapshot | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [protocols, setProtocols] = useState<WorkoutProtocolRow[]>([]);
  const [protocol, setProtocol] = useState<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Protocol library for the picker (the coach gets the same list as RAG
  // context server-side). A load failure just leaves free-log mode.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listWorkoutProtocols();
        if (!cancelled) setProtocols(rows);
      } catch {
        if (!cancelled) setProtocols([]);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Load (or create) the thread + history for the active client.
  useEffect(() => {
    if (!activeClient) return;
    let cancelled = false;
    (async () => {
      setHistoryLoading(true);
      setHistoryError("");
      try {
        const thread = await getOrCreateThread(activeClient.id);
        if (cancelled) return;
        setThreadId(thread.id);
        const history = await getThreadMessages(thread.id);
        if (!cancelled) setMessages(history);
      } catch (e) {
        if (!cancelled) setHistoryError(e instanceof Error ? e.message : "Could not load check-in history.");
      } finally {
        if (!cancelled) setHistoryLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeClient]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const showSetup = notConfigured || gemini.state === "not_configured";

  const handleSend = async () => {
    const text = input.trim();
    if (!text || !threadId || !activeClient || sending) return;
    setInput("");
    setSendError("");
    setSending(true);
    const optimistic: UiMessage = {
      id: `local-${Date.now()}`,
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const res = await sendCheckIn(threadId, activeClient.id, text, protocol || null);
      setLatestFlags(res.flags ?? []);
      setLedger(res.ledger ?? null);
      setMessages((prev) => [
        ...prev.map((m) => (m.id === optimistic.id ? { ...m, pending: false } : m)),
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          created_at: new Date().toISOString(),
          flags: res.flags ?? [],
        },
      ]);
      // Figma wiring standard: a confirmed check-in lands on the Ledger,
      // where the parsed entries it just wrote are visible.
      navigate("/ledger");
    } catch (e) {
      if (e instanceof GeminiNotConfiguredError) {
        setNotConfigured(true);
      } else {
        setSendError(e instanceof Error ? e.message : "Check-in failed. Your message was not confirmed by the server.");
      }
      setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? { ...m, pending: false } : m)));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-black text-foreground tracking-tight">CHECK-IN</h2>
          <RAGBadge />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
          DAILY CHECK-IN — TALK, THE LEDGER WRITES ITSELF
        </p>
      </div>

      <EthicalGuardrail message="CHECK-INS ARE PARSED BY AI AND AUDITED AGAINST YOUR MD VAULT. VERIFY ENTRIES IN THE DAILY LEDGER." />

      {state === "loading" && <Phase2Loading label="LOADING CLIENT RECORD..." />}
      {state === "error" && <Phase2Error message={error} onRetry={refresh} />}
      {state === "no_client" && <Phase2NoClient />}
      {state === "signed_out" && <Phase2Error message="You are signed out. Sign in to use check-in." />}

      {activeClient && (
        <>
          <div className="flex items-center justify-between bg-secondary border border-border px-3 py-2">
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">CLIENT</span>
            <span className="text-xs font-black text-foreground uppercase font-mono-data">{activeClient.name}</span>
          </div>

          {showSetup ? (
            <GeminiSetupCard />
          ) : (
            <Card className="border-border bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                  <MessageSquare className="w-4 h-4 text-primary" />
                  COACH THREAD
                  {gemini.state === "checking" && (
                    <span className="text-[9px] text-muted-foreground font-mono-data uppercase">CHECKING GEMINI…</span>
                  )}
                  {gemini.isConfigured && (
                    <span className="flex items-center gap-1 text-[9px] text-primary font-black uppercase">
                      <ShieldCheck className="w-3 h-3" /> GEMINI LIVE
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div ref={scrollRef} className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
                  {historyLoading && <Phase2Loading label="LOADING THREAD..." />}
                  {historyError && (
                    <div className="border border-primary/40 bg-primary/5 px-3 py-2.5">
                      <p className="text-[10px] font-black text-primary uppercase flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" /> HISTORY UNAVAILABLE
                      </p>
                      <p className="text-[11px] text-muted-foreground font-mono-data mt-1">{historyError}</p>
                    </div>
                  )}
                  {!historyLoading && messages.length === 0 && !historyError && (
                    <div className="text-center py-6 space-y-1">
                      <p className="text-xs font-black text-foreground uppercase">NO CHECK-INS YET</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                        TRY: “190.4 THIS MORNING. HAD PEPPERSTEAK. HIT SHOULDERS FOR 35.”
                      </p>
                    </div>
                  )}
                  {messages.filter((m) => m.role !== "system").map((m) => (
                    <div key={m.id} className="space-y-2">
                      <div
                        className={cn(
                          "border px-3 py-2.5",
                          m.role === "user"
                            ? "bg-primary/10 border-primary/30 ml-6"
                            : "bg-secondary border-border mr-6"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn("text-[9px] font-black uppercase tracking-widest", m.role === "user" ? "text-primary" : "text-muted-foreground")}>
                            {m.role === "user" ? "YOU" : "COACH"}
                          </span>
                          <span className="text-[9px] text-muted-foreground font-mono-data">
                            {new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                            {m.pending ? " · SENDING…" : ""}
                          </span>
                        </div>
                        <p className="text-xs text-foreground/95 leading-relaxed mt-1 whitespace-pre-wrap">{m.content}</p>
                      </div>
                      {m.flags && m.flags.length > 0 && (
                        <div className="space-y-2 mr-6">
                          {m.flags.map((f, i) => <FlagCard key={i} flag={f} />)}
                        </div>
                      )}
                    </div>
                  ))}
                  {sending && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin text-primary" />
                      <span className="text-[10px] uppercase tracking-wider font-bold">COACH IS PARSING YOUR CHECK-IN...</span>
                    </div>
                  )}
                </div>

                {latestFlags.length > 0 && messages.length === 0 && (
                  <div className="space-y-2">
                    {latestFlags.map((f, i) => <FlagCard key={i} flag={f} />)}
                  </div>
                )}

                {sendError && (
                  <div className="border border-primary/40 bg-primary/5 px-3 py-2.5">
                    <p className="text-[10px] font-black text-primary uppercase flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" /> CHECK-IN FAILED
                    </p>
                    <p className="text-[11px] text-muted-foreground font-mono-data mt-1">{sendError}</p>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">
                      TODAY'S PROTOCOL
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate("/protocols")}
                      className="flex items-center gap-1 text-[9px] text-primary font-black uppercase tracking-wider"
                    >
                      <BookOpen className="w-3 h-3" /> LIBRARY
                    </button>
                  </div>
                  <Select value={protocol || "__free__"} onValueChange={(v) => setProtocol(v === "__free__" ? "" : v)}>
                    <SelectTrigger className="bg-secondary border-border text-foreground text-xs font-mono-data uppercase">
                      <SelectValue placeholder="No protocol — free log" />
                    </SelectTrigger>
                    <SelectContent className="bg-card border-border z-[60]">
                      <SelectItem value="__free__">No protocol — free log</SelectItem>
                      {protocols.map((p) => (
                        <SelectItem key={p.id} value={p.name}>
                          {p.name} — {p.category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-2 items-end">
                  <Textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder="WEIGH-IN, FOOD, WORKOUT, HOW YOU FEEL..."
                    rows={2}
                    className="bg-secondary border-border text-foreground text-xs font-mono-data uppercase placeholder:text-muted-foreground resize-none"
                  />
                  <Button
                    onClick={handleSend}
                    disabled={sending || !input.trim() || !threadId}
                    className="bg-primary text-primary-foreground h-10 px-3 shrink-0"
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold">
                  ENTER TO SEND · SHIFT+ENTER FOR A NEW LINE
                </p>
              </CardContent>
            </Card>
          )}

          {ledger && (
            <Card className="border-border bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold text-foreground">TODAY — LEDGER SNAPSHOT</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    { label: "WEIGH-IN", value: ledger.weigh_in_lbs ? `${ledger.weigh_in_lbs}` : "—" },
                    { label: "CAL", value: `${ledger.total_calories}` },
                    { label: "PROTEIN", value: `${ledger.total_protein_g}G` },
                    { label: "NET", value: `${ledger.net > 0 ? "+" : ""}${ledger.net}` },
                  ].map((s) => (
                    <div key={s.label} className="bg-secondary border border-border px-2 py-2.5">
                      <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">{s.label}</p>
                      <p className="text-sm font-black text-foreground font-mono-data mt-0.5">{s.value}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground font-mono-data uppercase mt-2">
                  {ledger.ledger_date} · STATUS: {ledger.status} · EST TDEE {ledger.est_tdee}
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </>
  );
};

export default CheckIn;
