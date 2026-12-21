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

  // Holographic card pointer physics (inspired by vgpu.sh/examples/holographic-card)
  function initHolographicCards() {
    const selector = ".app-card, .cta-box, .feature, .section-box, .policy-card";
    const elements = Array.from(document.querySelectorAll(selector));
    if (!elements.length) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cards = elements.map((el) => {
      el.setAttribute("data-holo-ready", "true");
      return {
        el,
        hover: 0,
        targetHover: 0,
        rx: 0,
        ry: 0,
        targetRx: 0,
        targetRy: 0,
        x: 0.5,
        y: 0.5,
        targetX: 0.5,
        targetY: 0.5,
        active: false,
      };
    });

    let rafId = 0;
    let lastTime = 0;

    function startLoop() {
      if (rafId) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    function updateFromPointer(clientX, clientY) {
      const reduced = motionQuery.matches;
      let anyActive = false;

      for (const card of cards) {
        const rect = card.el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          card.targetHover = 0;
          card.targetRx = 0;
          card.targetRy = 0;
          continue;
        }

        const relX = (clientX - rect.left) / rect.width;
        const relY = (clientY - rect.top) / rect.height;
        const dx = Math.max(0, rect.left - clientX, clientX - rect.right);
        const dy = Math.max(0, rect.top - clientY, clientY - rect.bottom);
        const dist = Math.hypot(dx, dy);
        const approach = Math.min(160, Math.max(72, Math.min(rect.width, rect.height) * 0.55));
        const proximity = Math.max(0, 1 - dist / approach);
        const smooth = proximity * proximity * (3 - 2 * proximity);

        card.targetHover = smooth;

        if (smooth > 0.001) {
          anyActive = true;
          card.targetX = Math.max(-0.25, Math.min(1.25, relX));
          card.targetY = Math.max(-0.25, Math.min(1.25, relY));
          if (reduced) {
            card.targetRx = 0;
            card.targetRy = 0;
          } else {
            const normX = Math.max(-1, Math.min(1, (relX - 0.5) * 2));
            const normY = Math.max(-1, Math.min(1, (relY - 0.5) * 2));
            const maxTilt = rect.width < 420 ? 3.2 : 1.5;
            card.targetRx = normX * maxTilt * smooth;
            card.targetRy = -normY * maxTilt * smooth;
          }
        } else {
          card.targetRx = 0;
          card.targetRy = 0;
        }
      }

      if (anyActive || cards.some((c) => c.hover > 0.001)) {
        startLoop();
      }
    }

    function clearPointer() {
      let needsSettle = false;
      for (const card of cards) {
        card.targetHover = 0;
        card.targetRx = 0;
        card.targetRy = 0;
        if (card.hover > 0.001 || Math.abs(card.rx) > 0.001 || Math.abs(card.ry) > 0.001) {
          needsSettle = true;
        }
      }
      if (needsSettle) startLoop();
    }

    function tick(now) {
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const reduced = motionQuery.matches;
      const blend = reduced ? 1 : 1 - Math.exp(-10 * dt);
      let keepRunning = false;

      for (const card of cards) {
        const dHover = card.targetHover - card.hover;
        const dRx = card.targetRx - card.rx;
        const dRy = card.targetRy - card.ry;
        const dX = card.targetX - card.x;
        const dY = card.targetY - card.y;

        if (
          Math.abs(dHover) < 0.001 &&
          Math.abs(dRx) < 0.005 &&
          Math.abs(dRy) < 0.005 &&
          Math.abs(dX) < 0.001 &&
          Math.abs(dY) < 0.001
        ) {
          card.hover = card.targetHover;
          card.rx = card.targetRx;
          card.ry = card.targetRy;
          card.x = card.targetX;
          card.y = card.targetY;
        } else {
          card.hover += dHover * blend;
          card.rx += dRx * blend;
          card.ry += dRy * blend;
          if (card.targetHover > 0.001) {
            card.x += dX * blend;
            card.y += dY * blend;
          }
          keepRunning = true;
        }

        const isActive = card.hover > 0.002;
        if (isActive !== card.active) {
          card.active = isActive;
          if (isActive) {
            card.el.setAttribute("data-holo-active", "true");
          } else {
            card.el.removeAttribute("data-holo-active");
          }
        }

        const style = card.el.style;
        style.setProperty("--holo-hover", card.hover.toFixed(4));
        style.setProperty("--holo-x", `${(card.x * 100).toFixed(2)}%`);
        style.setProperty("--holo-y", `${(card.y * 100).toFixed(2)}%`);
        style.setProperty("--holo-bg-x", `${(50 + (card.x - 0.5) * 42).toFixed(2)}%`);
        style.setProperty("--holo-bg-y", `${(50 + (card.y - 0.5) * 42).toFixed(2)}%`);
        style.setProperty("--holo-angle", `${(122 + (card.x - 0.5) * 28 - (card.y - 0.5) * 18).toFixed(1)}deg`);
        style.setProperty("--holo-rx", `${card.rx.toFixed(3)}deg`);
        style.setProperty("--holo-ry", `${card.ry.toFixed(3)}deg`);
      }

      if (keepRunning) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    }

    window.addEventListener(
      "pointermove",
      (e) => {
        if (!e.isPrimary) return;
        updateFromPointer(e.clientX, e.clientY);
      },
      { passive: true }
    );
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (!e.isPrimary) return;
        updateFromPointer(e.clientX, e.clientY);
      },
      { passive: true }
    );
    document.addEventListener("pointerleave", clearPointer);
    window.addEventListener("blur", clearPointer);
    window.addEventListener("pointercancel", clearPointer);
    window.addEventListener(
      "pointerup",
      (e) => {
        if (e.pointerType !== "mouse") clearPointer();
      },
      { passive: true }
    );
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHolographicCards);
  } else {
    initHolographicCards();
  }
})();
