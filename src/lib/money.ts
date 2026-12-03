// Campaign arithmetic, shared by the server and pages.

export interface CampaignTerms {
  payoutModel: "cpm" | "flat";
  rate: number;
  budget: number;
  deadline: string | null;
  status: "active" | "ended";
}

export interface CampaignStats {
  posts: number;
  views: number;
  earned: number;
  used: number;
  remaining: number;
  /** Earned per 1,000 views, or null with no views yet. */
  effectiveCpm: number | null;
  warning: "over" | "near" | "deadline" | null;
}

/** Near the cap from 80% of the budget used. */
const NEAR_CAP = 0.8;

export function campaignStats(
  terms: CampaignTerms,
  posts: { views: number }[],
  today: string,
): CampaignStats {
  const views = posts.reduce((sum, p) => sum + p.views, 0);
  const earned = cents(
    terms.payoutModel === "cpm"
      ? (views / 1000) * terms.rate
      : terms.rate * posts.length,
  );
  const used = Math.min(earned, terms.budget);
  const remaining = cents(Math.max(0, terms.budget - earned));
  let warning: CampaignStats["warning"] = null;
  if (terms.status === "active") {
    if (terms.budget > 0 && earned >= terms.budget) warning = "over";
    else if (terms.deadline && terms.deadline < today) warning = "deadline";
    else if (terms.budget > 0 && earned >= terms.budget * NEAR_CAP)
      warning = "near";
  }
  return {
    posts: posts.length,
    views,
    earned,
    used,
    remaining,
    effectiveCpm: views > 0 ? cents((earned / views) * 1000) : null,
    warning,
  };
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const count = new Intl.NumberFormat("en-US");

export const formatMoney = (value: number) => usd.format(value);
export const formatCount = (value: number) => count.format(value);

/** Today as YYYY-MM-DD in UTC. */
export const todayIso = () => new Date().toISOString().slice(0, 10);
