import { readFile } from "node:fs/promises";
import { jsx } from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { REGISTERED_APPS } from "../../src/platform/apps/appRegistry";
import AppIcon from "../../src/shell/AppIcon";
import DesktopThemePicker, { DESKTOP_SYSTEMS } from "../../src/shell/DesktopThemePicker";
import { DesktopAppearanceContext } from "../../src/shell/desktopAppearance";

describe("desktop systems", () => {
  it("exposes exactly three mutually exclusive systems", () => {
    expect(DESKTOP_SYSTEMS.map(({id}) => id)).toEqual(["macos", "windows", "nova"]);
    for (const {id} of DESKTOP_SYSTEMS) {
      const html = renderToStaticMarkup(jsx(DesktopThemePicker, {value:id, onChange:vi.fn()}));
      expect(html.match(/<button/g)).toHaveLength(3);
      expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
      expect(html).toContain(`aria-pressed="true"><span class="system-preview preview-${id}`);
    }
  });

  it.each(REGISTERED_APPS)("defines app-specific controls for $id on each desktop", async ({ id }) => {
    const css = await readFile(new URL(`../../src/apps/${id}/${id}.css`, import.meta.url), "utf8");
    for (const system of DESKTOP_SYSTEMS) expect(css).toContain(`.os-${system.id} `);
  });

  it.each(DESKTOP_SYSTEMS)("renders the $label icon set for every application", ({id}) => {
    for (const app of REGISTERED_APPS) {
      const html = renderToStaticMarkup(jsx(DesktopAppearanceContext.Provider, {
        value: {system:id, dark:false}, children:jsx(AppIcon,{name:app.id}),
      }));
      expect(html).toContain(`icon-${app.id}`);
      expect(html.includes("mac-app-icon")).toBe(id === "macos");
      expect(html.includes("orbit-icon")).toBe(id === "nova");
      expect(html).toContain("<svg");
    }
  });
});
