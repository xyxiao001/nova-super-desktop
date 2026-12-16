import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CALENDAR_ALMANAC_KEY,
  DEFAULT_SETTINGS,
  readNovaSettings,
  saveNovaSettings,
  readCalendarAlmanacEnabled,
  saveCalendarAlmanacEnabled,
} from "../../app/novaSettings";

afterEach(() => vi.unstubAllGlobals());

describe("nova settings", () => {
  it("keeps only the selected desktop system and the shared display and audio settings", () => {
    let saved = JSON.stringify({ desktopLook: "retro", desktopStyle: "future", wallpaper: "grove", theme: "dark", sound: false, volume: .2 });
    vi.stubGlobal("window", { dispatchEvent: vi.fn() });
    vi.stubGlobal("localStorage", {
      getItem: () => saved,
      setItem: (_key: string, value: string) => { saved = value; },
    });
    const shared = { theme: "dark", sound: false, volume: .2 };
    expect(readNovaSettings()).toEqual({ ...shared, desktopSystem: "nova" });
    for (const desktopSystem of ["macos", "windows", "nova"] as const) {
      saveNovaSettings({ ...readNovaSettings(), desktopSystem });
      expect(readNovaSettings()).toEqual({ ...shared, desktopSystem });
      expect(JSON.parse(saved)).toEqual({ ...shared, desktopSystem });
    }
  });

  it("starts on NOVA with the system display mode", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: () => null });
    expect(readNovaSettings()).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toMatchObject({ desktopSystem:"nova", theme:"system" });
  });

  it("keeps the calendar almanac disabled until the user enables it", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: () => null });

    expect(readCalendarAlmanacEnabled()).toBe(false);
  });

  it("restores the saved calendar almanac choice", () => {
    let saved: string | null = null;
    vi.stubGlobal("localStorage", {
      getItem: () => saved,
      setItem: (_key: string, value: string) => { saved = value; },
    });
    vi.stubGlobal("window", {});

    saveCalendarAlmanacEnabled(true);

    expect(saved).toBe("true");
    expect(readCalendarAlmanacEnabled()).toBe(true);
    expect(CALENDAR_ALMANAC_KEY).toBe("nova-calendar-almanac-enabled");
  });
});
