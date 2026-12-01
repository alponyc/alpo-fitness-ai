import { useNavigate } from "react-router-dom";
import { Check, Tag } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Plan {
  name: string;
  price: string;
  period: string;
  tagline: string;
  features: string[];
  highlight?: boolean;
}

// Locked launch pricing (Alex, 2026-10-05): flat Pro is the scale story —
// no per-client growth tax. Billing checkout ships with the Stripe hookup;
// until then the plan cards route to Settings → ACCOUNT TYPE.
const plans: Plan[] = [
  {
    name: "FREE",
    price: "$0",
    period: "FOREVER",
    tagline: "START SOLO. YOUR OWN LEDGER, RUNNING.",
    features: [
      "1 CLIENT — YOU",
      "DAILY CHECK-IN COACH (GEMINI)",
      "PARSED DAILY LEDGER",
      "MD VAULT AUDIT ON EVERY CHECK-IN",
    ],
  },
  {
    name: "ENTRY",
    price: "$19–29",
    period: "PER MONTH",
    tagline: "FIRST CLIENTS, REAL SYSTEM.",
    features: [
      "UP TO 5 CLIENTS",
      "EVERYTHING IN FREE",
      "PER-CLIENT LEDGERS + VAULTS",
      "ROSTER FLAGS QUEUE",
    ],
  },
  {
    name: "PRO",
    price: "$49–79",
    period: "PER MONTH — FLAT",
    tagline: "THE SCALE STORY. SAME PRICE AT 5 CLIENTS OR 50.",
    features: [
      "UNLIMITED CLIENTS — NO PER-CLIENT TAX",
      "EVERYTHING IN ENTRY",
      "ROSTER-WIDE FLAG DIGEST",
      "BUILT FOR THE 10–15 CLIENT SPREADSHEET BREAKPOINT",
    ],
    highlight: true,
  },
];

const Pricing = () => {
  const navigate = useNavigate();

  return (
    <>
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-black text-foreground tracking-tight">PLANS</h2>
          <Tag className="w-4 h-4 text-primary" />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider font-bold">
          FLAT PRICING. NO PER-CLIENT GROWTH TAX.
        </p>
      </div>

      <div className="border border-primary/30 bg-card p-4 space-y-1">
        <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground font-black">BUILT FOR SOLO TRAINERS</p>
        <p className="text-sm text-foreground/90 leading-relaxed">
          Spreadsheets break at 10–15 clients. ALPO doesn't — the Pro price is
          flat whether your roster is 5 or 50, so growth never raises your bill.
        </p>
      </div>

      {plans.map((plan) => (
        <Card key={plan.name} className={cn("bg-card", plan.highlight ? "border-primary" : "border-border")}>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold flex items-center justify-between gap-2 text-foreground">
              <span className="uppercase tracking-widest">{plan.name}</span>
              {plan.highlight && (
                <Badge className="bg-primary text-primary-foreground text-[9px] border-none font-black uppercase">
                  THE SCALE STORY
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-baseline gap-2">
              <span className={cn("text-4xl font-black leading-none font-mono-data", plan.highlight ? "text-primary" : "text-foreground")}>
                {plan.price}
              </span>
              <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">{plan.period}</span>
            </div>
            <p className="text-[10px] font-black text-primary uppercase tracking-widest">{plan.tagline}</p>
            <ul className="space-y-1.5">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-xs text-foreground/90">
                  <Check className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                  <span className="font-bold uppercase tracking-wide text-[11px]">{f}</span>
                </li>
              ))}
            </ul>
            <Button
              onClick={() => navigate("/settings")}
              className={cn(
                "w-full text-[10px] font-black uppercase tracking-wider h-9",
                plan.highlight
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-foreground border border-border hover:border-primary"
              )}
            >
              MANAGE ACCOUNT TYPE
            </Button>
          </CardContent>
        </Card>
      ))}

      <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-bold text-center pb-2">
        CHECKOUT ACTIVATES WITH THE STRIPE BILLING HOOKUP — PRICES SHOWN ARE THE LOCKED LAUNCH TIERS
      </p>
    </>
  );
};

export default Pricing;
