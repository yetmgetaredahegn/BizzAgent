import { expect, test } from "@playwright/test";

import { expectSound, fillSignUp, watchErrors, workspaceIn } from "./helpers";

/* A builder connects their own key; the model drafts, the builder decides (slice-builder B3, B4, B12). */
test("an own key drafts a guide, reads notes and writes a first message", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/signup");
  await page.getByLabel("Your idea").fill("Lunch for office workers in Adama");
  await fillSignUp(page, "Kidus", "Kuri");
  await page.waitForURL("**/journey");
  const ws = workspaceIn(page);

  // Without a key everything still works, with fixed questions.
  await page.goto(`/w/${ws}/validate`);
  await expect(page.getByText("What do you pay today to deal with it")).toBeVisible();
  await page.getByRole("link", { name: "Connect your AI" }).click();

  await page.getByLabel("Provider").selectOption("compatible");
  await page.getByLabel("Service address").fill("http://127.0.0.1:8101/v1");
  await page.getByLabel("API key").fill("sk-fictional-wrong");
  await page.getByRole("button", { name: "Show the models" }).click();
  await expect(page.getByText("The provider refused this key")).toBeVisible();
  await page.getByLabel("API key").fill("sk-fictional-key-1234");
  await page.getByRole("button", { name: "Show the models" }).click();
  await page.getByRole("combobox", { name: "Model" }).selectOption("tiny-model");
  await expectSound(page);
  await page.getByRole("button", { name: "Check and save" }).click();
  await expect(page.getByText("ends in 1234")).toBeVisible();
  await expect(page.getByText("Amharic: Failed")).toBeVisible();
  expect(await page.content()).not.toContain("sk-fictional-key-1234");
  await expectSound(page);

  await page.goto(`/w/${ws}/validate`);
  await page.getByRole("button", { name: "Draft a guide for my idea" }).click();
  await expect(page.getByText("They are short of time at lunch")).toBeVisible();
  for (const row of [0, 1]) {
    await page.getByLabel("At least this many").nth(row).fill("2");
    await page.getByLabel("out of the first").nth(row).fill("3");
  }
  await page.getByLabel("paying at least").fill("200");
  await page.getByRole("button", { name: "Lock these pass marks" }).click();
  await page.getByText("Fill this in from my notes").click();
  await page.getByLabel("Paste your rough notes").fill("Bank clerk, says she skips lunch twice a week when the queue is long.");
  await page.getByRole("button", { name: "Read my notes" }).click();
  // The model claimed 900 birr with words that are not in the notes, so the amount stays empty.
  await expect(page.getByText("Your notes do not name a monthly amount")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Yes" })).toBeChecked();
  await expectSound(page);
  await page.getByRole("button", { name: "Log" }).click();
  await expect(page.getByText("Interview 1")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Customers" }).click();
  await page.getByLabel("Who are they?").fill("Hana, office manager");
  await page.getByRole("button", { name: "Add to the list" }).click();
  await page.getByRole("button", { name: "Write the message" }).click();
  await page.getByRole("button", { name: "Use the simple template" }).click();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/I am Kidus[^]*Lunch for office workers/);
  await page.getByRole("button", { name: "Draft it with my AI" }).click();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/busy day/);
  await expectSound(page);
  await page.getByRole("button", { name: "I sent it" }).click();
  await expect(page.getByText("Messages sent: 1")).toBeVisible();
  await expect(page.getByText("Remind on")).toBeVisible();
  await expectSound(page);
  expect(errors.filter((e) => !e.includes("409"))).toEqual([]);
});
