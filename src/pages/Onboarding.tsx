import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Loader2, LogOut } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProfile, GoalType, ActivityLevel } from "@/contexts/ProfileContext";
import { useAuth } from "@/contexts/AuthContext";
import { profileSchema } from "@/lib/validation";
import { toast } from "@/hooks/use-toast";
import { ensureTrainerClientVault } from "@/services/trainerSaaS";
import alpoLogo from "@/assets/alpo-logo.png";
import splashBg from "@/assets/splash-bg.jpg";

type SaasSyncState = "idle" | "syncing" | "synced" | "failed";

const Onboarding = () => {
  const navigate = useNavigate();
  const { info, updateProfile } = useProfile();
  const { user, signOut } = useAuth();
  const [saasSync, setSaasSync] = useState<SaasSyncState>("idle");
  const [saasError, setSaasError] = useState("");

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };

  const [name, setName] = useState(info.name || "");
  const [weight, setWeight] = useState(info.weight || "");
  const [goal, setGoal] = useState<GoalType | "">(info.goal || "");
  const [age, setAge] = useState(info.age?.toString() || "");
  const [gender, setGender] = useState(info.gender || "");
  const [activity, setActivity] = useState<ActivityLevel | "">(info.activityLevel || "");
  const [submitting, setSubmitting] = useState(false);

  const isFormValid = name.trim() && goal && weight.trim();

  const handleSubmit = async () => {
    const result = profileSchema.safeParse({
      name, weight, goal,
      age: age ? parseInt(age) : undefined,
      gender: gender || undefined,
      activityLevel: activity || undefined,
    });
    if (!result.success) {
      toast({ title: "Validation Error", description: result.error.errors[0].message, variant: "destructive" });
      return;
    }
    setSubmitting(true);

    // 1) Demo profile write — unchanged legacy flow.
    await updateProfile({
      name: result.data.name,
      weight: result.data.weight,
      goal: result.data.goal as GoalType,
      age: result.data.age,
      gender: result.data.gender || undefined,
      activityLevel: (result.data.activityLevel || undefined) as ActivityLevel | undefined,
    });

    // 2) Phase 2 real sync: trainer row + first client row + empty MD vault.
    //    A failure here must NOT break the demo flow — it is surfaced in the
    //    UI and the user can continue to the dashboard either way.
    if (user) {
      setSaasSync("syncing");
      setSaasError("");
      try {
        await ensureTrainerClientVault({
          userId: user.id,
          email: user.email ?? null,
          name: result.data.name,
          goal: result.data.goal as GoalType,
          age: result.data.age ?? null,
          gender: (result.data.gender || null) as "Male" | "Female" | "Other" | null,
          activityLevel: (result.data.activityLevel || null) as ActivityLevel | null,
          startWeightLbs: Number(result.data.weight) || null,
        });
        setSaasSync("synced");
        setSubmitting(false);
        navigate("/dashboard");
        return;
      } catch (e) {
        setSaasSync("failed");
        setSaasError(
          e instanceof Error
            ? e.message
            : "Real account sync failed. Your demo profile was saved; the trainer/client records were not created."
        );
        setSubmitting(false);
        return; // stay on the page so the error is visible; Continue button below proceeds
      }
    }

    setSubmitting(false);
    navigate("/dashboard");
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden">
      <img src={splashBg} alt="" className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-background/70" />

      {/* Sign out button */}
      <button
        onClick={handleSignOut}
        className="absolute top-4 right-4 z-20 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors bg-secondary/60 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-border"
      >
        <LogOut className="w-3.5 h-3.5" />
        Sign Out
      </button>

      <div className="relative z-10 flex flex-col items-center gap-5 px-6 w-full max-w-[360px]">
        <div className="w-24 h-24 overflow-hidden">
          <img src={alpoLogo} alt="Alpo Fitness AI" className="w-full h-full object-cover" />
        </div>

        <div className="text-center">
          <h1 className="text-2xl font-black tracking-tight text-foreground">
            Complete Your <span className="text-primary">Profile</span>
          </h1>
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground font-bold mt-1">
            Tell us about yourself to get started
          </p>
        </div>

        <div className="w-full space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground font-semibold">Full Name *</Label>
            <Input
              placeholder="e.g. Jordan Smith"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-secondary/50 border-border text-foreground text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground font-semibold">Weight (lbs) *</Label>
              <Input
                type="number"
                placeholder="185"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="bg-secondary/50 border-border text-foreground text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground font-semibold">Goal *</Label>
              <Select value={goal} onValueChange={(v) => setGoal(v as GoalType)}>
                <SelectTrigger className="bg-secondary/50 border-border text-foreground text-sm">
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border z-[60]">
                  <SelectItem value="lose">Lose</SelectItem>
                  <SelectItem value="gain">Gain</SelectItem>
                  <SelectItem value="maintain">Maintain</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground font-semibold">Age</Label>
              <Input
                type="number"
                placeholder="30"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="bg-secondary/50 border-border text-foreground text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground font-semibold">Gender</Label>
              <Select value={gender} onValueChange={setGender}>
                <SelectTrigger className="bg-secondary/50 border-border text-foreground text-sm">
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border z-[60]">
                  <SelectItem value="Male">Male</SelectItem>
                  <SelectItem value="Female">Female</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground font-semibold">Activity Level</Label>
            <Select value={activity} onValueChange={(v) => setActivity(v as ActivityLevel)}>
              <SelectTrigger className="bg-secondary/50 border-border text-foreground text-sm">
                <SelectValue placeholder="Select activity…" />
              </SelectTrigger>
              <SelectContent className="bg-card border-border z-[60]">
                <SelectItem value="sedentary">Sedentary — Desk / Remote</SelectItem>
                <SelectItem value="light">Light — Office + Commute</SelectItem>
                <SelectItem value="moderate">Moderate — On-your-feet job</SelectItem>
                <SelectItem value="active">Active — Physical labor / Training</SelectItem>
                <SelectItem value="very_active">Very Active — Athlete / Manual</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <button
            onClick={handleSubmit}
            disabled={!isFormValid || submitting}
            className="w-full bg-primary text-primary-foreground font-bold text-sm py-2.5 rounded-lg hover:bg-primary/90 transition-colors mt-1 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? "Saving..." : "Get Started"}
          </button>

          {saasSync === "syncing" && (
            <div className="flex items-center gap-2 bg-secondary/60 backdrop-blur-sm border border-border px-3 py-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                Syncing your records — claiming your client spot if you were invited, and setting up your MD vault...
              </p>
            </div>
          )}
          {saasSync === "synced" && (
            <div className="flex items-center gap-2 bg-secondary/60 backdrop-blur-sm border border-primary/40 px-3 py-2.5">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
              <p className="text-[10px] text-foreground uppercase tracking-wider font-bold">
                Real records live — your account, client record, and MD vault are synced.
              </p>
            </div>
          )}
          {saasSync === "failed" && (
            <div className="bg-secondary/60 backdrop-blur-sm border border-primary/50 px-3 py-2.5 space-y-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] text-foreground uppercase tracking-wider font-black">
                    Real account sync failed
                  </p>
                  <p className="text-[10px] text-muted-foreground font-mono-data mt-1 leading-relaxed">{saasError}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Your demo profile was saved. Check-In, Ledger, and the MD Vault editor need the real records — re-run onboarding once the backend is reachable, or continue to the demo dashboard now.
                  </p>
                </div>
              </div>
              <button
                onClick={() => navigate("/dashboard")}
                className="w-full bg-secondary border border-border text-foreground font-bold text-xs py-2 hover:bg-secondary/80 transition-colors uppercase tracking-wider"
              >
                Continue to demo dashboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
