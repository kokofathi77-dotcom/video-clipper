import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { campaigns, clips, payouts, posts, projects } from "@/db/schema";
import { campaignStats, todayIso } from "@/lib/money";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date");

export const campaignInput = z
  .object({
    name: z.string().trim().min(1, "Give the campaign a name").max(120),
    source: z.enum(["rewards", "direct", "own"]),
    payoutModel: z.enum(["cpm", "flat"]),
    rate: z.number().nonnegative().max(1_000_000),
    budget: z.number().nonnegative().max(100_000_000),
    deadline: date.nullable(),
    brief: z.string().trim().max(20000).nullable(),
    status: z.enum(["active", "ended"]),
  })
  .strict();

export const updateCampaignInput = campaignInput.extend({ id: z.string().uuid() });

export async function listCampaigns(userId: string) {
  const rows = await db
    .select()
    .from(campaigns)
    .where(eq(campaigns.userId, userId))
    .orderBy(desc(campaigns.createdAt));
  const views = await db
    .select({ campaignId: posts.campaignId, views: posts.views })
    .from(posts)
    .where(eq(posts.userId, userId));
  const today = todayIso();
  return rows.map((c) => ({
    ...c,
    stats: campaignStats(c, views.filter((p) => p.campaignId === c.id), today),
  }));
}

export async function getCampaign(userId: string, id: string) {
  const [campaign] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.userId, userId)));
  if (!campaign) return null;
  const linked = await db
    .select({
      id: posts.id,
      platform: posts.platform,
      url: posts.url,
      postedOn: posts.postedOn,
      views: posts.views,
      clipHeadline: clips.headline,
    })
    .from(posts)
    .leftJoin(clips, and(eq(clips.id, posts.clipId), eq(clips.userId, userId)))
    .where(and(eq(posts.campaignId, id), eq(posts.userId, userId)))
    .orderBy(desc(posts.postedOn), desc(posts.createdAt));
  const paid = await db
    .select()
    .from(payouts)
    .where(and(eq(payouts.campaignId, id), eq(payouts.userId, userId)))
    .orderBy(desc(payouts.paidOn), desc(payouts.createdAt));
  return {
    campaign,
    posts: linked,
    payouts: paid,
    stats: campaignStats(campaign, linked, todayIso()),
  };
}

export async function createCampaign(userId: string, input: z.infer<typeof campaignInput>) {
  const id = crypto.randomUUID();
  await db.insert(campaigns).values({ id, userId, ...input });
  return { id };
}

export async function updateCampaign(userId: string, { id, ...input }: z.infer<typeof updateCampaignInput>) {
  const [row] = await db
    .update(campaigns)
    .set(input)
    .where(and(eq(campaigns.id, id), eq(campaigns.userId, userId)))
    .returning({ id: campaigns.id });
  return row ?? null;
}

/** Deletes the campaign and its payouts; its posts and projects stay, unlinked. */
export async function deleteCampaign(userId: string, id: string) {
  const [row] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.userId, userId)));
  if (!row) return null;
  await db.batch([
    db.update(posts).set({ campaignId: null }).where(and(eq(posts.campaignId, id), eq(posts.userId, userId))),
    db.update(projects).set({ campaignId: null }).where(and(eq(projects.campaignId, id), eq(projects.userId, userId))),
    db.delete(payouts).where(and(eq(payouts.campaignId, id), eq(payouts.userId, userId))),
    db.delete(campaigns).where(and(eq(campaigns.id, id), eq(campaigns.userId, userId))),
  ]);
  return { id };
}

/** Name and brief of each campaign, for attaching a brief to a project. */
export function campaignBriefs(userId: string) {
  return db
    .select({ id: campaigns.id, name: campaigns.name, brief: campaigns.brief, status: campaigns.status })
    .from(campaigns)
    .where(eq(campaigns.userId, userId))
    .orderBy(desc(campaigns.createdAt));
}
