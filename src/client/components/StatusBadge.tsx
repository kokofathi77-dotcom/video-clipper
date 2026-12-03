import { Badge } from "@/client/components/ui/badge";

const LABELS = {
  uploaded: "Uploaded",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
} as const;

export function StatusBadge({
  status,
  sourceReady = true,
  testId,
}: {
  status: keyof typeof LABELS;
  sourceReady?: boolean;
  testId?: string;
}) {
  if (!sourceReady) return <Badge variant="outline" data-testid={testId}>Upload incomplete</Badge>;
  const variant =
    status === "failed" ? "destructive" : status === "ready" ? "soft" : status === "processing" ? "secondary" : "outline";
  return (
    <Badge variant={variant} data-testid={testId}>
      {LABELS[status]}
    </Badge>
  );
}

export function errorText(cause: unknown) {
  return cause instanceof Error ? cause.message : "That didn't work.";
}
