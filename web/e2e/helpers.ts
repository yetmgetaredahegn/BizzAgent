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

export const workspaceIn = (page: Page) => new URL(page.url()).pathname.split("/")[2];

export const readDownload = async (page: Page, click: () => Promise<void>) => {
  const waiting = page.waitForEvent("download");
  await click();
  return readFileSync(await (await waiting).path(), "utf8");
};
