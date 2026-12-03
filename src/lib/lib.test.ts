import { describe, expect, it } from "vitest";
import { campaignStats } from "./money";
import { formatDuration, overlap, toSentences, viralityOf } from "./moments";

const terms = { payoutModel: "cpm" as const, rate: 2.5, budget: 500, deadline: "2099-01-01", status: "active" as const };

describe("campaignStats", () => {
  it("pays per thousand views", () => {
    const stats = campaignStats(terms, [{ views: 100000 }, { views: 20000 }], "2026-01-01");
    expect(stats).toMatchObject({ views: 120000, earned: 300, remaining: 200, effectiveCpm: 2.5, warning: null });
  });
  it("pays a flat fee per post and warns past the deadline", () => {
    const stats = campaignStats({ ...terms, payoutModel: "flat", rate: 40, budget: 100, deadline: "2025-12-30" }, [{ views: 1000 }], "2026-01-01");
    expect(stats).toMatchObject({ earned: 40, remaining: 60, effectiveCpm: 40, warning: "deadline" });
  });
  it("warns near and over the cap", () => {
    expect(campaignStats(terms, [{ views: 170000 }], "2026-01-01").warning).toBe("near");
    expect(campaignStats(terms, [{ views: 300000 }], "2026-01-01")).toMatchObject({ warning: "over", remaining: 0 });
    expect(campaignStats({ ...terms, status: "ended" }, [{ views: 300000 }], "2026-01-01").warning).toBeNull();
  });
});

describe("moments", () => {
  it("splits sentences on punctuation and pauses", () => {
    const sentences = toSentences([
      { t: "Hello", s: 0, e: 0.5 }, { t: "there.", s: 0.5, e: 1 },
      { t: "So", s: 1.1, e: 1.3 }, { t: "anyway", s: 3, e: 3.5 },
    ]);
    expect(sentences.map((s) => s.text)).toEqual(["Hello there.", "So", "anyway"]);
  });
  it("weighs the scores into one", () => {
    expect(viralityOf({ hook: 92, retention: 84, story: 81, shareability: 88 })).toBe(87);
  });
  it("measures overlap and formats durations", () => {
    expect(overlap({ start: 0, end: 10 }, { start: 5, end: 20 })).toBe(0.5);
    expect(formatDuration(8.02)).toBe("0:08");
    expect(formatDuration(3725)).toBe("1:02:05");
  });
});
