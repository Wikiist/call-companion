import { readdirSync, readFileSync } from "node:fs";
import { expect } from "@playwright/test";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { runTest } from "./auth";

runTest("M0 Foundation", async helper => {
  const { page } = helper;
  const routes = [
    ["library", "Library"],
    ["clients", "Clients"],
    ["clients/northbeam/intake", "Intake"],
    ["clients/northbeam/live", "Live call"],
    ["clients/northbeam/board", "Work board"],
    ["clients/northbeam/people", "People map"],
  ];
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await helper.goto("/");
  await expect(page).toHaveURL(/\/clients\/northbeam\/live/);
  await page.evaluate(() => document.fonts.ready);
  const tokens = await page.evaluate(() => {
    const body = getComputedStyle(document.body),
      heading = getComputedStyle(document.querySelector("h1")!);
    return {
      bg: body.backgroundColor,
      ink: body.color,
      body: body.fontFamily,
      size: body.fontSize,
      heading: heading.fontFamily,
      h1: heading.fontSize,
      tracking: heading.letterSpacing,
      fonts:
        document.fonts.check('15px "Figtree"') &&
        document.fonts.check('28px "Inter Tight"'),
    };
  });
  expect(tokens.bg).toBe("rgb(250, 245, 241)");
  expect(tokens.ink).toBe("rgb(26, 24, 43)");
  expect(tokens.body).toContain("Figtree");
  expect(tokens.size).toBe("15px");
  expect(tokens.heading).toContain("Inter Tight");
  expect(tokens.h1).toBe("28px");
  expect(tokens.tracking).toBe("-1.1px");
  expect(tokens.fonts).toBe(true);
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Reset all data to the demo seed? Your edits will be lost.",
  );
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 800 });
    for (const [route, title] of routes) {
      await helper.goto(`/${route}`);
      await expect(
        page.getByRole("heading", { name: title, exact: true, level: 1 }),
      ).toBeVisible();
      await expect(page.locator("a.cc-nav[aria-current=page]")).toContainText(
        title,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        await page
          .locator(".cc-sidebar")
          .evaluate(el => el.getBoundingClientRect().width),
      ).toBe(248);
      expect(
        await page
          .locator(".cc-topbar")
          .evaluate(el => el.getBoundingClientRect().height),
      ).toBe(64);
      await page.screenshot({
        animations: "disabled",
        path: `tmp/m0-${route.replaceAll("/", "-")}-${width}.png`,
      });
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press("g");
  await page.keyboard.press("l");
  await expect(page).toHaveURL(/\/library$/);
  await page.keyboard.press("g");
  await page.keyboard.press("p");
  await expect(page).toHaveURL(/\/people$/);
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toContainText("Keyboard shortcuts");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await helper.goto("/styleguide");
  await expect(page.getByText("Built for the conversation.")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator("#name-default").fill("gl");
  await expect(page).toHaveURL(/\/styleguide$/);
  await page.getByRole("button", { name: "Open drawer", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Use-case drawer");
  await page.screenshot({
    animations: "disabled",
    path: "tmp/m0-styleguide-drawer-1440.png",
  });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Open modal", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("New client");
  await page.screenshot({
    animations: "disabled",
    path: "tmp/m0-styleguide-modal-1440.png",
  });
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Open confirm dialog", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Reset", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: "tmp/m0-styleguide-confirm-1440.png",
  });
  await page.keyboard.press("Escape");
  await page.getByLabel("Tools", { exact: true }).fill("xe");
  await expect(page.getByRole("option", { name: "Xero" })).toBeVisible();
  await page.getByLabel("Tools", { exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Remove Xero" })).toBeVisible();
  await page.getByLabel("Tools", { exact: true }).press("Escape");
  await page.locator("h1").first().click();
  await page.locator(".cc-content").evaluate(el => {
    el.style.overflow = "visible";
    el.style.flex = "none";
  });
  await page.locator(".cc-workspace").evaluate(el => {
    el.style.overflow = "visible";
  });
  await page.locator(".cc-shell").evaluate(el => {
    el.style.height = "auto";
    el.style.overflow = "visible";
  });
  await page.screenshot({
    animations: "disabled",
    path: "tmp/m0-styleguide-full-1440.png",
    fullPage: true,
  });
  // Reload waits for the background reset, proving the persisted seed instead of a local optimistic copy.
  await helper.goto("/clients");
  await expect(
    page.getByRole("heading", {
      name: "Northbeam Furniture",
      level: 3,
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Northbeam Furniture",
      level: 3,
      exact: true,
    }),
  ).toBeVisible();
  expect(await page.locator(".cc-card h3").count()).toBe(1);
  const jwt = await page.evaluate(
    () =>
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("__convexAuthJWT"),
      )?.[1],
  );
  expect(jwt).toBeTruthy();
  const db = new ConvexHttpClient(process.env.VITE_CONVEX_URL!);
  db.setAuth(jwt!);
  const anonymous = new ConvexHttpClient(process.env.VITE_CONVEX_URL!);
  await expect(anonymous.query(api.workspace.load, {})).rejects.toThrow(
    "Not authenticated",
  );
  let data = await db.query(api.workspace.load, {});
  expect(data.clients).toHaveLength(1);
  expect(data.clients[0].stageId).toBe(8);
  expect(data.clients[0].stageConfirmed).toBe(true);
  await db.mutation(api.workspace.deleteClient, { id: "northbeam" });
  await page.reload();
  await expect(page.getByText("No clients yet", { exact: true })).toBeVisible();
  data = await db.query(api.workspace.load, {});
  expect(data.seeded).toBe(true);
  expect(data.clients).toHaveLength(0);
  await db.mutation(api.workspace.seed, {});
  expect((await db.query(api.workspace.load, {})).clients).toHaveLength(0);
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page).toHaveURL(/\/clients\/northbeam\/live/);
  await expect
    .poll(async () => (await db.query(api.workspace.load, {})).clients.length)
    .toBe(1);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Live call", level: 1, exact: true }),
  ).toBeVisible();
  const cssFile = readdirSync("dist/assets").find(file =>
    file.endsWith(".css"),
  )!;
  const css = readFileSync(`dist/assets/${cssFile}`, "utf8");
  const snapshot = (await page.content())
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(
      /<link\b[^>]*href="\/assets\/[^"]+\.css"[^>]*>/g,
      `<style>${css}</style>`,
    );
  await Bun.write("tmp/m0-app-snapshot.html", snapshot);
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(
    page.getByText(
      "Call Companion is built for a laptop screen. Make the window wider.",
    ),
  ).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: "tmp/m0-narrow-notice.png",
  });
  const signedOut = await helper.browser.newContext();
  const visitor = await signedOut.newPage();
  await visitor.goto(new URL("/clients", page.url()).href);
  await expect(visitor).toHaveURL(/\/login/);
  await expect(
    visitor.getByText("Sign in with Viktor", { exact: true }),
  ).toBeVisible();
  await visitor.setViewportSize({ width: 1440, height: 900 });
  await visitor.screenshot({
    animations: "disabled",
    path: "tmp/m0-signed-out-1440.png",
  });
  await signedOut.close();
  expect(errors).toEqual([]);
  console.log(
    "M0: 12 route/viewport checks, shortcuts, dialogs, combobox, persistent reset, narrow notice and signed-out guard passed.",
  );
}).catch(() => process.exit(1));
