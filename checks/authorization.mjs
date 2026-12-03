// Who may reach what: anonymous, outsider, member against owner, and no sign-in of the app's own.
import path from "node:path";
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";

const FIXTURE = path.join(import.meta.dirname, "fixtures/interview.webm");

const runtime = await startRuntime();
try {
  await runtime.assertPrivateAccess(["/", "/campaigns", "/posts", "/earnings", "/health"]);
  for (const role of [undefined, "outsider"]) {
    for (const url of ["/api/payouts.csv", "/projects/00000000-0000-4000-8000-000000000000"]) {
      const response = await runtime.fetch(url, role ? { role } : {});
      expect(response.status, `${role ?? "anonymous"} ${url}`).toBeGreaterThanOrEqual(400);
      expect(response.status).toBeLessThan(500);
    }
  }
  // No login page of its own.
  for (const url of ["/login", "/signin", "/sign-in", "/signup", "/register", "/auth/login"]) {
    const response = await runtime.fetch(url, { role: "member" });
    expect(response.status, url).toBe(404);
  }

  // The owner (an admin) makes a campaign and a project.
  const owner = await (await runtime.context("owner")).newPage();
  await owner.goto("/campaigns");
  await owner.getByTestId("new-campaign").click();
  await owner.getByTestId("campaign-name").fill("Owner private deal");
  await owner.getByTestId("campaign-rate").fill("3");
  await owner.getByTestId("campaign-budget").fill("900");
  await owner.getByTestId("save-campaign").click();
  await owner.getByTestId("campaign-row").getByRole("link").first().click();
  await owner.waitForURL(/\/campaigns\/[0-9a-f-]{36}$/);
  const campaignId = owner.url().split("/").pop();

  await owner.goto("/");
  await owner.getByTestId("new-project").click();
  await owner.getByTestId("project-title").fill("Owner private video");
  await owner.getByTestId("project-file").setInputFiles(FIXTURE);
  await Promise.all([
    owner.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 60000 }),
    owner.getByTestId("create-project").click(),
  ]);
  const projectId = owner.url().split("/").pop();

  // With no model configured, analysis fails visibly and offers a retry.
  await owner.getByTestId("start-analysis").click();
  await expect(owner.getByTestId("project-status")).toHaveText("Failed", { timeout: 30000 });
  await expect(owner.getByTestId("analysis-error")).toBeVisible();
  await expect(owner.getByTestId("start-analysis")).toBeEnabled();

  // A clip row to probe, written straight to the database.
  const db = await runtime.database();
  const clipId = "11111111-1111-4111-8111-111111111111";
  await db.prepare("INSERT INTO clips (id, project_id, user_id, start_sec, end_sec, headline, reason, words, hook, retention, story, shareability, virality) VALUES (?, ?, 'owner', 0, 5, 'Owner clip', 'r', '[]', 50, 50, 50, 50, 50)").bind(clipId, projectId).run();

  // The member sees none of it and changes none of it.
  const member = await (await runtime.context("member")).newPage();
  await member.goto("/");
  await expect(member.getByText("Owner private video")).toHaveCount(0);
  await member.goto(`/projects/${projectId}`);
  await expect(member.getByTestId("not-found")).toBeVisible();
  await member.goto(`/clips/${clipId}`);
  await expect(member.getByTestId("not-found")).toBeVisible();
  await member.goto(`/campaigns/${campaignId}`);
  await expect(member.getByTestId("not-found")).toBeVisible();
  await member.goto("/campaigns");
  await expect(member.getByText("Owner private deal")).toHaveCount(0);

  for (const [method, url] of [
    ["GET", `/api/projects/${projectId}/source`],
    ["PUT", `/api/projects/${projectId}/audio/0`],
    ["PUT", `/api/projects/${projectId}/source/part/1`],
    ["POST", `/api/projects/${projectId}/source/complete`],
    ["GET", `/api/clips/${clipId}/export`],
    ["PUT", `/api/clips/${clipId}/export`],
  ]) {
    const response = await runtime.fetch(url, { role: "member", method, ...(method === "GET" ? {} : { body: "x".repeat(16) }) });
    expect(response.status, `${method} ${url}`).toBe(404);
  }
  const csv = await (await runtime.fetch("/api/payouts.csv", { role: "member" })).text();
  expect(csv).not.toContain("Owner private deal");

  // The owner is an admin, and still doesn't see the member's private work.
  await member.goto("/campaigns");
  await member.getByTestId("new-campaign").click();
  await member.getByTestId("campaign-name").fill("Member side gig");
  await member.getByTestId("campaign-rate").fill("1");
  await member.getByTestId("campaign-budget").fill("50");
  await member.getByTestId("save-campaign").click();
  await expect(member.getByTestId("campaign-row")).toHaveCount(1);
  await owner.goto("/campaigns");
  await expect(owner.getByTestId("campaign-row")).toHaveCount(1);
  await expect(owner.getByText("Member side gig")).toHaveCount(0);

  // Nothing of the owner's changed.
  const project = await db.prepare("SELECT title FROM projects WHERE id = ?").bind(projectId).first();
  expect(project.title).toBe("Owner private video");
  const clip = await db.prepare("SELECT export_key FROM clips WHERE id = ?").bind(clipId).first();
  expect(clip.export_key).toBeNull();
  console.log("authorization: ok");
} finally {
  await runtime.close();
}
