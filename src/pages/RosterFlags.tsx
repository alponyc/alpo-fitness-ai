import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardList, Flag, MessageSquare, Stethoscope, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import RAGBadge from "@/components/RAGBadge";
import FlagCard from "@/components/FlagCard";
import { Phase2Error, Phase2Loading, Phase2NoClient } from "@/components/Phase2States";
import { useActiveClient } from "@/hooks/useActiveClient";
import { flagDestination } from "@/lib/flagNav";
import {
  getFlagsForClient,
  getRecentLedgers,
  type ClientRow,
  type DailyLedgerRow,
  type PersistedFlag,
} from "@/services/trainerSaaS";

interface ClientRosterData {
  client: ClientRow;
  flags: PersistedFlag[];
  latestLedger: DailyLedgerRow | null;
}

const MAX_FLAGS_PER_CLIENT = 10;

const RosterFlags = () => {
  const navigate = useNavigate();
  const { state, error, trainer, clients, setActiveClientId, refresh } = useActiveClient();
  const [roster, setRoster] = useState<ClientRosterData[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!trainer || clients.length === 0) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError("");
      try {
        const rows = await Promise.all(
          clients.map(async (client) => {
            const [flags, ledgers] = await Promise.all([
              getFlagsForClient(client.id),
              getRecentLedgers(client.id, 1),
            ]);
            return { client, flags, latestLedger: ledgers[0] ?? null };
          })
        );
        if (!cancelled) setRoster(rows);
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : "Could not load the roster.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [trainer, clients]);

  const openClient = (clientId: string, path: string) => {
    setActiveClientId(clientId);
    navigate(path);
  };

  const totalFlags = roster.reduce((s, r) => s + r.flags.length, 0);

  return (
    <>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-black text-foreground tracking-tight">ROSTER FLAGS</h2>
          <RAGBadge />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
          EVERY CLIENT, EVERY FLAG — STRAIGHT FROM THE COACH AUDIT
        </p>
      </div>

      {state === "loading" && <Phase2Loading label="LOADING CLIENT RECORD..." />}
      {state === "error" && <Phase2Error message={error} onRetry={refresh} />}
      {state === "no_client" && <Phase2NoClient />}
      {state === "signed_out" && <Phase2Error message="You are signed out. Sign in to view the roster." />}

      {trainer && clients.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="bg-secondary border border-border px-2 py-2.5">
              <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">CLIENTS</p>
              <p className="text-sm font-black text-foreground font-mono-data mt-0.5">{clients.length}</p>
            </div>
            <div className="bg-secondary border border-border px-2 py-2.5">
              <p className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">FLAGS ON RECORD</p>
              <p className="text-sm font-black text-primary font-mono-data mt-0.5">{loading ? "…" : totalFlags}</p>
            </div>
          </div>

          {loading && <Phase2Loading label="LOADING ROSTER FLAGS..." />}
          {!loading && loadError && <Phase2Error message={loadError} onRetry={refresh} />}

          {!loading && !loadError && roster.map(({ client, flags, latestLedger }) => (
            <Card key={client.id} className="border-border bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold flex items-center justify-between gap-2 text-foreground">
                  <span className="flex items-center gap-2 uppercase">
                    <Users className="w-4 h-4 text-primary" />
                    {client.name}
                  </span>
                  <Badge className="bg-secondary text-muted-foreground border border-border text-[9px] font-black uppercase">
                    {client.invite_status}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between bg-secondary border border-border px-3 py-2">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">LAST LEDGER</span>
                  <span className="text-xs font-black text-foreground uppercase font-mono-data">
                    {latestLedger
                      ? `${latestLedger.ledger_date}${latestLedger.weigh_in_lbs !== null ? ` · ${latestLedger.weigh_in_lbs.toFixed(1)} LBS` : ""}`
                      : "NO CHECK-INS YET"}
                  </span>
                </div>

                {flags.length === 0 ? (
                  <p className="text-[10px] text-muted-foreground font-bold uppercase text-center py-2">
                    NO FLAGS ON RECORD — THE COACH HAS NOT FLAGGED THIS CLIENT
                  </p>
                ) : (
                  <div className="space-y-2">
                    {flags.slice(0, MAX_FLAGS_PER_CLIENT).map((flag, i) => (
                      <FlagCard
                        key={`${flag.created_at}-${i}`}
                        flag={flag}
                        onClick={() => openClient(client.id, flagDestination(flag.type))}
                      />
                    ))}
                    {flags.length > MAX_FLAGS_PER_CLIENT && (
                      <p className="text-[9px] text-muted-foreground font-mono-data uppercase text-center">
                        + {flags.length - MAX_FLAGS_PER_CLIENT} EARLIER FLAGS IN CHECK-IN HISTORY
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openClient(client.id, "/check-in")}
                    className="border-border text-[10px] font-black uppercase tracking-wider h-8"
                  >
                    <MessageSquare className="w-3.5 h-3.5 mr-1.5 text-primary" /> CHECK-IN
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openClient(client.id, "/ledger")}
                    className="border-border text-[10px] font-black uppercase tracking-wider h-8"
                  >
                    <ClipboardList className="w-3.5 h-3.5 mr-1.5 text-primary" /> LEDGER
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openClient(client.id, "/medical")}
                    className="border-border text-[10px] font-black uppercase tracking-wider h-8"
                  >
                    <Stethoscope className="w-3.5 h-3.5 mr-1.5 text-primary" /> VAULT
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}

          {!loading && !loadError && roster.length > 0 && totalFlags === 0 && (
            <div className="flex items-center justify-center gap-2 text-muted-foreground py-2">
              <Flag className="w-3.5 h-3.5" />
              <span className="text-[10px] uppercase tracking-wider font-bold">
                FLAGS APPEAR HERE AS THE COACH RAISES THEM IN CHECK-INS
              </span>
            </div>
          )}
        </>
      )}
    </>
  );
};

export default RosterFlags;
