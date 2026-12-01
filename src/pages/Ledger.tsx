import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Dumbbell, Scale, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import RAGBadge from "@/components/RAGBadge";
import { Phase2Error, Phase2Loading, Phase2NoClient } from "@/components/Phase2States";
import { useActiveClient } from "@/hooks/useActiveClient";
import {
  getLedgerForDate,
  getPreviousWeighIn,
  ledgerTotals,
  toLocalISODate,
  todayISODate,
  type DailyLedgerRow,
} from "@/services/trainerSaaS";
import { cn } from "@/lib/utils";

function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return toLocalISODate(new Date(y, m - 1, d + days));
}

function prettyDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

const Ledger = () => {
  const navigate = useNavigate();
  const { state, error, activeClient, refresh } = useActiveClient();
  const [date, setDate] = useState<string>(todayISODate());
  const [ledger, setLedger] = useState<DailyLedgerRow | null>(null);
  const [prevWeighIn, setPrevWeighIn] = useState<{ ledger_date: string; weigh_in_lbs: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    if (!activeClient) return;
    setLoading(true);
    setLoadError("");
    try {
      const [row, prev] = await Promise.all([
        getLedgerForDate(activeClient.id, date),
        getPreviousWeighIn(activeClient.id, date),
      ]);
      setLedger(row);
      setPrevWeighIn(prev);
    } catch (e) {
      setLedger(null);
      setLoadError(e instanceof Error ? e.message : "Could not load the daily ledger.");
    } finally {
      setLoading(false);
    }
  }, [activeClient, date]);

  useEffect(() => { load(); }, [load]);

  const totals = ledger ? ledgerTotals(ledger) : null;
  const delta =
    ledger?.weigh_in_lbs !== null && ledger?.weigh_in_lbs !== undefined && prevWeighIn
      ? ledger.weigh_in_lbs - prevWeighIn.weigh_in_lbs
      : null;
  const isToday = date === todayISODate();

  return (
    <>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-black text-foreground tracking-tight">DAILY LEDGER</h2>
          <RAGBadge />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
          OFFICIAL DAILY LEDGER — ONE ROW, ONE DAY, NO SPREADSHEET
        </p>
      </div>

      {state === "loading" && <Phase2Loading label="LOADING CLIENT RECORD..." />}
      {state === "error" && <Phase2Error message={error} onRetry={refresh} />}
      {state === "no_client" && <Phase2NoClient />}
      {state === "signed_out" && <Phase2Error message="You are signed out. Sign in to view the ledger." />}

      {activeClient && (
        <>
          {/* Date nav */}
          <div className="flex items-center justify-between bg-secondary border border-border px-3 py-2.5">
            <button
              onClick={() => setDate((d) => shiftDate(d, -1))}
              className="p-1 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Previous day"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="text-center">
              <p className="text-xs font-black text-foreground uppercase flex items-center gap-1.5 justify-center">
                <CalendarDays className="w-3.5 h-3.5 text-primary" />
                {prettyDate(date)}
              </p>
              <p className="text-[9px] text-muted-foreground font-mono-data uppercase mt-0.5">
                {activeClient.name} · {date}{isToday ? " · TODAY" : ""}
              </p>
            </div>
            <button
              onClick={() => setDate((d) => shiftDate(d, 1))}
              disabled={isToday}
              className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors"
              aria-label="Next day"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          {!isToday && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDate(todayISODate())}
              className="w-full border-border text-[10px] font-black uppercase tracking-wider h-8"
            >
              BACK TO TODAY
            </Button>
          )}

          {/* Vault audit link (Figma wiring standard) */}
          <button
            type="button"
            onClick={() => navigate("/medical")}
            className="w-full flex items-center justify-between bg-secondary border border-border px-3 py-2.5 hover:border-primary transition-colors"
          >
            <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-foreground">
              <ShieldCheck className="w-4 h-4 text-primary" />
              AUDITED AGAINST YOUR MEDICAL VAULT
            </span>
            <span className="text-[10px] font-black uppercase tracking-widest text-primary">VIEW VAULT →</span>
          </button>

          {loading && <Phase2Loading label="LOADING LEDGER..." />}
          {!loading && loadError && <Phase2Error message={loadError} onRetry={load} />}

          {!loading && !loadError && !ledger && (
            <Card className="border-border bg-card">
              <CardContent className="pt-6 pb-6 flex flex-col items-center text-center space-y-3">
                <div className="w-12 h-12 bg-secondary border border-border flex items-center justify-center">
                  <ClipboardList className="w-6 h-6 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-xs font-black text-foreground uppercase">NO LEDGER FOR THIS DAY</p>
                  <p className="text-[10px] text-muted-foreground mt-1 uppercase tracking-wider leading-relaxed">
                    Nothing has been checked in for {date} yet. The first check-in of the day creates the ledger.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {!loading && !loadError && ledger && totals && (
            <>
              {/* Weigh-in hero */}
              <div className="border border-primary/30 bg-card p-5 text-center space-y-1">
                <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground font-black flex items-center justify-center gap-1.5">
                  <Scale className="w-3.5 h-3.5" /> WEIGH-IN
                </p>
                <p className="text-5xl font-black text-primary leading-none font-mono-data">
                  {ledger.weigh_in_lbs !== null ? ledger.weigh_in_lbs.toFixed(1) : "—"}
                </p>
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">LBS</p>
                {delta !== null && (
                  <div className="flex items-center justify-center gap-1 mt-2">
                    {delta <= 0 ? <TrendingDown className="w-4 h-4 text-primary" /> : <TrendingUp className="w-4 h-4 text-primary" />}
                    <span className="text-sm font-black text-primary font-mono-data">
                      {delta > 0 ? "+" : ""}{delta.toFixed(1)} LBS
                    </span>
                    <span className="text-[9px] text-muted-foreground font-mono-data uppercase">
                      VS {prevWeighIn?.ledger_date}
                    </span>
                  </div>
                )}
                <div className="pt-2">
                  <Badge className={cn(
                    "text-[9px] border-none font-black uppercase",
                    ledger.status === "closed" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground border border-border"
                  )}>
                    {ledger.status === "closed" ? "● CLOSED" : "○ OPEN"}
                  </Badge>
                </div>
              </div>

              {/* Totals strip */}
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: "CAL IN", value: `${totals.totalCalories}` },
                  { label: "PROTEIN", value: `${totals.totalProtein}G` },
                  { label: "EST TDEE", value: `${ledger.est_tdee}` },
                  { label: "NET", value: `${totals.net > 0 ? "+" : ""}${totals.net}` },
                ].map((s) => (
                  <div key={s.label} className="bg-secondary border border-border px-2 py-2.5">
                    <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">{s.label}</p>
                    <p className={cn("text-sm font-black font-mono-data mt-0.5", s.label === "NET" ? "text-primary" : "text-foreground")}>{s.value}</p>
                  </div>
                ))}
              </div>

              {/* Meals table */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-bold text-foreground">MEALS</CardTitle>
                </CardHeader>
                <CardContent>
                  {ledger.meals.length === 0 ? (
                    <p className="text-xs text-muted-foreground font-bold uppercase text-center py-4">NO MEALS LOGGED</p>
                  ) : (
                    <div className="border border-border">
                      <div className="grid grid-cols-[52px_1fr_52px_52px] gap-2 px-3 py-2 bg-secondary border-b border-border">
                        {["TIME", "ENTRY", "CAL", "PROTEIN"].map((h, i) => (
                          <span key={h} className={cn("text-[9px] font-black uppercase tracking-widest text-muted-foreground", i >= 2 && "text-right")}>{h}</span>
                        ))}
                      </div>
                      {ledger.meals.map((meal, i) => (
                        <div key={i} className="grid grid-cols-[52px_1fr_52px_52px] gap-2 px-3 py-2.5 border-b border-border last:border-b-0 items-center">
                          <span className="text-[10px] text-muted-foreground font-mono-data">{meal.time ?? "—"}</span>
                          <span className="text-xs font-bold text-foreground uppercase truncate">{meal.entry}</span>
                          <span className="text-[11px] font-black text-foreground font-mono-data text-right">{meal.calories}</span>
                          <span className="text-[11px] font-black text-primary font-mono-data text-right">{meal.protein_g}G</span>
                        </div>
                      ))}
                      <div className="grid grid-cols-[52px_1fr_52px_52px] gap-2 px-3 py-2 bg-primary/10 border-t border-primary/30 items-center">
                        <span />
                        <span className="text-[10px] font-black text-primary uppercase tracking-widest">TOTAL</span>
                        <span className="text-[11px] font-black text-primary font-mono-data text-right">{totals.totalCalories}</span>
                        <span className="text-[11px] font-black text-primary font-mono-data text-right">{totals.totalProtein}G</span>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Workouts */}
              <Card className="border-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
                    <Dumbbell className="w-4 h-4 text-foreground" />
                    WORKOUTS
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {ledger.workouts.length === 0 ? (
                    <p className="text-xs text-muted-foreground font-bold uppercase text-center py-4">NO WORKOUTS LOGGED — REST DAY OR NOT CHECKED IN</p>
                  ) : (
                    ledger.workouts.map((w, i) => (
                      <div key={i} className="flex items-center justify-between bg-secondary border border-border px-3 py-2.5 gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-black text-foreground uppercase truncate">{w.exercise}</p>
                          <p className="text-[10px] text-muted-foreground font-mono-data mt-0.5">
                            {[
                              w.sets ? `${w.sets} SETS` : null,
                              w.reps ? `${w.reps} REPS` : null,
                              w.weight ? `${w.weight}${w.unit ?? "LB"}` : null,
                              w.duration_min ? `${w.duration_min} MIN` : null,
                            ].filter(Boolean).join(" · ") || "LOGGED"}
                          </p>
                          {w.notes && <p className="text-[10px] text-muted-foreground mt-0.5">{w.notes}</p>}
                        </div>
                        {w.calories_burned ? (
                          <span className="text-[10px] font-black text-primary font-mono-data shrink-0">-{w.calories_burned} CAL</span>
                        ) : null}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {ledger.coach_summary && (
                <Card className="border-border bg-card">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm font-bold text-foreground">COACH SUMMARY</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-xs text-foreground/90 leading-relaxed font-mono-data">{ledger.coach_summary}</p>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </>
      )}
    </>
  );
};

export default Ledger;
