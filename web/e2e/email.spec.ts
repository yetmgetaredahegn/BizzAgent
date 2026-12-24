import { expect, test } from "@playwright/test";

import { confirmEmail, expectSound, fillSignUp, linkFor, watchErrors, workspaceIn } from "./helpers";

/* A mistyped address is corrected, confirmed from the mail, and only then may the account share. */
test("an email is corrected and confirmed before inviting anyone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/signup");
  const typo = await fillSignUp(page, "Sara", "Tutoring");
  await page.waitForURL("**/journey");
  const ws = workspaceIn(page);
  const banner = page.getByRole("region", { name: "Confirm your email" });
  await expect(banner).toContainText(typo);
  await expectSound(page);
  await banner.getByRole("button", { name: "Send the link again" }).click();
  await expect(banner.getByText("Sent.")).toBeVisible();

  await page.goto(`/w/${ws}/team`);
  await page.getByRole("button", { name: "Create a code" }).click();
  await expect(page.getByText("Confirm your email first")).toBeVisible();

  await banner.getByRole("link", { name: "Wrong address?" }).click();
  await page.waitForURL("**/me/settings/account");
  const right = `right-${typo}`;
  await page.getByLabel("New email").fill(right);
  const form = page.locator("form").filter({ has: page.getByLabel("New email") });
  await form.getByLabel("Current password").fill("not the password");
  await page.getByRole("button", { name: "Change email" }).click();
  await expect(page.getByText("That is not your current password.")).toBeVisible();
  await form.getByLabel("Current password").fill("a long enough password");
  await page.getByRole("button", { name: "Change email" }).click();
  await expect(form.getByText(`We sent a link to ${right}.`)).toBeVisible();
  await expect(banner).toContainText(right);
  await expectSound(page);

  const old = await linkFor(page, typo, "/verify");
  const errors = watchErrors(page);
  await confirmEmail(page, right);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(banner).toBeHidden();
  await expect(page.getByText(right, { exact: true })).toBeVisible();
  await expect(page.getByText("(confirmed)")).toBeVisible();
  await page.goto(`/w/${ws}/team`);
  await page.getByRole("button", { name: "Create a code" }).click();
  await expect(page.getByLabel("Send this link")).toBeVisible();
  expect(errors).toEqual([]);

  await page.goto(old);
  await expectSound(page);
  await page.getByRole("button", { name: "Confirm this email" }).click();
  await expect(page.getByText("This link is wrong, already used")).toBeVisible();
  await expectSound(page);
});
