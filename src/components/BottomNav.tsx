import { useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, MessageSquare, Flag, ClipboardList, Stethoscope, Tag, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

// Figma wiring standard: every tab lands on a real product page.
// SCAN = Check-In, INTEL = Roster Flags, VITALS = Parsed Ledger,
// FUEL = Pricing. The demo pages (Scanner/Research/Vitality/Kitchen)
// stay in the codebase but are no longer linked from the nav.
const tabs = [
  { path: "/dashboard", label: "DASH", icon: LayoutDashboard },
  { path: "/check-in", label: "SCAN", icon: MessageSquare },
  { path: "/roster", label: "INTEL", icon: Flag },
  { path: "/ledger", label: "VITALS", icon: ClipboardList },
  { path: "/medical", label: "VAULT", icon: Stethoscope },
  { path: "/pricing", label: "FUEL", icon: Tag },
  { path: "/settings", label: "SYS", icon: Settings },
];

const BottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background border-t border-border">
      <div className="max-w-md mx-auto flex items-center justify-around h-16">
        {tabs.map((tab) => {
          const isActive = location.pathname === tab.path;
          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              className={cn(
                "flex flex-col items-center gap-0.5 px-1 py-2 transition-colors min-w-0",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <tab.icon className="w-4.5 h-4.5" strokeWidth={1.5} />
              <span className={cn("text-[7px] font-black tracking-widest uppercase", isActive && "text-primary")}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default BottomNav;
