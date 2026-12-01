import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface FlagCardData {
  type: string;
  severity: string;
  message: string;
  swap?: string;
  ledger_date?: string | null;
}

const severityStyles: Record<string, string> = {
  block: "border-primary bg-primary/10",
  warn: "border-primary/50 bg-primary/5",
  info: "border-border bg-secondary",
};

/**
 * Shared coach-flag card (same treatment as the Check-In thread cards).
 * Renders as a button when onClick is provided.
 */
const FlagCard = ({ flag, onClick }: { flag: FlagCardData; onClick?: () => void }) => {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] font-black uppercase tracking-widest text-primary">
          {flag.type.replace(/_/g, " ")}
        </span>
        <span className="flex items-center gap-1.5">
          {flag.ledger_date && (
            <span className="text-[9px] text-muted-foreground font-mono-data">{flag.ledger_date}</span>
          )}
          <Badge className="bg-primary text-primary-foreground text-[9px] border-none font-black uppercase">
            {flag.severity}
          </Badge>
        </span>
      </div>
      <p className="text-xs text-foreground/90 leading-relaxed text-left">{flag.message}</p>
      {flag.swap && (
        <p className="text-[10px] text-muted-foreground font-mono-data uppercase text-left">SWAP: {flag.swap}</p>
      )}
    </>
  );

  const className = cn(
    "border px-3 py-2.5 space-y-1 w-full",
    severityStyles[flag.severity] ?? severityStyles.info
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(className, "cursor-pointer hover:border-primary transition-colors")}>
        {body}
      </button>
    );
  }
  return <div className={className}>{body}</div>;
};

export default FlagCard;
