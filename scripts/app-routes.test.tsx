import { describe, expect, it, mock } from "bun:test";
import { spawnSync } from "node:child_process";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { appHttpRouter } from "../convex/appHttpGuard";

describe("the app's own web routes", () => {
  const handler = (() => new Response("ok")) as never;

  it("adds a route outside sign-in as asked", () => {
    const route = mock(() => {});
    appHttpRouter({ route }).route({
      path: "/hooks/stripe",
      method: "POST",
      handler,
    });
    expect(route).toHaveBeenCalledTimes(1);
  });

  it.each([
    "/api/auth",
    "/api/auth/callback/viktor",
    "/.well-known/jwks.json",
  ])("refuses %s, which sign-in serves", path => {
    const route = mock(() => {});
    expect(() =>
      appHttpRouter({ route }).route({ path, method: "GET", handler }),
    ).toThrow("belongs to sign-in");
    expect(route).not.toHaveBeenCalled();
  });

  it("refuses a prefix over sign-in", () => {
    const route = mock(() => {});
    expect(() =>
      appHttpRouter({ route }).route({
        pathPrefix: "/api/auth/",
        method: "GET",
        handler,
      }),
    ).toThrow("belongs to sign-in");
  });

  it("keeps a lookalike path outside sign-in", () => {
    const route = mock(() => {});
    appHttpRouter({ route }).route({
      path: "/api/authors",
      method: "GET",
      handler,
    });
    expect(route).toHaveBeenCalledTimes(1);
  });
});

describe("the app's own page list", () => {
  it("renders an app page through the fragment the managed routes take", () => {
    const pages = () => (
      <>
        <Route path="/board" element={<p>board</p>} />
        <Route path="/reports" element={<p>reports</p>} />
      </>
    );
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/reports"]}>
        <Routes>
          <Route path="/login" element={<p>login</p>} />
          {pages()}
        </Routes>
      </MemoryRouter>,
    );
    expect(html).toBe("<p>reports</p>");
  });
});

describe("an installed app's page exports", () => {
  it("keeps the inherited records route when the app replaces the pages barrel", () => {
    const result = spawnSync(
      process.execPath,
      [
        "--eval",
        `
          import { mock } from "bun:test";
          mock.module("./src/pages", () => ({
            DashboardPage: () => null,
            LandingPage: () => null,
            SettingsPage: () => null,
          }));
          const { signedInAppRoutes } = await import("./src/appRoutes");
          const { RecordsPage } = await import("./src/pages/RecordsPage");
          const route = signedInAppRoutes().props.children.find(
            route => route.props.path === "/records",
          );
          if (route?.props.element.type !== RecordsPage) {
            throw new Error("The records route must render its own page");
          }
        `,
      ],
      { cwd: new URL("..", import.meta.url), encoding: "utf8" },
    );
    expect({
      status: result.status,
      output: result.stdout + result.stderr,
    }).toEqual({
      status: 0,
      output: "",
    });
  });
});
