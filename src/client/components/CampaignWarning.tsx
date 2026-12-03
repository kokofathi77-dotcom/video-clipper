import { TriangleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import type { CampaignStats } from "@/lib/money";

const TEXT = {
  over: "The budget is used up.",
  near: "Nearly at the budget cap.",
  deadline: "The deadline has passed.",
} as const;

export function CampaignWarning({ warning }: { warning: CampaignStats["warning"] }) {
  if (!warning) return null;
  return (
    <Alert variant="destructive" data-testid="campaign-warning">
      <TriangleAlert />
      <AlertDescription>{TEXT[warning]}</AlertDescription>
    </Alert>
  );
}
