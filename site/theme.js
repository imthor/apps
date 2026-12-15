// Two-state color-scheme toggle with system-preference default
// Matches imthor/blog (The Octopus Mind) theme behavior.
(function () {
  const THEME_KEY = "theme";
  const LIGHT = "light";
  const DARK = "dark";
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function getSystemScheme() {
    return darkQuery.matches ? DARK : LIGHT;
  }

  function getStoredScheme() {
    try {
      const val = localStorage.getItem(THEME_KEY);
      return val === LIGHT || val === DARK ? val : null;
    } catch {
      return null;
    }
  }

  function getResolvedScheme() {
    return getStoredScheme() ?? getSystemScheme();
  }

  function reflectPreference() {
    const stored = getStoredScheme();
    const resolved = stored ?? getSystemScheme();

    document.documentElement.setAttribute("data-theme", resolved);

    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.setAttribute("content", stored ?? "light dark");
    }

    const themeBtn = document.querySelector("#theme-btn");
    if (themeBtn) {
      const nextLabel =
        resolved === DARK ? "Switch to light mode" : "Switch to dark mode";
      themeBtn.setAttribute("aria-label", nextLabel);
      themeBtn.setAttribute("title", nextLabel);
    }

    if (document.body) {
      const bgColor = window.getComputedStyle(document.body).backgroundColor;
      const themeColorMeta = document.querySelector('meta[name="theme-color"]');
      if (themeColorMeta && bgColor) {
        themeColorMeta.setAttribute("content", bgColor);
      }
    }
  }

  function toggleScheme() {
    const current = getResolvedScheme();
    const target = current === DARK ? LIGHT : DARK;
    const system = getSystemScheme();

    try {
      if (target !== system) {
        localStorage.setItem(THEME_KEY, target);
      } else {
        localStorage.removeItem(THEME_KEY);
      }
    } catch {
      document.documentElement.setAttribute("data-theme", target);
      const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
      if (colorSchemeMeta) {
        colorSchemeMeta.setAttribute("content", target);
      }
      return;
    }

    reflectPreference();
  }

  function init() {
    reflectPreference();
    const btn = document.querySelector("#theme-btn");
    if (btn && btn.getAttribute("data-theme-bound") !== "true") {
      btn.setAttribute("data-theme-bound", "true");
      btn.addEventListener("click", toggleScheme);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  darkQuery.addEventListener("change", () => {
    if (!getStoredScheme()) {
      reflectPreference();
    }
  });

  window.addEventListener("storage", (e) => {
    if (e.key === THEME_KEY || e.key === null) {
      reflectPreference();
    }
  });
})();
