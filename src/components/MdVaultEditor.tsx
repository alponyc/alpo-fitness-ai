import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Flame, Loader2, Pill, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { Phase2Error, Phase2Loading, Phase2NoClient } from "@/components/Phase2States";
import { useActiveClient } from "@/hooks/useActiveClient";
import {
  getMdVault,
  upsertMdVault,
  type VaultCondition,
  type VaultInjury,
} from "@/services/trainerSaaS";

const splitList = (v: string): string[] =>
  v.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);

const joinList = (v: string[]): string => v.join(", ");

interface InjuryDraft extends Omit<VaultInjury, "restrictions"> {
  restrictionsText: string;
}

const toDraft = (i: VaultInjury): InjuryDraft => ({
  area: i.area,
  type: i.type ?? "",
  date: i.date ?? "",
  severity: i.severity ?? "moderate",
  notes: i.notes ?? "",
  restrictionsText: joinList(i.restrictions ?? []),
});

const fromDraft = (d: InjuryDraft): VaultInjury => ({
  area: d.area.trim(),
  type: d.type.trim(),
  date: d.date || undefined,
  severity: d.severity || undefined,
  notes: d.notes?.trim() || undefined,
  restrictions: splitList(d.restrictionsText),
});

/**
 * Real MD Vault editor — reads/writes the Phase 1 `md_vault` table for the
 * active client. This is the RAG source the check-in coach audits against,
 * so what is saved here is exactly what the coach enforces.
 */
const MdVaultEditor = () => {
  const { state, error, activeClient, refresh } = useActiveClient();
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [savedAt, setSavedAt] = useState<string>("");

  const [injuries, setInjuries] = useState<InjuryDraft[]>([]);
  const [conditions, setConditions] = useState<VaultCondition[]>([]);
  const [conditionNotes, setConditionNotes] = useState<Record<string, string>>({});
  const [medicationsText, setMedicationsText] = useState("");
  const [triggersText, setTriggersText] = useState("");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    if (!activeClient) return;
    setLoading(true);
    setLoadError("");
    try {
      const vault = await getMdVault(activeClient.id);
      if (vault) {
        setInjuries(vault.injuries.map(toDraft));
        setConditions(vault.conditions);
        setConditionNotes(Object.fromEntries(vault.conditions.map((c) => [c.name, c.notes ?? ""])));
        setMedicationsText(joinList(vault.medications));
        setTriggersText(joinList(vault.inflammatory_triggers));
        setNotes(vault.notes ?? "");
      } else {
        setInjuries([]);
        setConditions([]);
        setConditionNotes({});
        setMedicationsText("");
        setTriggersText("");
        setNotes("");
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load the MD vault.");
    } finally {
      setLoading(false);
    }
  }, [activeClient]);

  useEffect(() => { load(); }, [load]);

  const handleSave = async () => {
    if (!activeClient || saving) return;
    const cleanInjuries = injuries.filter((i) => i.area.trim()).map(fromDraft);
    setSaving(true);
    setSaveError("");
    try {
      const saved = await upsertMdVault(activeClient.id, {
        injuries: cleanInjuries,
        conditions: conditions
          .filter((c) => c.name.trim())
          .map((c) => ({ name: c.name.trim(), notes: conditionNotes[c.name]?.trim() || c.notes || undefined })),
        medications: splitList(medicationsText),
        inflammatory_triggers: splitList(triggersText),
        notes: notes.trim() || null,
      });
      setInjuries(saved.injuries.map(toDraft));
      setSavedAt(new Date(saved.updated_at || Date.now()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      toast({ title: "MD VAULT SAVED", description: "The coach now audits check-ins against this vault." });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Could not save the MD vault.");
    } finally {
      setSaving(false);
    }
  };

  if (state === "loading") return <Phase2Loading label="LOADING CLIENT RECORD..." />;
  if (state === "error") return <Phase2Error message={error} onRetry={refresh} />;
  if (state === "no_client") return <Phase2NoClient />;
  if (state === "signed_out") return <Phase2Error message="You are signed out. Sign in to edit the MD vault." />;
  if (!activeClient) return null;

  return (
    <Card className="border-primary/30 bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-bold flex items-center gap-2 text-foreground">
          <ShieldCheck className="w-4 h-4 text-primary" />
          VAULT EDITOR — LIVE DATA
        </CardTitle>
        <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
          CLIENT: <span className="text-foreground font-mono-data">{activeClient.name}</span> · SAVES TO THE REAL MD VAULT THE COACH AUDITS
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {loading && <Phase2Loading label="LOADING VAULT..." />}
        {!loading && loadError && <Phase2Error message={loadError} onRetry={load} />}

        {!loading && !loadError && (
          <>
            {/* Injuries */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-primary" /> INJURIES & RESTRICTIONS
                </Label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setInjuries((p) => [...p, { area: "", type: "", date: "", severity: "moderate", notes: "", restrictionsText: "" }])}
                  className="border-border text-[10px] font-black uppercase tracking-wider h-7"
                >
                  <Plus className="w-3 h-3 mr-1" /> ADD
                </Button>
              </div>
              {injuries.length === 0 && (
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-bold border border-border bg-secondary px-3 py-2.5">
                  NO INJURIES ON FILE — ADD THE FIRST ONE BELOW
                </p>
              )}
              {injuries.map((inj, idx) => (
                <div key={idx} className="bg-secondary border border-border p-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">AREA *</Label>
                      <Input
                        value={inj.area}
                        onChange={(e) => setInjuries((p) => p.map((x, i) => i === idx ? { ...x, area: e.target.value } : x))}
                        placeholder="LEFT ELBOW"
                        className="bg-card border-border text-foreground text-xs h-9 font-mono-data uppercase"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">TYPE</Label>
                      <Input
                        value={inj.type}
                        onChange={(e) => setInjuries((p) => p.map((x, i) => i === idx ? { ...x, type: e.target.value } : x))}
                        placeholder="SURGERY / STRAIN / TEAR"
                        className="bg-card border-border text-foreground text-xs h-9 font-mono-data uppercase"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">SEVERITY</Label>
                      <Select
                        value={inj.severity ?? "moderate"}
                        onValueChange={(v) => setInjuries((p) => p.map((x, i) => i === idx ? { ...x, severity: v } : x))}
                      >
                        <SelectTrigger className="bg-card border-border text-foreground text-xs h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border z-[60]">
                          <SelectItem value="low">LOW</SelectItem>
                          <SelectItem value="moderate">MODERATE</SelectItem>
                          <SelectItem value="high">HIGH</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">DATE (OPTIONAL)</Label>
                      <Input
                        value={inj.date ?? ""}
                        onChange={(e) => setInjuries((p) => p.map((x, i) => i === idx ? { ...x, date: e.target.value } : x))}
                        placeholder="2023-05-01"
                        className="bg-card border-border text-foreground text-xs h-9 font-mono-data"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">RESTRICTIONS (COMMA SEPARATED)</Label>
                    <Input
                      value={inj.restrictionsText}
                      onChange={(e) => setInjuries((p) => p.map((x, i) => i === idx ? { ...x, restrictionsText: e.target.value } : x))}
                      placeholder="NO HEAVY OVERHEAD PRESSING, NO DIPS"
                      className="bg-card border-border text-foreground text-xs h-9 font-mono-data uppercase"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[9px] text-muted-foreground uppercase tracking-widest font-bold">NOTES</Label>
                    <Input
                      value={inj.notes ?? ""}
                      onChange={(e) => setInjuries((p) => p.map((x, i) => i === idx ? { ...x, notes: e.target.value } : x))}
                      placeholder="CONTEXT FOR THE COACH"
                      className="bg-card border-border text-foreground text-xs h-9"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setInjuries((p) => p.filter((_, i) => i !== idx))}
                    className="border-border text-destructive text-[10px] font-black uppercase tracking-wider h-7"
                  >
                    <Trash2 className="w-3 h-3 mr-1" /> REMOVE INJURY
                  </Button>
                </div>
              ))}
            </div>

            {/* Conditions */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">CONDITIONS</Label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setConditions((p) => [...p, { name: "" }])}
                  className="border-border text-[10px] font-black uppercase tracking-wider h-7"
                >
                  <Plus className="w-3 h-3 mr-1" /> ADD
                </Button>
              </div>
              {conditions.length === 0 && (
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-bold border border-border bg-secondary px-3 py-2.5">NO CONDITIONS ON FILE</p>
              )}
              {conditions.map((c, idx) => (
                <div key={idx} className="flex gap-2">
                  <Input
                    value={c.name}
                    onChange={(e) => setConditions((p) => p.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))}
                    placeholder="CONDITION NAME"
                    className="bg-secondary border-border text-foreground text-xs h-9 font-mono-data uppercase"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConditions((p) => p.filter((_, i) => i !== idx))}
                    className="border-border text-destructive h-9 px-2.5 shrink-0"
                    aria-label="Remove condition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>

            {/* Medications */}
            <div className="space-y-1.5">
              <Label className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold flex items-center gap-1.5">
                <Pill className="w-3.5 h-3.5" /> MEDICATIONS & SUPPLEMENTS (COMMA SEPARATED)
              </Label>
              <Textarea
                value={medicationsText}
                onChange={(e) => setMedicationsText(e.target.value)}
                placeholder="CREATINE, VITAMIN D, ..."
                rows={2}
                className="bg-secondary border-border text-foreground text-xs font-mono-data uppercase resize-none"
              />
            </div>

            {/* Inflammatory triggers */}
            <div className="space-y-1.5">
              <Label className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-primary" /> INFLAMMATORY TRIGGERS (COMMA SEPARATED)
              </Label>
              <Textarea
                value={triggersText}
                onChange={(e) => setTriggersText(e.target.value)}
                placeholder="DAIRY, EXCESS SUGAR, ALCOHOL, ..."
                rows={2}
                className="bg-secondary border-border text-foreground text-xs font-mono-data uppercase resize-none"
              />
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">VAULT NOTES</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ANYTHING ELSE THE COACH MUST KNOW..."
                rows={3}
                className="bg-secondary border-border text-foreground text-xs resize-none"
              />
            </div>

            {saveError && (
              <div className="border border-primary/40 bg-primary/5 px-3 py-2.5">
                <p className="text-[10px] font-black text-primary uppercase">SAVE FAILED — NOTHING WAS WRITTEN</p>
                <p className="text-[11px] text-muted-foreground font-mono-data mt-1">{saveError}</p>
              </div>
            )}

            <Button
              onClick={handleSave}
              disabled={saving}
              className="w-full bg-primary text-primary-foreground text-xs font-black uppercase tracking-wider h-10"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
              {saving ? "SAVING..." : "SAVE VAULT"}
            </Button>
            {savedAt && !saveError && (
              <p className="text-[10px] text-muted-foreground font-mono-data uppercase text-center">LAST SAVED {savedAt}</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default MdVaultEditor;
