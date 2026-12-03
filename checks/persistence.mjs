// Written data survives a restart: rows in D1 and files in R2.
import path from "node:path";
import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";

const FIXTURE = path.join(import.meta.dirname, "fixtures/interview.webm");

const runtime = await startRuntime();
try {
  const context = await runtime.context("member");
  const page = await context.newPage();
  await page.goto("/campaigns");
  await page.getByTestId("new-campaign").click();
  await page.getByTestId("campaign-name").fill("Evergreen clips");
  await page.getByTestId("campaign-rate").fill("1.75");
  await page.getByTestId("campaign-budget").fill("250");
  await page.getByTestId("save-campaign").click();
  await expect(page.getByTestId("campaign-row")).toHaveCount(1);

  await page.goto("/");
  await page.getByTestId("new-project").click();
  await page.getByTestId("project-title").fill("Weekly stream highlights");
  await page.getByTestId("project-file").setInputFiles(FIXTURE);
  await Promise.all([
    page.waitForURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 60000 }),
    page.getByTestId("create-project").click(),
  ]);
  const projectId = page.url().split("/").pop();
  const before = await (await runtime.fetch(`/api/projects/${projectId}/source`, { role: "member" })).arrayBuffer();

  await runtime.restart();

  const after = await runtime.fetch(`/api/projects/${projectId}/source`, { role: "member" });
  expect(after.status).toBe(200);
  expect((await after.arrayBuffer()).byteLength).toBe(before.byteLength);
  const again = await (await runtime.context("member")).newPage();
  await again.goto("/");
  await expect(again.getByTestId("project-row")).toContainText("Weekly stream highlights");
  await again.goto("/campaigns");
  await expect(again.getByTestId("campaign-row")).toContainText("Evergreen clips");
  console.log("persistence: ok");
} finally {
  await runtime.close();
}
