import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { CampaignDialog, MODELS, SOURCES } from "@/client/components/CampaignDialog";
import { CampaignWarning } from "@/client/components/CampaignWarning";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { NotFoundState } from "@/client/components/NotFoundState";
import { PageHeader } from "@/client/components/PageHeader";
import { PayoutStateSelect } from "@/client/components/PayoutState";
import { errorText } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { PLATFORM_LABELS } from "@/lib/labels";
import { formatCount, formatMoney, todayIso } from "@/lib/money";
import {
  createPayout,
  deleteCampaign,
  deletePayout,
  getCampaignPage,
  setPayoutState,
  updateCampaign,
} from "@/serverFunctions/campaigns";

export const Route = createFileRoute("/campaigns/$id")({
  loader: ({ params }) => getCampaignPage({ data: { id: params.id } }),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.campaign.name ?? "Campaign"} · Video Clipper` }] }),
  component: CampaignPage,
});

function CampaignPage() {
  const data = Route.useLoaderData();
  if (!data) return <NotFoundState what="Campaign" />;
  return <Campaign data={data} />;
}

function Campaign({ data }: { data: NonNullable<Awaited<ReturnType<typeof getCampaignPage>>> }) {
  const { campaign, stats, posts, payouts } = data;
  const router = useRouter();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [paying, setPaying] = useState(false);

  async function act(work: () => Promise<unknown>) {
    try {
      await work();
      await router.invalidate();
    } catch (cause) {
      toast.error(errorText(cause));
    }
  }

  const sourceLabel = SOURCES.find((s) => s.value === campaign.source)?.label;
  const modelLabel = MODELS.find((m) => m.value === campaign.payoutModel)?.label;

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        backLink={
          <Link to="/campaigns" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden />
            Campaigns
          </Link>
        }
        title={campaign.name}
        description={[
          sourceLabel,
          `${modelLabel}: ${formatMoney(campaign.rate)}`,
          campaign.deadline ? `Deadline ${campaign.deadline}` : null,
          campaign.status === "ended" ? "Ended" : "Active",
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil />
              Edit
            </Button>
            <Button variant="destructive" onClick={() => setDeleting(true)}>
              <Trash2 />
              Delete
            </Button>
          </>
        }
      />
      <CampaignWarning warning={stats.warning} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Views" value={formatCount(stats.views)} testId="campaign-views" />
        <Stat label="Earned" value={formatMoney(stats.earned)} testId="campaign-earned" />
        <Stat label="$ per 1K views" value={stats.effectiveCpm === null ? "–" : formatMoney(stats.effectiveCpm)} testId="campaign-cpm" />
        <Stat label="Budget" value={formatMoney(campaign.budget)} />
        <Stat label="Budget used" value={formatMoney(stats.used)} />
        <Stat label="Remaining" value={formatMoney(stats.remaining)} testId="campaign-remaining" />
      </div>

      {campaign.brief ? (
        <Card>
          <CardHeader>
            <CardTitle>Brief</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{campaign.brief}</p>
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight">Posts</h2>
          <Button variant="outline" size="sm" render={<Link to="/posts" />}>
            Log a post
          </Button>
        </div>
        {posts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No posts logged for this campaign yet.</p>
        ) : (
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Posted</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead>Clip</TableHead>
                  <TableHead className="text-right">Views</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {posts.map((p) => (
                  <TableRow key={p.id} data-testid="campaign-post">
                    <TableCell className="tabular-nums">{p.postedOn}</TableCell>
                    <TableCell>
                      <a href={p.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                        {PLATFORM_LABELS[p.platform]}
                      </a>
                    </TableCell>
                    <TableCell className="max-w-48 truncate">{p.clipHeadline ?? "–"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCount(p.views)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight">Payouts</h2>
          <Button size="sm" data-testid="record-payout" onClick={() => setPaying(true)}>
            <Plus />
            Record payout
          </Button>
        </div>
        {payouts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payouts recorded yet.</p>
        ) : (
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {payouts.map((p) => (
                  <TableRow key={p.id} data-testid="payout-row">
                    <TableCell className="tabular-nums">{p.paidOn}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(p.amount)}</TableCell>
                    <TableCell>
                      <PayoutStateSelect value={p.state} onChange={(state) => act(() => setPayoutState({ data: { id: p.id, state } }))} />
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Delete payout"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => act(() => deletePayout({ data: { id: p.id } }))}
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </section>

      {editing ? (
        <CampaignDialog
          title="Edit campaign"
          initial={campaign}
          onClose={() => setEditing(false)}
          onSave={async (values) => {
            await updateCampaign({ data: { id: campaign.id, ...values } });
            setEditing(false);
            await router.invalidate();
          }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title="Delete this campaign?"
          confirmLabel="Delete campaign"
          destructive
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            await deleteCampaign({ data: { id: campaign.id } });
            await navigate({ to: "/campaigns" });
          }}
        >
          Its payouts are deleted too. Posts stay, without a campaign.
        </ConfirmDialog>
      ) : null}
      {paying ? (
        <PayoutDialog
          onClose={() => setPaying(false)}
          onSave={async (amount, paidOn) => {
            await createPayout({ data: { campaignId: campaign.id, amount, paidOn } });
            setPaying(false);
            await router.invalidate();
          }}
        />
      ) : null}
    </AppShell>
  );
}

function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-xl font-semibold tabular-nums" data-testid={testId}>
          {value}
        </p>
      </CardContent>
    </Card>
  );
}

function PayoutDialog({ onClose, onSave }: { onClose: () => void; onSave: (amount: number, paidOn: string) => Promise<void> }) {
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payout</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const value = Number(amount);
            if (!(value > 0)) return setError("Enter an amount.");
            setPending(true);
            try {
              await onSave(value, paidOn);
            } catch (cause) {
              setError(errorText(cause));
              setPending(false);
            }
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="payout-amount">Amount ($)</Label>
            <Input id="payout-amount" data-testid="payout-amount" type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="payout-date">Date</Label>
            <Input id="payout-date" data-testid="payout-date" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </div>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button type="submit" data-testid="save-payout" pending={pending}>
              Save payout
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
