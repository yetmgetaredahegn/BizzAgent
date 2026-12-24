import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Collects console and page errors. A 401 while signed out is expected. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("401")) errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}

/** No accessibility violations and no sideways scrolling. */
export async function expectSound(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
}

export async function fillSignUp(page: Page, name: string, project: string) {
  const email = `${name.toLowerCase()}-${Date.now()}@example.com`;
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("a long enough password");
  await page.getByLabel("Name of the project").fill(project);
  await page.getByRole("button", { name: "Create my account" }).click();
  return email;
}

/** The link in the newest mail to this address that leads to `path`. */
export async function linkFor(page: Page, email: string, path: "/verify" | "/reset") {
  let link = "";
  await expect(async () => {
    // Long lines are folded with "=" at the end, and "=" itself is written "=3D".
    const text = (await (await page.request.get(`http://127.0.0.1:8101/mail/${encodeURIComponent(email)}`)).text()).replace(/=\r?\n/g, "").replace(/=3D/g, "=");
    link = new RegExp(`http://localhost:3100${path}#\\S+`).exec(text)?.[0] ?? "";
    expect(link).not.toBe("");
  }).toPass({ timeout: 10_000 });
  return link;
}

/** Opens the link in another tab, as someone reading their mail does. */
export async function confirmEmail(page: Page, email: string) {
  const tab = await page.context().newPage();
  await tab.goto(await linkFor(page, email, "/verify"));
  await tab.getByRole("button", { name: "Confirm this email" }).click();
  await expect(tab.getByText("Your email is confirmed.")).toBeVisible();
  await tab.close();
}

export const workspaceIn = (page: Page) => new URL(page.url()).pathname.split("/")[2];

export const readDownload = async (page: Page, click: () => Promise<void>) => {
  const waiting = page.waitForEvent("download");
  await click();
  return readFileSync(await (await waiting).path(), "utf8");
};
