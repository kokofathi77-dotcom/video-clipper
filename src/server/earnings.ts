import { and, asc, desc, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { campaigns, payouts, posts } from "@/db/schema";

export const payoutInput = z
  .object({
    campaignId: z.string().uuid(),
    amount: z.number().positive("Enter an amount").max(100_000_000),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  })
  .strict();

export const payoutStateInput = z
  .object({ id: z.string().uuid(), state: z.enum(["pending", "approved", "paid"]) })
  .strict();
export const payoutIdInput = z.object({ id: z.string().uuid() }).strict();

export async function createPayout(userId: string, input: z.infer<typeof payoutInput>) {
  const [campaign] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.id, input.campaignId), eq(campaigns.userId, userId)));
  if (!campaign) return null;
  const id = crypto.randomUUID();
  await db.insert(payouts).values({ id, userId, ...input });
  return { id };
}

export async function setPayoutState(userId: string, input: z.infer<typeof payoutStateInput>) {
  const [row] = await db
    .update(payouts)
    .set({ state: input.state })
    .where(and(eq(payouts.id, input.id), eq(payouts.userId, userId)))
    .returning({ id: payouts.id });
  return row ?? null;
}

export async function deletePayout(userId: string, id: string) {
  const [row] = await db
    .delete(payouts)
    .where(and(eq(payouts.id, id), eq(payouts.userId, userId)))
    .returning({ id: payouts.id });
  return row ?? null;
}

/** Every payout with its campaign's name, newest first. */
export function ledger(userId: string) {
  return db
    .select({
      id: payouts.id,
      paidOn: payouts.paidOn,
      amount: payouts.amount,
      state: payouts.state,
      campaignId: payouts.campaignId,
      campaignName: campaigns.name,
    })
    .from(payouts)
    .innerJoin(campaigns, and(eq(campaigns.id, payouts.campaignId), eq(campaigns.userId, userId)))
    .where(eq(payouts.userId, userId))
    .orderBy(desc(payouts.paidOn), desc(payouts.createdAt));
}

/** Posts per day since `from` (YYYY-MM-DD). */
export async function postsPerDay(userId: string, from: string) {
  const rows = await db
    .select({ postedOn: posts.postedOn })
    .from(posts)
    .where(and(eq(posts.userId, userId), gte(posts.postedOn, from)))
    .orderBy(asc(posts.postedOn));
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.postedOn] = (counts[r.postedOn] ?? 0) + 1;
  return counts;
}

const cell = (value: string | number) => {
  const text = String(value);
  return /[",\n\r]/.test(text) || /^[=+\-@]/.test(text) ? `"${text.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : text;
};

export function toCsv(rows: Awaited<ReturnType<typeof ledger>>) {
  const lines = [["date", "campaign", "amount", "state"].join(",")];
  for (const r of rows) lines.push([r.paidOn, r.campaignName, r.amount.toFixed(2), r.state].map(cell).join(","));
  return lines.join("\n") + "\n";
}
