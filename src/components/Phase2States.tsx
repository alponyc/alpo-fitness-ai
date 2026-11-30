import { AlertTriangle, Loader2, UserPlus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

/** Shared states for Phase 2 pages that read the real Supabase tables. */

export const Phase2Loading = ({ label = "LOADING REAL DATA..." }: { label?: string }) => (
  <div className="flex items-center gap-2 py-10 justify-center text-muted-foreground">
    <Loader2 className="w-4 h-4 animate-spin text-primary" />
    <span className="text-[10px] uppercase tracking-wider font-bold">{label}</span>
  </div>
);

export const Phase2Error = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <Card className="border-primary/40 bg-card">
    <CardContent className="pt-4 space-y-3">
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-primary" />
        <p className="text-xs font-black text-foreground uppercase">REAL DATA UNAVAILABLE</p>
      </div>
      <p className="text-xs text-muted-foreground font-mono-data leading-relaxed">{message}</p>
      <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
        If the Phase 1 migration has not been applied to this project yet, these tables do not exist — no demo data has been substituted.
      </p>
      {onRetry && (
        <Button onClick={onRetry} size="sm" className="bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-wider h-8">
          RETRY
        </Button>
      )}
    </CardContent>
  </Card>
);

export const Phase2NoClient = () => {
  const navigate = useNavigate();
  return (
    <Card className="border-border bg-card">
      <CardContent className="pt-6 pb-6 flex flex-col items-center text-center space-y-3">
        <div className="w-12 h-12 bg-secondary border border-border flex items-center justify-center">
          <UserPlus className="w-6 h-6 text-muted-foreground" />
        </div>
        <div>
          <p className="text-xs font-black text-foreground uppercase">NO CLIENT RECORD YET</p>
          <p className="text-[10px] text-muted-foreground mt-1 uppercase tracking-wider leading-relaxed">
            Complete onboarding to create your trainer record, first client record, and MD vault.
          </p>
        </div>
        <Button onClick={() => navigate("/onboarding")} size="sm" className="bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-wider h-8">
          GO TO ONBOARDING
        </Button>
      </CardContent>
    </Card>
  );
};
