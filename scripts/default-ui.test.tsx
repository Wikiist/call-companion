import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { controlStyles } from "../src/components/controlStyles";
import {
  Button,
  Input,
  PageHeader,
  SettingsRow,
  Stat,
  StatusTag,
  Switch,
  SwitchThumb,
  Table,
  TableCell,
  TableHead,
  TableRow,
} from "../src/ui";

describe("default Space components", () => {
  it("keeps native button props and a secondary override", () => {
    const html = renderToStaticMarkup(
      <Button type="submit" disabled className={controlStyles.secondaryButton}>
        Save
      </Button>,
    );
    expect(html).toContain('type="submit"');
    expect(html).toContain('disabled=""');
    expect(html).toContain(controlStyles.secondaryButton);
  });

  it.each([
    controlStyles.secondaryButton,
    controlStyles.outlineButton,
    controlStyles.quietButton,
    controlStyles.destructiveButton,
  ])("keeps an explicit button variant out of the primary hover state", className => {
    const html = renderToStaticMarkup(
      <Button className={className}>Action</Button>,
    );
    expect(html).toContain(className);
    expect(html).not.toContain("space-button-primary");
  });

  it("keeps field validation and an accessible label association", () => {
    const html = renderToStaticMarkup(
      <Input id="name" required aria-invalid="true" aria-describedby="error" />,
    );
    expect(html).toContain('id="name"');
    expect(html).toContain('required=""');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="error"');
  });

  it("keeps Base UI checked and disabled states with callback classes", () => {
    const html = renderToStaticMarkup(
      <Switch
        defaultChecked
        disabled
        aria-label="Notifications"
        className={state => (state.checked ? "checked-custom" : "off-custom")}
      >
        <SwitchThumb />
      </Switch>,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("data-disabled");
    expect(html).toContain("checked-custom");
  });

  it("gives a wide table a named keyboard-reachable region and scoped headers", () => {
    const html = renderToStaticMarkup(
      <Table label="Records">
        <thead>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </thead>
        <tbody>
          <TableRow aria-selected="true">
            <TableCell>Example</TableCell>
          </TableRow>
        </tbody>
      </Table>,
    );
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Records"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('scope="col"');
    expect(html).toContain('aria-selected="true"');
  });

  it("composes optional header, metric and preference content without hiding it", () => {
    const html = renderToStaticMarkup(
      <>
        <PageHeader title="Overview" actions={<Button>New record</Button>} />
        <Stat label="Open" value={24} delta="↑ 4" caption="This week" />
        <SettingsRow title="Updates" description="Daily summary">
          <StatusTag>Enabled</StatusTag>
        </SettingsRow>
      </>,
    );
    expect(html).toContain("<h1>Overview</h1>");
    expect(html).toContain("New record");
    expect(html.indexOf("Open")).toBeLessThan(html.indexOf("24"));
    expect(html.indexOf("24")).toBeLessThan(html.indexOf("↑ 4"));
    expect(html.indexOf("↑ 4")).toBeLessThan(html.indexOf("This week"));
    expect(html).toContain("Daily summary");
    expect(html).toContain("Enabled");
  });
});
