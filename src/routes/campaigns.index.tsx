import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Megaphone, Plus } from "lucide-react";
import { useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { CampaignDialog, MODELS, SOURCES } from "@/client/components/CampaignDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { formatCount, formatMoney } from "@/lib/money";
import { createCampaign, getCampaigns } from "@/serverFunctions/campaigns";

export const Route = createFileRoute("/campaigns/")({
  loader: () => getCampaigns(),
  head: () => ({ meta: [{ title: "Campaigns · Video Clipper" }] }),
  component: Campaigns,
});

const label = (list: readonly { value: string; label: string }[], value: string) =>
  list.find((x) => x.value === value)?.label ?? value;

function Campaigns() {
  const campaigns = Route.useLoaderData();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title="Campaigns"
        actions={
          <Button data-testid="new-campaign" onClick={() => setOpen(true)}>
            <Plus />
            New campaign
          </Button>
        }
      />
      {campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No campaigns yet"
          description="Add a campaign you clip for to track its views, earnings and budget."
        />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campaign</TableHead>
                <TableHead>Payout</TableHead>
                <TableHead className="text-right">Views</TableHead>
                <TableHead className="text-right">Earned</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {campaigns.map((c) => (
                <TableRow key={c.id} data-testid="campaign-row">
                  <TableCell>
                    <Link to="/campaigns/$id" params={{ id: c.id }} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {label(SOURCES, c.source)}
                      {c.status === "ended" ? <Badge variant="secondary">Ended</Badge> : null}
                      {c.stats.warning ? <Badge variant="destructive">{c.stats.warning === "deadline" ? "Past deadline" : c.stats.warning === "over" ? "Over budget" : "Near cap"}</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {c.payoutModel === "cpm" ? `${formatMoney(c.rate)} / 1K` : `${formatMoney(c.rate)} / post`}
                    <span className="sr-only"> ({label(MODELS, c.payoutModel)})</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatCount(c.stats.views)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(c.stats.earned)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(c.stats.remaining)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
      {open ? (
        <CampaignDialog
          title="New campaign"
          onClose={() => setOpen(false)}
          onSave={async (values) => {
            await createCampaign({ data: values });
            setOpen(false);
            await router.invalidate();
          }}
        />
      ) : null}
    </AppShell>
  );
}
