import { expect, test } from "@playwright/test";

import { confirmEmail, expectSound, fillSignUp, readDownload, watchErrors, workspaceIn } from "./helpers";

/* Two fictional founders go from an idea to a designation pack (docs/product/slice-builder.md). */
test("from an idea to a verdict, a designation pack and a co-founder", async ({ page, browser }) => {
  const errors = watchErrors(page);
  await page.goto("/signup");
  await expectSound(page);
  const email = await fillSignUp(page, "Kidus", "Kuri");
  await page.waitForURL("**/journey");
  await expect(page.getByText("Write down your idea")).toBeVisible();
  const ws = workspaceIn(page);

  await page.getByLabel("Savings you can use (birr)").fill("90000");
  await page.getByLabel("What you spend each month (birr)").fill("15000");
  await page.getByRole("button", { name: "Work it out" }).click();
  await expect(page.getByText("Change the numbers")).toBeVisible();
  await expectSound(page);

  await page.goto(`/w/${ws}/validate`);
  await page.getByLabel("What do you want to build").fill("Lunch for office workers in Adama in 30 minutes");
  await page.getByRole("button", { name: "Save the idea" }).click();
  await expect(page.locator("blockquote")).toBeVisible();
  await page.getByLabel("Who will you talk to?").fill("Office workers in Adama");
  for (const row of [0, 1]) {
    await page.getByLabel("At least this many").nth(row).fill("2");
    await page.getByLabel("out of the first").nth(row).fill("3");
  }
  await page.getByLabel("paying at least").fill("200");
  await page.getByRole("button", { name: "Lock these pass marks" }).click();
  await expect(page.getByText("Locked on")).toBeVisible();
  for (const who of ["Bank clerk", "Teacher"]) {
    const logged = await page.request.post(`/v1/workspaces/${ws}/validation/evidence`, { data: { who, problem: true, payBirr: 250, note: "" }, headers: { Origin: "http://localhost:3100" } });
    expect(logged.ok()).toBe(true);
  }
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Go" })).toBeVisible();
  await expectSound(page);

  await page.goto(`/w/${ws}/setup`);
  const questions = page.locator("#designation form").first();
  await questions.getByLabel("Yes", { exact: true }).nth(0).check();
  await questions.getByLabel("Yes", { exact: true }).nth(1).check();
  await questions.getByLabel("What share").fill("100");
  await questions.getByLabel("No", { exact: true }).nth(2).check();
  await questions.getByLabel("Not registered yet").check();
  await page.getByRole("button", { name: "Check my answers" }).click();
  await expect(page.getByText("Likely eligible")).toBeVisible();
  await expectSound(page);
  await expect(page.getByText("At most 0 of 100 points")).toBeVisible();
  await expect(page.getByText("You logged 2 interviews here, and 2 said")).toBeVisible();
  await page.getByLabel("A real problem").fill("Bank clerks and teachers skip lunch");
  await page.getByLabel("Something people can test").fill("A menu on Telegram");
  await page.getByRole("button", { name: "Add it up" }).click();
  await expect(page.getByText("At most 45 of 100 points")).toBeVisible();
  await expect(page.getByText("You need 70")).toBeVisible();
  await expectSound(page);
  const pack = await readDownload(page, () => page.getByRole("link", { name: "Download the pack" }).click());
  expect(pack).toContain("Lunch for office workers");
  expect(pack).toContain("Article 7(2)");
  expect(pack).toContain("at most 45 of 100 points");

  await confirmEmail(page, email);
  await page.goto(`/w/${ws}/team`);
  await page.getByRole("button", { name: "Create a code" }).click();
  const link = await page.getByLabel("Send this link").inputValue();
  await expectSound(page);

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mahlet = await phone.newPage();
  await mahlet.goto(link);
  await mahlet.getByRole("button", { name: "Join" }).click();
  await mahlet.waitForURL("**/signup#*");
  const herEmail = await fillSignUp(mahlet, "Mahlet", "Other");
  await mahlet.waitForURL("**/join#*");
  await mahlet.getByRole("button", { name: "Join" }).click();
  await expect(mahlet.getByText("Confirm your email first")).toBeVisible();
  await expectSound(mahlet);
  await confirmEmail(mahlet, herEmail);
  await mahlet.getByRole("button", { name: "Join" }).click();
  await mahlet.waitForURL(`**/w/${ws}/journey`);
  await expect(mahlet.getByText("Work out how long your savings last")).toBeVisible();
  expect(await mahlet.content()).not.toContain("90,000");
  await expectSound(mahlet);
  await phone.close();
  expect(errors).toEqual([]);
});

test("prototype screens stay out of the product, and signing out protects the workspace", async ({ page }) => {
  await page.goto("/start");
  await page.waitForURL("**/signup");
  await fillSignUp(page, "Hana", "Notes");
  await page.waitForURL("**/journey");
  const ws = workspaceIn(page);
  await page.goto(`/w/${ws}/money`);
  await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
  await page.goto(`/w/${ws}/journey`);
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
  await expectSound(page);
  await page.goto(`/w/${ws}/validate`);
  await page.waitForURL("**/login");
});
