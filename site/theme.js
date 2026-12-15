// Two-state color-scheme toggle with system-preference default
// Matches imthor/blog (The Octopus Mind) theme behavior.
(function () {
  const THEME_KEY = "theme";
  const LIGHT = "light";
  const DARK = "dark";
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  let inMemoryScheme = null;

  function getSystemScheme() {
    return darkQuery.matches ? DARK : LIGHT;
  }

  function getStoredScheme() {
    try {
      const val = localStorage.getItem(THEME_KEY);
      return val === LIGHT || val === DARK ? val : null;
    } catch {
      return inMemoryScheme;
    }
  }

  function saveScheme(scheme) {
    inMemoryScheme = scheme;
    try {
      if (scheme) localStorage.setItem(THEME_KEY, scheme);
      else localStorage.removeItem(THEME_KEY);
    } catch {
      // The in-memory preference still applies for this page.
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

    for (const link of document.querySelectorAll('a[href^="https://blog.justi.in/"]')) {
      if (!link.hash || /^#theme=(light|dark|system)$/.test(link.hash)) {
        link.hash = `theme=${stored ?? "system"}`;
      }
    }
  }

  function toggleScheme() {
    const current = getResolvedScheme();
    const target = current === DARK ? LIGHT : DARK;
    saveScheme(target === getSystemScheme() ? null : target);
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

  const incoming = location.hash.match(/^#theme=(light|dark|system)$/)?.[1];
  if (incoming) {
    saveScheme(incoming === "system" ? null : incoming);
    history.replaceState(history.state, "", location.pathname + location.search);
  }

  if (document.readyState === "loading") {
    reflectPreference();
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
