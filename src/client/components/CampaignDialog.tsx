import { useState } from "react";
import { ChoiceSelect } from "@/client/components/ChoiceSelect";
import { errorText } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Textarea } from "@/client/components/ui/textarea";

export const SOURCES = [
  { value: "rewards", label: "Content rewards program" },
  { value: "direct", label: "Direct deal" },
  { value: "own", label: "Own channel" },
] as const;

export const MODELS = [
  { value: "cpm", label: "Per 1K views" },
  { value: "flat", label: "Flat fee per post" },
] as const;

export interface CampaignValues {
  name: string;
  source: "rewards" | "direct" | "own";
  payoutModel: "cpm" | "flat";
  rate: number;
  budget: number;
  deadline: string | null;
  brief: string | null;
  status: "active" | "ended";
}

export function CampaignDialog({
  title,
  initial,
  onClose,
  onSave,
}: {
  title: string;
  initial?: CampaignValues;
  onClose: () => void;
  onSave: (values: CampaignValues) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [source, setSource] = useState<CampaignValues["source"]>(initial?.source ?? "rewards");
  const [payoutModel, setPayoutModel] = useState<CampaignValues["payoutModel"]>(initial?.payoutModel ?? "cpm");
  const [rate, setRate] = useState(initial ? String(initial.rate) : "");
  const [budget, setBudget] = useState(initial ? String(initial.budget) : "");
  const [deadline, setDeadline] = useState(initial?.deadline ?? "");
  const [brief, setBrief] = useState(initial?.brief ?? "");
  const [status, setStatus] = useState<CampaignValues["status"]>(initial?.status ?? "active");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    const rateValue = Number(rate);
    const budgetValue = Number(budget);
    if (!name.trim()) return setError("Give the campaign a name.");
    if (!rate || !Number.isFinite(rateValue) || rateValue < 0) return setError("Enter the rate in dollars.");
    if (!budget || !Number.isFinite(budgetValue) || budgetValue < 0) return setError("Enter the budget in dollars.");
    setError(null);
    setPending(true);
    try {
      await onSave({
        name: name.trim(),
        source,
        payoutModel,
        rate: rateValue,
        budget: budgetValue,
        deadline: deadline || null,
        brief: brief.trim() || null,
        status,
      });
    } catch (cause) {
      setError(errorText(cause));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="campaign-name">Name</Label>
            <Input id="campaign-name" data-testid="campaign-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-source">Source</Label>
            <ChoiceSelect id="campaign-source" testId="campaign-source" value={source} options={SOURCES} onChange={setSource} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-model">Payout</Label>
            <ChoiceSelect id="campaign-model" testId="campaign-model" value={payoutModel} options={MODELS} onChange={setPayoutModel} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-rate">{payoutModel === "cpm" ? "Rate ($ per 1K views)" : "Fee ($ per post)"}</Label>
            <Input id="campaign-rate" data-testid="campaign-rate" type="number" min={0} step="0.01" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-budget">Total budget ($)</Label>
            <Input id="campaign-budget" data-testid="campaign-budget" type="number" min={0} step="0.01" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-deadline">Deadline</Label>
            <Input id="campaign-deadline" data-testid="campaign-deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="campaign-status">Status</Label>
            <ChoiceSelect
              id="campaign-status"
              testId="campaign-status"
              value={status}
              options={[
                { value: "active", label: "Active" },
                { value: "ended", label: "Ended" },
              ]}
              onChange={setStatus}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="campaign-brief">Brief</Label>
            <Textarea id="campaign-brief" data-testid="campaign-brief" rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} />
          </div>
          {error ? (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" data-testid="save-campaign" pending={pending}>
              Save campaign
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
