import { expect, test } from "@playwright/test";

import { expectSound, fillSignUp, linkFor } from "./helpers";

test("a forgotten password is replaced with a one-time link, then changed in settings", async ({ page, request }) => {
  await page.goto("/signup");
  const email = await fillSignUp(page, "Sara", "Tutoring");
  await page.waitForURL("**/journey");
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.waitForURL("**/forgot");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send me a link" }).click();
  await expect(page.getByText("a link is on its way")).toBeVisible();
  await expectSound(page);

  const link = await linkFor(page, email, "/reset");
  await page.goto(link);
  await expectSound(page);
  await page.getByLabel("New password").fill("another long password");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await page.waitForURL("**/journey");

  await page.goto("/me/settings/account");
  const form = page.locator("form").filter({ has: page.getByLabel("New password") });
  await form.getByLabel("Current password").fill("not the password");
  await page.getByLabel("New password").fill("a third long password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That is not your current password.")).toBeVisible();
  await form.getByLabel("Current password").fill("another long password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your password is changed.")).toBeVisible();
  await expectSound(page);

  await page.context().clearCookies();
  await page.goto(link);
  await page.reload();
  await page.getByLabel("New password").fill("a fourth long password");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByRole("link", { name: "Ask for a new link" })).toBeVisible();

  // When no mail arrives, the person who runs the service prints a link.
  await page.goto("/login");
  await page.goto(await (await request.get(`http://127.0.0.1:8101/reset-link/${encodeURIComponent(email)}`)).text());
  await page.getByLabel("New password").fill("a fourth long password");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await page.waitForURL("**/journey");
});
