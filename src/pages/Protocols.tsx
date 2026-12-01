import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, MessageSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import RAGBadge from "@/components/RAGBadge";
import { Phase2Error, Phase2Loading } from "@/components/Phase2States";
import { listWorkoutProtocols, type WorkoutProtocolRow } from "@/services/trainerSaaS";

/**
 * Workout Protocol Library — the named protocols, now living in the
 * workout_protocols table and fed to the coach as RAG context. Pick one in
 * Check-In and the coach runs the day around it, audited against your vault.
 */
const Protocols = () => {
  const navigate = useNavigate();
  const [protocols, setProtocols] = useState<WorkoutProtocolRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listWorkoutProtocols();
        if (!cancelled) setProtocols(rows);
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : "Could not load the protocol library.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-black text-foreground tracking-tight">PROTOCOLS</h2>
          <RAGBadge />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
          THE NAMED WORKOUT LIBRARY — THE COACH KNOWS THESE TOO
        </p>
      </div>

      <Button
        variant="outline"
        onClick={() => navigate("/check-in")}
        className="w-full justify-start border-border text-foreground text-xs font-semibold h-10"
      >
        <MessageSquare className="w-4 h-4 mr-2 text-primary" />
        Pick one in Check-In — the coach follows it for the day
      </Button>

      {loading && <Phase2Loading label="LOADING PROTOCOL LIBRARY..." />}
      {!loading && loadError && <Phase2Error message={loadError} />}

      {!loading && !loadError && protocols.map((p) => (
        <Card key={p.id} className="border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center justify-between gap-2 text-foreground">
              <span className="flex items-center gap-2 uppercase">
                <BookOpen className="w-4 h-4 text-primary" />
                {p.name}
              </span>
              <Badge className="bg-secondary text-muted-foreground border border-border text-[9px] font-black uppercase">
                {p.category}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-xs text-foreground/90 leading-relaxed">{p.description}</p>
            {p.goal_tags.length > 0 && (
              <p className="text-[9px] text-muted-foreground font-mono-data uppercase">
                FITS GOALS: {p.goal_tags.join(" · ")}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </>
  );
};

export default Protocols;
