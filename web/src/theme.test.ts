import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { THEME_EVENT, currentTheme, initTheme, toggleTheme } from "./theme";

const store = new Map<string, string>();

function osPrefers(dark: boolean): void {
  vi.stubGlobal("matchMedia", () => ({ matches: dark, addEventListener: () => {} }));
}

beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe("theme", () => {
  it("follows the OS until the reader chooses", () => {
    osPrefers(true);
    initTheme();
    expect(currentTheme()).toBe("dark");
  });

  it("remembers the reader's choice over the OS", () => {
    osPrefers(true);
    initTheme();
    expect(toggleTheme()).toBe("light");
    initTheme();
    expect(currentTheme()).toBe("light");
  });

  it("announces a change for the canvas, which cannot read CSS variables", () => {
    osPrefers(false);
    initTheme();
    const heard = vi.fn();
    window.addEventListener(THEME_EVENT, heard);
    toggleTheme();
    window.removeEventListener(THEME_EVENT, heard);
    expect(heard).toHaveBeenCalledOnce();
  });

  it("still switches when storage is blocked", () => {
    osPrefers(false);
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    initTheme();
    expect(toggleTheme()).toBe("dark");
  });
});
