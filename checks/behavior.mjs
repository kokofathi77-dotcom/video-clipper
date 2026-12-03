// The main path of every feature, through the packaged release.
import path from "node:path";
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { BRIEF, fakeGatewayOptions } from "./fake-gateway.mjs";

const FIXTURE = path.join(import.meta.dirname, "fixtures/interview.webm");
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

async function pick(page, testId, option) {
  await page.getByTestId(testId).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const runtime = await startRuntime(fakeGatewayOptions);
try {
  await runtime.assertPrivateAccess(["/", "/campaigns", "/posts", "/earnings"]);
  const context = await runtime.context("owner");
  const page = await context.newPage();

  // F004: a campaign with a brief.
  await page.goto("/campaigns");
  await runtime.assertBackLink(page);
  await page.getByTestId("new-campaign").click();
  await page.getByTestId("campaign-name").fill("Founder Stories Q1");
  await pick(page, "campaign-source", "Content rewards program");
  await pick(page, "campaign-model", "Per 1K views");
  await page.getByTestId("campaign-rate").fill("2.50");
  await page.getByTestId("campaign-budget").fill("500");
  await page.getByTestId("campaign-deadline").fill(day(30));
  await page.getByTestId("campaign-brief").fill(`Look for ${BRIEF}.`);
  await page.getByTestId("save-campaign").click();
  await expect(page.getByTestId("campaign-row")).toHaveCount(1);
  await expect(page.getByTestId("campaign-row").first()).toContainText("Founder Stories Q1");

  // A flat-fee campaign already past its deadline warns.
  await page.getByTestId("new-campaign").click();
  await page.getByTestId("campaign-name").fill("Gadget Review Deal");
  await pick(page, "campaign-source", "Direct deal");
  await pick(page, "campaign-model", "Flat fee per post");
  await page.getByTestId("campaign-rate").fill("40");
  await page.getByTestId("campaign-budget").fill("100");
  await page.getByTestId("campaign-deadline").fill(day(-2));
  await page.getByTestId("save-campaign").click();
  await expect(page.getByTestId("campaign-row")).toHaveCount(2);
  await page.getByTestId("campaign-row").filter({ hasText: "Gadget Review Deal" }).getByRole("link").first().click();
  await expect(page.getByTestId("campaign-warning")).toContainText(/deadline/i);

  // F001: a project from an uploaded video, with the campaign's brief attached.
  await page.goto("/");
  await runtime.assertBackLink(page);
  await page.getByTestId("new-project").click();
  await page.getByTestId("project-title").fill("Founder podcast ep. 12");
  await page.getByTestId("project-file").setInputFiles(FIXTURE);
  await pick(page, "project-campaign", "Founder Stories Q1");
  await expect(page.getByTestId("project-brief")).toHaveValue(new RegExp(BRIEF));
  await Promise.all([
    page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 60000 }),
    page.getByTestId("create-project").click(),
  ]);
  const projectId = page.url().split("/").pop();
  await expect(page.getByTestId("project-status")).toHaveText("Uploaded");

  // The source video streams back with ranges.
  const range = await runtime.fetch(`/api/projects/${projectId}/source`, { role: "owner", headers: { range: "bytes=0-99" } });
  expect(range.status).toBe(206);
  expect((await range.arrayBuffer()).byteLength).toBe(100);

  // F002: analysis transcribes, picks and scores clips.
  await page.getByTestId("start-analysis").click();
  await expect(page.getByTestId("project-status")).toHaveText("Ready", { timeout: 60000 });
  const cards = page.getByTestId("clip-card");
  await expect(cards).toHaveCount(3);
  await expect(cards.first()).toContainText("The $40K lesson nobody tells you");
  await expect(cards.first().getByTestId("clip-virality")).toHaveText("87");
  await expect(cards.first()).toContainText("Hook 92");
  await page.getByTestId("hide-low").click();
  await expect(cards).toHaveCount(2);
  await cards.nth(1).getByTestId("discard-clip").click();
  await expect(cards.nth(1)).toContainText("Discarded");
  await cards.first().getByTestId("approve-clip").click();
  await expect(cards.first()).toContainText("Approved");

  // F001: the list shows the project with its duration, status and clip count.
  await page.goto("/");
  const row = page.getByTestId("project-row").filter({ hasText: "Founder podcast ep. 12" });
  await expect(row).toContainText("Ready");
  await expect(row).toContainText("0:08");
  await expect(row).toContainText("3 clips");
  await row.getByRole("link").first().click();
  await expect(page.getByTestId("project-status")).toHaveText("Ready");

  // F003: edit the top clip and export it.
  await page.getByTestId("clip-card").first().getByTestId("edit-clip").click();
  await expect(page.getByTestId("preview-canvas")).toBeVisible();
  await page.getByTestId("clip-headline").fill("The $40K mistake I made");
  await page.getByTestId("caption-word").nth(9).fill("40,000");
  await page.getByTestId("clip-end").fill("4.8");
  await page.getByTestId("style-boxed").click();
  await expect(page.getByTestId("style-boxed")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("dim-previous").click();
  await page.getByTestId("framing-letterbox").click();
  await page.getByTestId("save-clip").click();
  await expect(page.getByText("Saved")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("clip-headline")).toHaveValue("The $40K mistake I made");
  await expect(page.getByTestId("caption-word").nth(9)).toHaveValue("40,000");
  await expect(page.getByTestId("style-boxed")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("export-clip").click();
  const download = page.getByTestId("download-export");
  await expect(download).toBeVisible({ timeout: 60000 });
  const href = await download.getAttribute("href");
  expect(new URL(href, page.url()).hostname).toBe(runtime.hostname);
  const clipId = page.url().split("/").pop();
  const exported = await runtime.fetch(`/api/clips/${clipId}/export`, { role: "owner" });
  expect(exported.status).toBe(200);
  expect(exported.headers.get("content-type")).toMatch(/^video\//);
  expect(exported.headers.get("content-disposition")).toMatch(/attachment/);
  expect((await exported.arrayBuffer()).byteLength).toBeGreaterThan(1000);

  // F002: running again keeps the edited clip and replaces the rest.
  await page.goto(`/projects/${projectId}`);
  await expect(page.getByTestId("clip-card").getByText("Discarded", { exact: true })).toHaveCount(1);
  await page.getByTestId("start-analysis").click();
  await expect(page.getByTestId("clip-card").getByText("Discarded", { exact: true })).toHaveCount(0, { timeout: 60000 });
  await expect(page.getByTestId("project-status")).toHaveText("Ready", { timeout: 60000 });
  await expect(page.getByTestId("clip-card")).toHaveCount(3);
  await expect(page.getByTestId("clip-card").first()).toContainText("The $40K mistake I made");
  await expect(page.getByText("The $40K lesson nobody tells you")).toHaveCount(0);

  // F005: log a post for the clip, then update its views.
  await page.goto("/posts");
  await page.getByTestId("log-post").click();
  await pick(page, "post-campaign", "Founder Stories Q1");
  await pick(page, "post-clip", "The $40K mistake I made");
  await pick(page, "post-platform", "TikTok");
  await page.getByTestId("post-url").fill("https://www.tiktok.com/@growthnotes/video/7301");
  await page.getByTestId("post-date").fill(day(0));
  await page.getByTestId("post-views").fill("48200");
  await page.getByTestId("save-post").click();
  const post = page.getByTestId("post-row").first();
  await expect(post).toContainText("48,200");
  await post.getByTestId("post-views-input").fill("120000");
  await post.getByTestId("post-views-save").click();
  await expect(post).toContainText("120,000");

  // F004: the campaign's totals follow its posts.
  await page.goto("/campaigns");
  await page.getByTestId("campaign-row").filter({ hasText: "Founder Stories Q1" }).getByRole("link").first().click();
  await expect(page.getByTestId("campaign-post")).toHaveCount(1);
  await expect(page.getByTestId("campaign-views")).toHaveText("120,000");
  await expect(page.getByTestId("campaign-earned")).toHaveText("$300.00");
  await expect(page.getByTestId("campaign-remaining")).toHaveText("$200.00");
  await expect(page.getByTestId("campaign-cpm")).toHaveText("$2.50");
  await expect(page.getByTestId("campaign-warning")).toHaveCount(0);

  // F005: payouts move pending → approved → paid.
  await page.getByTestId("record-payout").click();
  await page.getByTestId("payout-amount").fill("180");
  await page.getByTestId("payout-date").fill(day(0));
  await page.getByTestId("save-payout").click();
  await page.getByTestId("record-payout").click();
  await page.getByTestId("payout-amount").fill("120");
  await page.getByTestId("payout-date").fill(day(0));
  await page.getByTestId("save-payout").click();
  await expect(page.getByTestId("payout-row")).toHaveCount(2);
  await page.getByTestId("payout-row").first().getByTestId("payout-state").click();
  await page.getByRole("option", { name: "Approved", exact: true }).click();
  await expect(page.getByTestId("payout-row").first().getByTestId("payout-state")).toContainText("Approved");
  await page.getByTestId("payout-row").first().getByTestId("payout-state").click();
  await page.getByRole("option", { name: "Paid", exact: true }).click();
  await expect(page.getByTestId("payout-row").first().getByTestId("payout-state")).toContainText("Paid");

  await page.goto("/earnings");
  await expect(page.getByTestId("total-paid")).toHaveText(/\$(180|120)\.00/);
  await expect(page.getByTestId("total-pending")).toHaveText(/\$(180|120)\.00/);
  await expect(page.getByTestId("total-approved")).toHaveText("$0.00");
  await expect(page.getByTestId("earnings-chart")).toBeVisible();
  await expect(page.getByTestId("heatmap-day").first()).toBeVisible();
  await expect(page.locator(`[data-testid="heatmap-day"][data-date="${day(0)}"]`)).toHaveAttribute("data-count", "1");
  await expect(page.locator(`[data-testid="heatmap-day"][data-date="${day(-1)}"]`)).toHaveAttribute("data-count", "0");
  const csvHref = await page.getByTestId("export-csv").getAttribute("href");
  const csv = await runtime.fetch(csvHref, { role: "owner" });
  expect(csv.status).toBe(200);
  expect(csv.headers.get("content-type")).toMatch(/text\/csv/);
  const csvText = await csv.text();
  expect(csvText.split("\n")[0]).toMatch(/date.*campaign.*amount.*state/i);
  expect(csvText).toContain("Founder Stories Q1");
  expect(csvText).toMatch(/paid/);

  // F001: rename and delete a project; deleting removes its files.
  await page.goto("/");
  await page.getByTestId("new-project").click();
  await page.getByTestId("project-title").fill("Draft upload");
  await page.getByTestId("project-file").setInputFiles(FIXTURE);
  await Promise.all([
    page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 60000 }),
    page.getByTestId("create-project").click(),
  ]);
  const draftId = page.url().split("/").pop();
  await page.getByTestId("rename-project").click();
  await page.getByTestId("rename-title").fill("Draft upload (old)");
  await page.getByTestId("save-rename").click();
  await expect(page.getByRole("heading", { name: "Draft upload (old)" })).toBeVisible();
  await page.getByTestId("delete-project").click();
  await Promise.all([page.waitForURL((url) => url.pathname === "/"), page.getByTestId("confirm-delete").click()]);
  await expect(page.getByTestId("project-row")).toHaveCount(1);
  expect((await runtime.fetch(`/api/projects/${draftId}/source`, { role: "owner" })).status).toBe(404);

  // Phone-sized smoke.
  const phone = await (await runtime.context("owner", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await phone.goto("/");
  await expect(phone.getByTestId("project-row")).toHaveCount(1);
  await phone.goto("/earnings");
  await expect(phone.getByTestId("total-paid")).toBeVisible();

  // The picture: the scored clips of the analysed project.
  await page.goto(`/projects/${projectId}`);
  await expect(page.getByTestId("clip-card")).toHaveCount(3);
  await runtime.screenshot(page);
  console.log("behavior: ok");
} finally {
  await runtime.close();
}
