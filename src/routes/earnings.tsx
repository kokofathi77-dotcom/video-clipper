import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { PageHeader } from "@/client/components/PageHeader";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/client/components/ui/chart";
import { formatMoney } from "@/lib/money";
import { getEarnings } from "@/serverFunctions/posts";

export const Route = createFileRoute("/earnings")({
  loader: () => getEarnings(),
  head: () => ({ meta: [{ title: "Earnings · Video Clipper" }] }),
  component: Earnings,
});

const MONTHS = 6;
const HEATMAP_WEEKS = 17;
const DAY_MS = 86400000;

function Earnings() {
  const { ledger, perDay } = Route.useLoaderData();

  const totals = { pending: 0, approved: 0, paid: 0 };
  for (const p of ledger) totals[p.state] += p.amount;

  const { rows, config, keys } = useMemo(() => {
    const months: string[] = [];
    const now = new Date();
    for (let i = MONTHS - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      months.push(d.toISOString().slice(0, 7));
    }
    const campaigns = [...new Map(ledger.map((p) => [p.campaignId, p.campaignName])).entries()];
    const keyOf = (id: string) => "c" + campaigns.findIndex(([c]) => c === id);
    const config: ChartConfig = Object.fromEntries(
      campaigns.map(([id, name], i) => [keyOf(id), { label: name, color: "var(--chart-" + ((i % 5) + 1) + ")" }]),
    );
    const rows = months.map((month) => {
      const row: Record<string, number | string> = {
        month: new Date(month + "-01T00:00:00Z").toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
      };
      for (const [id] of campaigns) row[keyOf(id)] = 0;
      for (const p of ledger) {
        if (p.paidOn.startsWith(month)) row[keyOf(p.campaignId)] = Number(row[keyOf(p.campaignId)]) + p.amount;
      }
      return row;
    });
    return { rows, config, keys: campaigns.map(([id]) => keyOf(id)) };
  }, [ledger]);

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title="Earnings"
        actions={
          <Button variant="outline" data-testid="export-csv" render={<a href="/api/payouts.csv" download />}>
            <Download />
            Export CSV
          </Button>
        }
      />
      <div className="grid grid-cols-3 gap-3">
        <Total label="Pending" value={totals.pending} testId="total-pending" />
        <Total label="Approved" value={totals.approved} testId="total-approved" />
        <Total label="Paid" value={totals.paid} testId="total-paid" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Payouts by month</CardTitle>
        </CardHeader>
        <CardContent>
          {keys.length === 0 ? (
            <p className="text-sm text-muted-foreground" data-testid="earnings-chart">
              Payouts you record on a campaign show here by month.
            </p>
          ) : (
            <ChartContainer config={config} className="h-56 w-full" data-testid="earnings-chart">
              <BarChart data={rows} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatMoney(v)} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <ChartLegend content={<ChartLegendContent />} />
                {keys.map((key) => (
                  <Bar key={key} dataKey={key} stackId="a" fill={"var(--color-" + key + ")"} />
                ))}
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Posting days</CardTitle>
        </CardHeader>
        <CardContent>
          <Heatmap perDay={perDay} />
        </CardContent>
      </Card>
    </AppShell>
  );
}

function Total({ label, value, testId }: { label: string; value: number; testId: string }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-lg font-semibold tabular-nums sm:text-xl" data-testid={testId}>
          {formatMoney(value)}
        </p>
      </CardContent>
    </Card>
  );
}

const LEVELS = ["bg-primary/25", "bg-primary/50", "bg-primary/75", "bg-primary"];

function dayTitle(date: string, count: number) {
  if (count === 0) return date + ": no posts";
  return date + ": " + count + (count === 1 ? " post" : " posts");
}

/** One square per day for the last weeks, a column per week; empty days are outlined. */
function Heatmap({ perDay }: { perDay: Record<string, number> }) {
  const today = new Date();
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const weekday = new Date(end).getUTCDay();
  const first = end - ((HEATMAP_WEEKS - 1) * 7 + weekday) * DAY_MS;
  const weeks: { date: string; count: number; future: boolean }[][] = [];
  for (let w = 0; w < HEATMAP_WEEKS; w++) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const time = first + (w * 7 + d) * DAY_MS;
      const date = new Date(time).toISOString().slice(0, 10);
      week.push({ date, count: perDay[date] ?? 0, future: time > end });
    }
    weeks.push(week);
  }
  const empty = weeks.flat().filter((d) => !d.future && d.count === 0).length;
  return (
    <div className="space-y-2" data-testid="posting-heatmap">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {weeks.map((week, i) => (
          <div key={i} className="flex flex-col gap-1">
            {week.map((day) =>
              day.future ? (
                <span key={day.date} className="size-3" />
              ) : (
                <span
                  key={day.date}
                  data-testid="heatmap-day"
                  data-date={day.date}
                  data-count={day.count}
                  title={dayTitle(day.date, day.count)}
                  className={
                    "size-3 rounded-sm " +
                    (day.count === 0 ? "border border-border bg-muted" : LEVELS[Math.min(day.count, 4) - 1])
                  }
                />
              ),
            )}
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        {empty === 1 ? "1 day" : empty + " days"} without a post in the last {HEATMAP_WEEKS} weeks.
      </p>
    </div>
  );
}
