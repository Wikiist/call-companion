import { readdirSync, readFileSync } from "node:fs";
import { expect } from "@playwright/test";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { useCases } from "../src/cc/seed";
import { runTest } from "./auth";

runTest("M1 Library", async helper => {
  const { page } = helper;
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await helper.goto("/library");
  await page.getByRole("button", { name: "Reset demo", exact: true }).click();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await page.getByRole("link", { name: "Library", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "26 of 33" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(3100);
  const shoot = async (name: string) =>
    page.screenshot({ path: `tmp/m1-${name}.png`, animations: "disabled" });
  const noOverflow = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 800 });
    await page.getByRole("button", { name: "All stages", exact: true }).click();
    await expect(page.locator(".cc-use-case")).toHaveCount(33);
    await noOverflow();
    if (width === 1280) {
      await page.getByRole("button", { name: "+3 more" }).click();
      await page
        .getByRole("menuitem", { name: "Engineering", exact: true })
        .click();
      await expect(page.locator(".cc-use-case")).toHaveCount(
        useCases.filter(c => c.teams.includes("engineering")).length,
      );
      await page
        .getByRole("button", { name: "Clear filters", exact: true })
        .click();
    }
    await shoot(`all-${width}`);
    expect(
      await page
        .locator(".cc-use-case h3")
        .first()
        .evaluate(e => getComputedStyle(e).fontSize),
    ).toBe("16px");
    const stage8 = page
      .getByRole("group", { name: "Filter by stage" })
      .getByRole("button")
      .nth(8);
    await stage8.click();
    await expect(page.locator(".cc-use-case")).toHaveCount(26);
    expect(
      await page
        .locator(".cc-use-case")
        .evaluateAll(els => els.map(e => e.getAttribute("aria-label"))),
    ).toEqual(
      useCases.filter(c => c.stages.includes(8)).map(c => `Open ${c.title}`),
    );
    await shoot(`stage8-${width}`);
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    await page.keyboard.press("/");
    await expect(
      page.getByRole("textbox", { name: "Search use cases" }),
    ).toBeFocused();
    await page.getByRole("textbox", { name: "Search use cases" }).fill("xero");
    await expect(page.locator(".cc-use-case")).toHaveCount(
      useCases.filter(c =>
        [c.title, c.summary, c.proof.customer, ...c.tools]
          .join(" ")
          .toLowerCase()
          .includes("xero"),
      ).length,
    );
    await shoot(`xero-${width}`);
    await page
      .getByRole("textbox", { name: "Search use cases" })
      .fill("nonexistentzzzz");
    await expect(
      page.getByRole("heading", { name: "No use cases match these filters" }),
    ).toBeVisible();
    await shoot(`empty-${width}`);
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .first()
      .click();
    const team = page.getByRole("group", { name: "Filter by team" });
    await team.getByRole("button", { name: "Sales", exact: true }).click();
    await team.getByRole("button", { name: "Finance", exact: true }).click();
    const combo = page.getByRole("combobox");
    await combo.fill("Xero");
    await combo.press("Enter");
    await combo.press("Escape");
    expect(await page.locator(".cc-use-case").count()).toBe(
      useCases.filter(
        c =>
          c.teams.some(t => ["sales", "finance"].includes(t)) &&
          c.tools.includes("xero"),
      ).length,
    );
    await combo.fill("");
    await combo.press("Backspace");
    expect(await page.locator(".cc-combo .cc-chip").count()).toBe(0);
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .click();
    await page
      .getByRole("button", { name: `Open ${useCases[0].title}`, exact: true })
      .click();
    await expect(page).toHaveURL(/\/library\/live-revenue-board$/);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.waitForTimeout(230);
    await page.mouse.move(300, 80);
    await page.getByRole("dialog").getByRole("heading").first().click();
    await shoot(`drawer-${width}`);
    expect(
      await page
        .getByRole("dialog")
        .evaluate(el => el.getBoundingClientRect().width),
    ).toBe(560);
    const source = page.getByRole("link", { name: "Read on viktor.com" });
    expect(await source.getAttribute("href")).toBe(useCases[0].proof.url);
    expect(await source.getAttribute("target")).toBe("_blank");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(/\/library$/);
    await noOverflow();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  // Direct URL and all source URLs/idea truth rules are checked against the fixed assets.
  for (const item of useCases) {
    await helper.goto(`/library/${item.id}`);
    const d = page.getByRole("dialog");
    await expect(
      d.getByRole("heading", { name: item.title, exact: true }),
    ).toBeVisible();
    if (item.proof.type === "consultant-idea") {
      await expect(
        d.getByText(
          "No public proof yet. A consultant idea to test with the client.",
        ),
      ).toBeVisible();
      expect(await d.getByRole("link").count()).toBe(0);
    } else {
      expect(
        await d
          .getByRole("link", { name: "Read on viktor.com" })
          .getAttribute("href"),
      ).toBe(item.proof.url);
      if (item.proof.stat)
        await expect(
          d.getByText(item.proof.stat, { exact: true }),
        ).toBeVisible();
    }
  }
  await helper.goto("/library/supplier-follow-ups");
  await page.waitForTimeout(230);
  await page.getByRole("dialog").getByRole("heading").first().click();
  await page.mouse.move(300, 80);
  await shoot("idea-1440");
  await page
    .getByRole("button", { name: "Pin for Northbeam Furniture" })
    .click();
  await expect(
    page.getByText("Pinned to Northbeam's work board", { exact: true }),
  ).toBeVisible();
  const jwt = await page.evaluate(
    () =>
      Object.entries(localStorage).find(([key]) =>
        key.startsWith("__convexAuthJWT"),
      )?.[1],
  );
  const db = new ConvexHttpClient(process.env.VITE_CONVEX_URL!);
  db.setAuth(jwt!);
  await expect
    .poll(
      async () => (await db.query(api.workspace.load, {})).suggestions.length,
    )
    .toBe(1);
  let data = await db.query(api.workspace.load, {});
  expect(data.suggestions[0].sessionId).toBe(null);
  expect(data.suggestions[0].status).toBe("pinned");
  expect(data.suggestions[0].evidence).toEqual([]);
  await page
    .getByRole("button", { name: "Pin for Northbeam Furniture" })
    .click();
  await page.reload();
  await expect(page.getByRole("dialog")).toBeVisible();
  data = await db.query(api.workspace.load, {});
  expect(data.suggestions).toHaveLength(1);
  expect(await page.locator(".cc-board-count").count()).toBe(0);
  const anonymous = new ConvexHttpClient(process.env.VITE_CONVEX_URL!);
  await expect(
    anonymous.mutation(api.workspace.pinFromLibrary, {
      clientId: "northbeam",
      useCaseId: "supplier-follow-ups",
      id: "invalid",
    }),
  ).rejects.toThrow("Not authenticated");
  await page.keyboard.press("Escape");
  await helper.goto("/styleguide");
  await expect(
    page.getByRole("heading", { name: "Library / M1 components" }),
  ).toBeVisible();
  await shoot("styleguide-1440");
  // Genuine reusable loading/error components rendered in the component lab, not a simulated network screenshot.
  await page
    .locator('[aria-label="Loading use cases"]')
    .scrollIntoViewIfNeeded();
  await shoot("loading-1440");
  await page
    .getByRole("heading", { name: "Couldn't load the library" })
    .scrollIntoViewIfNeeded();
  await shoot("error-1440");
  await page.setViewportSize({ width: 1280, height: 800 });
  await noOverflow();
  await helper.goto("/library");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "All stages", exact: true }).click();
  // Copy via a real button and inspect clipboard with a stub only at the browser API boundary.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as any).__copied = text;
        },
      },
    }),
  );
  await page.getByRole("button", { name: "Copy library link" }).click();
  expect(await page.evaluate(() => (window as any).__copied)).toBe(
    new URL("/library", page.url()).href,
  );
  await page
    .getByRole("button", { name: `Open ${useCases[0].title}`, exact: true })
    .click();
  await page.getByRole("button", { name: "Copy draft" }).first().click();
  expect(await page.evaluate(() => (window as any).__copied)).toBe(
    useCases[0].drafts.viktorPrompt,
  );
  await expect(page.getByRole("dialog").locator("code").first()).toBeVisible();
  await page.keyboard.press("Escape");
  const css = readFileSync(
    `dist/assets/${readdirSync("dist/assets").find(f => f.endsWith(".css"))}`,
    "utf8",
  );
  const snapshot = (await page.content())
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
    .replace(
      /<link\b[^>]*href="\/assets\/[^"]+\.css"[^>]*>/g,
      `<style>${css}</style>`,
    );
  await Bun.write("tmp/m1-app-snapshot.html", snapshot);
  expect(errors).toEqual([]);
  console.log(
    "M1 acceptance: 33 cards; 26 stage 8; Xero; AND/OR filters; 33 exact sources/idea rules; drawer/URL/Esc; pin persisted/idempotent/authenticated; badge excludes pinned; keyboard search; clipboard; both desktop sizes passed.",
  );
}).catch(() => process.exit(1));
