import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Brain, ClipboardList, Clock, Dumbbell, Flag, Scale, Tag, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import MacroRing from "@/components/MacroRing";
import RAGBadge from "@/components/RAGBadge";
import FlagCard from "@/components/FlagCard";
import { Phase2Error, Phase2Loading, Phase2NoClient } from "@/components/Phase2States";
import { useActiveClient } from "@/hooks/useActiveClient";
import { flagDestination } from "@/lib/flagNav";
import {
  getFlagsForClient,
  getLedgerForDate,
  getWeightHistory,
  ledgerTotals,
  todayISODate,
  type DailyLedgerRow,
  type PersistedFlag,
} from "@/services/trainerSaaS";
import { cn } from "@/lib/utils";

// Dashboard runs on the REAL Phase 1/2 data (daily_ledgers + coach flags
// persisted in chat_messages.parsed) — no demo datasets. Elements with no
// real source yet (PR tracker, fridge inventory, carb/fat macros) are gone
// rather than faked.
const Dashboard = () => {
  const navigate = useNavigate();
  const { state, error, activeClient, refresh } = useActiveClient();
  const [today, setToday] = useState<DailyLedgerRow | null>(null);
  const [weights, setWeights] = useState<{ ledger_date: string; weigh_in_lbs: number }[]>([]);
  const [flags, setFlags] = useState<PersistedFlag[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    if (!activeClient) return;
    setLoading(true);
    setLoadError("");
    try {
      const [ledger, weightHistory, clientFlags] = await Promise.all([
        getLedgerForDate(activeClient.id, todayISODate()),
        getWeightHistory(activeClient.id, 7),
        getFlagsForClient(activeClient.id),
      ]);
      setToday(ledger);
      setWeights(weightHistory);
      setFlags(clientFlags);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load your dashboard.");
    } finally {
      setLoading(false);
    }
  }, [activeClient]);

  useEffect(() => { load(); }, [load]);

  const totals = today ? ledgerTotals(today) : null;
  const currentWeight = weights[0] ?? null;
  const previousWeight = weights[1] ?? null;
  const weightDelta = currentWeight && previousWeight ? currentWeight.weigh_in_lbs - previousWeight.weigh_in_lbs : null;
  const proteinTarget = activeClient?.target_weight_lbs ?? activeClient?.start_weight_lbs ?? 200;

  return (
    <>
      {state === "loading" && <Phase2Loading label="LOADING CLIENT RECORD..." />}
      {state === "error" && <Phase2Error message={error} onRetry={refresh} />}
      {state === "no_client" && <Phase2NoClient />}
      {state === "signed_out" && <Phase2Error message="You are signed out. Sign in to view your dashboard." />}

      {activeClient && (
        <>
          {/* PLANS (Figma wiring standard: Dashboard → Pricing) */}
          <button
            type="button"
            onClick={() => navigate("/pricing")}
            className="w-full flex items-center justify-between bg-secondary border border-border px-3 py-2.5 hover:border-primary transition-colors"
          >
            <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-foreground">
              <Tag className="w-4 h-4 text-primary" />
              PLANS — FREE · ENTRY · PRO FLAT
            </span>
            <span className="text-[10px] font-black uppercase tracking-widest text-primary">VIEW →</span>
          </button>

          {loading && <Phase2Loading label="LOADING DASHBOARD..." />}
          {!loading && loadError && <Phase2Error message={loadError} onRetry={load} />}

          {!loading && !loadError && (
            <>
              {/* HERO WEIGHT — latest real weigh-in */}
              <div className="border border-primary/30 bg-card p-6 text-center space-y-1">
                <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground font-black">CURRENT HANDLE</p>
                <p className="text-5xl font-black text-primary leading-none font-mono-data">
                  {currentWeight ? currentWeight.weigh_in_lbs.toFixed(1) : "—"}
                </p>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">LBS</p>
                {weightDelta !== null && (
                  <div className="flex items-center justify-center gap-1 mt-2">
                    {weightDelta <= 0
                      ? <TrendingDown className="w-4 h-4 text-primary" />
                      : <TrendingUp className="w-4 h-4 text-primary" />}
                    <span className="text-sm font-black text-primary font-mono-data">
                      {weightDelta > 0 ? "+" : ""}{weightDelta.toFixed(1)} LBS
                    </span>
                  </div>
                )}
                <p className="text-[9px] text-muted-foreground mt-1 font-bold font-mono-data">
                  {currentWeight ? currentWeight.ledger_date : "NO WEIGH-IN LOGGED YET"}
                </p>
              </div>

              {/* FLAGS — latest real coach flags */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-bold flex items-center justify-between gap-2 text-foreground">
                    <span className="flex items-center gap-2">
                      <Flag className="w-4 h-4 text-primary" />
                      FLAGS
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate("/roster")}
                      className="text-[10px] font-black uppercase tracking-widest text-primary"
                    >
                      VIEW ALL →
                    </button>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {flags.length === 0 ? (
                    <p className="text-xs text-muted-foreground font-bold uppercase text-center py-4">
                      NO FLAGS ON RECORD
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {flags.slice(0, 3).map((flag, i) => (
                        <FlagCard
                          key={`${flag.created_at}-${i}`}
                          flag={flag}
                          onClick={() => navigate(flagDestination(flag.type))}
                        />
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* TODAY — real ledger */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                    <Clock className="w-4 h-4 text-foreground" />
                    TODAY — EXECUTION LOG
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!today || !totals ? (
                    <div className="text-center py-4 space-y-3">
                      <p className="text-xs text-muted-foreground font-bold uppercase">NO CHECK-IN YET TODAY</p>
                      <Button
                        onClick={() => navigate("/check-in")}
                        className="bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-wider h-9"
                      >
                        START CHECK-IN
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        {[
                          { label: "CAL IN", value: `${totals.totalCalories}` },
                          { label: "PROTEIN", value: `${totals.totalProtein}G` },
                          { label: "EST TDEE", value: `${today.est_tdee}` },
                          { label: "NET", value: `${totals.net > 0 ? "+" : ""}${totals.net}` },
                        ].map((s) => (
                          <div key={s.label} className="bg-secondary border border-border px-2 py-2.5">
                            <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">{s.label}</p>
                            <p className={cn("text-sm font-black font-mono-data mt-0.5", s.label === "NET" ? "text-primary" : "text-foreground")}>{s.value}</p>
                          </div>
                        ))}
                      </div>

                      {today.meals.length === 0 ? (
                        <p className="text-xs text-muted-foreground font-bold uppercase text-center py-2">NO MEALS LOGGED</p>
                      ) : (
                        <div className="relative pl-4 space-y-3">
                          <div className="absolute left-[7px] top-1 bottom-1 w-px bg-primary/30" />
                          {today.meals.map((meal, i) => (
                            <div key={i} className="relative flex items-start gap-3">
                              <div className="absolute left-[-13px] top-1.5 w-2.5 h-2.5 bg-primary border-2 border-background z-10" />
                              <div className="flex-1 flex items-center justify-between bg-secondary border border-border px-3 py-2">
                                <div>
                                  <p className="text-xs font-bold text-foreground uppercase">{meal.entry}</p>
                                  <p className="text-[10px] text-muted-foreground font-mono-data">{meal.time ?? "—"}</p>
                                </div>
                                <span className="text-[10px] font-black text-primary font-mono-data">{meal.protein_g}G P</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {today.workouts.length > 0 && (
                        <div className="space-y-2">
                          {today.workouts.map((w, i) => (
                            <div key={i} className="flex items-center justify-between bg-secondary border border-border px-3 py-2.5">
                              <span className="flex items-center gap-2 text-xs font-black text-foreground uppercase">
                                <Dumbbell className="w-3.5 h-3.5 text-primary" />
                                {w.exercise}
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono-data">
                                {[w.sets ? `${w.sets} SETS` : null, w.reps ? `${w.reps} REPS` : null, w.duration_min ? `${w.duration_min} MIN` : null].filter(Boolean).join(" · ")}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <Button
                        variant="outline"
                        onClick={() => navigate("/ledger")}
                        className="w-full border-border text-[10px] font-black uppercase tracking-wider h-8"
                      >
                        <ClipboardList className="w-3.5 h-3.5 mr-1.5 text-primary" />
                        OPEN TODAY'S LEDGER
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>

              {/* EXECUTIVE INSIGHT — the coach's own summary, when one exists */}
              {today?.coach_summary && (
                <div className="glass p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <Brain className="w-4 h-4 text-primary" />
                    <span className="text-[10px] uppercase tracking-widest text-primary font-black">EXECUTIVE INSIGHT</span>
                    <RAGBadge />
                  </div>
                  <p className="text-sm text-foreground/90 leading-relaxed">{today.coach_summary}</p>
                </div>
              )}

              {/* WEIGHT HISTORY — real weigh-ins */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                    <Scale className="w-4 h-4 text-foreground" />
                    WEIGHT HISTORY
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {weights.length === 0 ? (
                    <p className="text-xs text-muted-foreground font-bold uppercase text-center py-4">NO WEIGH-INS LOGGED</p>
                  ) : (
                    weights.map((w, i) => {
                      const older = weights[i + 1];
                      const d = older ? w.weigh_in_lbs - older.weigh_in_lbs : null;
                      return (
                        <div key={w.ledger_date} className="flex items-center justify-between bg-secondary border border-border px-3 py-2.5">
                          <span className="text-[10px] text-muted-foreground font-mono-data">{w.ledger_date}</span>
                          <span className="flex items-center gap-2">
                            <span className="text-sm font-black text-foreground font-mono-data">{w.weigh_in_lbs.toFixed(1)} LBS</span>
                            {d !== null && (
                              <span className="text-[10px] font-black text-primary font-mono-data">
                                {d > 0 ? "+" : ""}{d.toFixed(1)}
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>

              {/* DAILY PROTEIN — the one macro the ledger actually tracks */}
              {totals && (
                <div className="pt-2 pb-4">
                  <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground font-black text-center mb-4">
                    DAILY PROTEIN — TARGET ~{proteinTarget}G
                  </p>
                  <div className="flex justify-center">
                    <MacroRing label="Protein" value={totals.totalProtein} max={proteinTarget} unit="g" />
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </>
  );
};

export default Dashboard;
