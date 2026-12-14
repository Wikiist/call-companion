import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";

test("an app's custom button recipe does not gain its primary recipe or nowrap", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--eval",
      `
        import { mock } from "bun:test";
        import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        mock.module("./src/components/controlStyles", () => ({
          controlStyles: { primaryButton: "app-primary whitespace-nowrap" },
        }));
        const { Button } = await import("./src/ui/button");
        const html = renderToStaticMarkup(
          createElement(Button, { className: "custom-surface" }, "A multiline surface"),
        );
        if (!html.includes("custom-surface") || /app-primary|whitespace-nowrap/.test(html)) {
          throw new Error("The app's primary recipe leaked into the default Button");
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
