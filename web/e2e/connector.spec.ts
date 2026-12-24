import { expect, test } from "@playwright/test";

import { confirmEmail, expectSound, fillSignUp, watchErrors, workspaceIn } from "./helpers";

/* A builder lets their own agent in; it reads and suggests, and stops when disconnected (slice-builder B13). */
test("an agent connects with a token, reads the business and is disconnected", async ({ page, playwright }) => {
  const errors = watchErrors(page);
  await page.goto("/signup");
  await page.getByLabel("Your idea").fill("Tutoring by phone in Hawassa");
  const email = await fillSignUp(page, "Hana", "Tutoring");
  await page.waitForURL("**/journey");
  const ws = workspaceIn(page);
  await confirmEmail(page, email);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/me/settings/ai");
  await page.getByLabel("Name of the agent").fill("Claude Code");
  await page.getByLabel("It may add people to my customer list").check();
  await page.getByRole("button", { name: "Create a connection" }).click();
  const command = await page.getByLabel("Claude Code: run this").inputValue();
  await expect(page.getByText("Can read and add people")).toBeVisible();
  await expectSound(page);

  const [, url, token] = /bizzagent (\S+) --header "Authorization: Bearer (\S+)"/.exec(command)!;
  expect(url).toBe("http://localhost:3100/mcp");
  const agent = await playwright.request.newContext({ extraHTTPHeaders: { Authorization: `Bearer ${token}`, Accept: "application/json, text/event-stream" } });
  const use = (name: string, args = {}) => agent.post(url, { data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } } });
  expect(await (await use("business_file")).text()).toContain("Tutoring by phone in Hawassa");
  expect((await use("add_possible_customer", { who: "Abel, parent of two" })).ok()).toBe(true);

  await page.goto(`/w/${ws}/customers`);
  await expect(page.getByText("Abel, parent of two").first()).toBeVisible();
  await page.goto("/me/settings/ai");
  await expect(page.getByText("Last used")).toBeVisible();
  expect(await page.content()).not.toContain(token);
  await page.getByRole("button", { name: /^Disconnect ?: Claude Code$/ }).click();
  await expect(page.getByText("Can read and add people")).toBeHidden();
  expect((await use("business_file")).status()).toBe(401);
  await agent.dispose();
  expect(errors).toEqual([]);
});
