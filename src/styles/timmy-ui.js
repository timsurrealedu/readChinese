/* Timmy's Touch v5.3.0: Turnkey Physical UX Runtime (timmy-ui.js)
   Auto-upgrades pages, routes, tabs/docks, sliders, dropdowns, modals, checklists, details,
   theme switches, and toasts with spring choreography and zero extra dependencies. */
(() => {
  const root = document.documentElement;
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const NAME_PREFIX = "timmy-nav:";
  const THEME_KEY = "timmy-theme";
  const CUSTOM_KEY = "timmy-custom-seeds";
  const DIR_KEY = "timmy-nav-dir";
  const TS_KEY = "timmy-nav-ts";

  const PAGE_EXIT_MS = 130;
  const PAGE_ENTER_MS = 320;
  const PANEL_OUT_MS = 125;
  const PANEL_IN_MS = 310;
  const PANEL_IN_DELAY_MS = 45;
  const SINGLE_OUT_MS = 95;
  const DIALOG_EXIT_MS = 215;

  const selectValueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  const selectIndexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex");
  const rangeValueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const showModalProto = HTMLDialogElement.prototype.showModal;
  const closeDialogProto = HTMLDialogElement.prototype.close;

  let leaving = false;
  let enterTimer = 0;
  let activeSwap = null;
  let progressEl = null;
  let progressDoneTimer = 0;
  let activeSelectInstance = null;
  let selectUid = 0;
  let observer = null;

  const CHEVRON_SVG =
    '<svg class="timmy-dropdown-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6.75 9.75 12 14.5 17.25 9.75"/>' +
    "</svg>";

  const CHECK_SVG =
    '<svg class="timmy-dropdown-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="8.25" fill="currentColor" fill-opacity="0.18"/>' +
    '<path d="M8.75 12.25l2.25 2.25 4.5-4.75"/>' +
    "</svg>";

  function isReducedMotion() {
    return reducedMotionQuery.matches || root.classList.contains("timmy-no-transitions");
  }

  /* ------------------------------------------------------------------------
     State Continuity (Theme & Direction across HTML redirects)
     ------------------------------------------------------------------------ */
  function readStateStore() {
    const out = {};
    try {
      const t = sessionStorage.getItem(THEME_KEY);
      const c = sessionStorage.getItem(CUSTOM_KEY);
      const d = sessionStorage.getItem(DIR_KEY);
      const ts = sessionStorage.getItem(TS_KEY);
      if (t) out.theme = t;
      if (c) out.custom = JSON.parse(c);
      if (d) out.dir = d;
      if (ts) out.ts = Number(ts);
    } catch {
      // sessionStorage may be restricted
    }
    if (typeof window.name === "string" && window.name.startsWith(NAME_PREFIX)) {
      try {
        const parsed = JSON.parse(window.name.slice(NAME_PREFIX.length));
        if (!out.theme && parsed.theme) out.theme = parsed.theme;
        if (!out.custom && parsed.custom) out.custom = parsed.custom;
        if (!out.dir && parsed.dir) out.dir = parsed.dir;
        if (!out.ts && parsed.ts) out.ts = Number(parsed.ts);
      } catch {
        // ignore invalid window.name
      }
    }
    return out;
  }

  function writeStateStore(patch) {
    const next = { ...readStateStore(), ...patch };
    try {
      if (next.theme) sessionStorage.setItem(THEME_KEY, next.theme);
      if (next.custom) sessionStorage.setItem(CUSTOM_KEY, JSON.stringify(next.custom));
      else sessionStorage.removeItem(CUSTOM_KEY);
      if (next.dir) sessionStorage.setItem(DIR_KEY, next.dir);
      if (next.ts !== undefined) sessionStorage.setItem(TS_KEY, String(next.ts));
    } catch {
      // sessionStorage may be restricted
    }
    try {
      window.name = NAME_PREFIX + JSON.stringify(next);
    } catch {
      // ignore window.name write error
    }
  }

  function applySavedStateOnBoot() {
    const saved = readStateStore();
    if (saved.theme) {
      root.setAttribute("data-theme", saved.theme);
      if (saved.theme === "custom" && saved.custom) {
        const c = saved.custom;
        if (c.canvas) root.style.setProperty("--seed-canvas", c.canvas);
        if (c.ink) root.style.setProperty("--seed-ink", c.ink);
        if (c.accent) root.style.setProperty("--seed-accent", c.accent);
        if (c.accentInk) root.style.setProperty("--seed-accent-ink", c.accentInk);
        if (c.signal) root.style.setProperty("--seed-signal", c.signal);
        if (c.surfaceLift) root.style.setProperty("--seed-surface-lift", c.surfaceLift);
        if (c.colorScheme) root.style.colorScheme = c.colorScheme;
      }
    }
    const dir = saved.dir && saved.ts && Date.now() - saved.ts < 4000 ? saved.dir : "forward";
    root.dataset.navDir = dir;
    const bootHash = window.location.hash ? window.location.hash.slice(1) : "";
    if (bootHash && /^[a-z0-9_-]+$/i.test(bootHash)) {
      root.dataset.bootTab = bootHash;
    }
    const fromNav = Boolean(saved.ts && Date.now() - saved.ts < 4000) || Boolean(document.referrer);
    const willVt =
      (window.location.protocol === "http:" || window.location.protocol === "https:") &&
      "onpagereveal" in window;
    if (fromNav && !isReducedMotion() && !willVt && !root.classList.contains("is-page-entering")) {
      root.classList.add("is-page-entering");
    }
    return {
      dir,
      fromNav
    };
  }

  function saveThemeState() {
    const theme = root.getAttribute("data-theme") || "";
    const cs = root.style;
    let custom = null;
    if (theme === "custom") {
      custom = {
        canvas: cs.getPropertyValue("--seed-canvas").trim(),
        ink: cs.getPropertyValue("--seed-ink").trim(),
        accent: cs.getPropertyValue("--seed-accent").trim(),
        accentInk: cs.getPropertyValue("--seed-accent-ink").trim(),
        signal: cs.getPropertyValue("--seed-signal").trim(),
        surfaceLift: cs.getPropertyValue("--seed-surface-lift").trim(),
        colorScheme: cs.colorScheme || ""
      };
    }
    writeStateStore({ theme, custom });
  }

  /* ------------------------------------------------------------------------
     Page, Route, & Declarative View Choreography
     ------------------------------------------------------------------------ */
  function ensureProgressBar() {
    if (progressEl && progressEl.isConnected) return progressEl;
    if (!document.body) return null;
    let existing = document.querySelector(".timmy-nav-progress");
    if (!existing) {
      existing = document.createElement("div");
      existing.className = "timmy-nav-progress";
      existing.setAttribute("aria-hidden", "true");
      const bar = document.createElement("div");
      bar.className = "timmy-nav-progress-bar";
      existing.appendChild(bar);
      document.body.prepend(existing);
    }
    progressEl = existing;
    return progressEl;
  }

  function startProgress() {
    const el = ensureProgressBar();
    if (!el || isReducedMotion()) return;
    window.clearTimeout(progressDoneTimer);
    el.dataset.state = "idle";
    void el.offsetWidth;
    el.dataset.state = "loading";
  }

  function finishProgress() {
    const el = ensureProgressBar();
    if (!el || isReducedMotion()) return;
    window.clearTimeout(progressDoneTimer);
    el.dataset.state = "done";
    progressDoneTimer = window.setTimeout(() => {
      if (el.dataset.state === "done") el.dataset.state = "idle";
    }, 320);
  }

  function launchTrigger(triggerEl, dir = "forward", clearAfterMs = 0) {
    if (!triggerEl || !triggerEl.dataset) return;
    if (
      triggerEl.matches?.("[role='tab'], .timmy-pill-tab") ||
      triggerEl.closest?.(".has-sliding-pill, .timmy-pill-dock, .timmy-segmented, [role='tablist'], [data-timmy-dock]")
    ) {
      return;
    }
    triggerEl.dataset.navLaunching = "true";
    triggerEl.dataset.launchDir = dir;
    if (clearAfterMs > 0) {
      window.setTimeout(() => {
        delete triggerEl.dataset.navLaunching;
        delete triggerEl.dataset.launchDir;
      }, clearAfterMs);
    }
  }

  function resetTransientNavState() {
    leaving = false;
    root.classList.remove("is-page-leaving", "is-stage-leaving");
    document.querySelectorAll("[data-nav-launching]").forEach((el) => {
      delete el.dataset.navLaunching;
      delete el.dataset.launchDir;
    });
  }

  function playPageArrival(dir = "forward", forceRestart = false) {
    resetTransientNavState();
    if (isReducedMotion()) return;
    root.dataset.navDir = dir;
    window.clearTimeout(enterTimer);
    if (forceRestart || !root.classList.contains("is-page-entering")) {
      root.classList.remove("is-page-entering");
      void root.offsetWidth;
      root.classList.add("is-page-entering");
    }
    startProgress();
    requestAnimationFrame(() => finishProgress());
    enterTimer = window.setTimeout(() => {
      root.classList.remove("is-page-entering");
    }, PAGE_ENTER_MS);
  }

  function resolveHref(rawUrl) {
    try {
      return new URL(rawUrl, window.location.href);
    } catch {
      return null;
    }
  }

  function isCrossDocVtCapable(targetUrl) {
    if (!targetUrl) return false;
    const isHttp =
      (window.location.protocol === "http:" || window.location.protocol === "https:") &&
      targetUrl.origin === window.location.origin;
    return Boolean(
      isHttp &&
        "onpagereveal" in window &&
        typeof CSS !== "undefined" &&
        CSS.supports("view-transition-name", "timmy-stage")
    );
  }

  function go(url, opts = {}) {
    if (!url || leaving) return;
    const dir = opts.dir === "back" ? "back" : "forward";
    const trigger = opts.trigger || null;
    const targetUrl = resolveHref(url);
    const resolvedHref = targetUrl ? targetUrl.href : String(url);

    if (
      targetUrl &&
      targetUrl.origin === window.location.origin &&
      targetUrl.pathname === window.location.pathname &&
      targetUrl.search === window.location.search &&
      targetUrl.hash
    ) {
      const hashEl = document.getElementById(targetUrl.hash.slice(1));
      if (hashEl) {
        launchTrigger(trigger, dir, 240);
        hashEl.scrollIntoView({ behavior: isReducedMotion() ? "auto" : "smooth" });
        return;
      }
    }

    saveThemeState();
    writeStateStore({ dir, ts: Date.now() });
    root.dataset.navDir = dir;
    delete root.dataset.vtKind;
    launchTrigger(trigger, dir);
    startProgress();

    if (isReducedMotion()) {
      window.location.href = resolvedHref;
      return;
    }

    if (isCrossDocVtCapable(targetUrl)) {
      leaving = true;
      requestAnimationFrame(() => {
        window.location.href = resolvedHref;
      });
      return;
    }

    leaving = true;
    root.classList.remove("is-page-entering");
    root.classList.add("is-page-leaving");
    window.setTimeout(() => {
      window.location.href = resolvedHref;
    }, PAGE_EXIT_MS);
  }

  function resyncUnpositionedDocks(rootNode = document) {
    if (!rootNode) return;
    const sel = "[data-dock-upgraded='true'], .has-sliding-pill, .timmy-pill-dock, .timmy-segmented, [role='tablist'], [data-timmy-dock]";
    const targets = [];
    if (rootNode.matches?.(sel)) targets.push(rootNode);
    rootNode.querySelectorAll?.(sel).forEach((el) => targets.push(el));
    targets.forEach((dock) => {
      if (!dock._timmyDock) {
        bindDock(dock);
      } else if (dock._timmyDock.isUnpositioned?.()) {
        dock._timmyDock.move(false);
      }
    });
  }

  function cleanupSwapState(state) {
    if (!state) return;
    state.outAnim?.cancel();
    state.inAnim?.cancel();
    state.flipAnims?.forEach((a) => a.cancel());
    if (state.pendingMutate) {
      const fn = state.pendingMutate;
      state.pendingMutate = null;
      fn();
    }
    if (state.restorePrev) state.restorePrev();
    if (state.restoreStage) state.restoreStage();
  }

  function findVisibleDirectPanel(stageEl) {
    if (!stageEl) return null;
    const panels = stageEl.querySelectorAll(":scope > [role='tabpanel'], :scope > .timmy-view, :scope > [data-timmy-view], :scope > .tab-panel");
    for (const p of panels) {
      if (p.hidden || p.getAttribute("data-active") === "false") continue;
      const cs = getComputedStyle(p);
      if (cs.display !== "none" && cs.visibility !== "hidden" && p.offsetWidth > 0) return p;
    }
    return null;
  }

  function captureFollowingSiblings(stageEl) {
    const out = [];
    let sib = stageEl?.nextElementSibling;
    while (sib && out.length < 3) {
      if (
        !sib.matches("dialog, script, style, .timmy-toast-viewport, .timmy-nav-progress") &&
        sib.getBoundingClientRect().height > 0
      ) {
        out.push({ el: sib, top: sib.getBoundingClientRect().top });
      }
      sib = sib.nextElementSibling;
    }
    return out;
  }

  function playSiblingFlips(beforeList, swapState) {
    if (!beforeList || !beforeList.length) return;
    for (const item of beforeList) {
      const dy = item.top - item.el.getBoundingClientRect().top;
      if (Math.abs(dy) > 2 && typeof item.el.animate === "function") {
        const anim = item.el.animate(
          [
            { transform: `translate3d(0, ${dy.toFixed(1)}px, 0)` },
            { transform: "translate3d(0, 0, 0)" }
          ],
          {
            duration: PANEL_IN_MS + PANEL_IN_DELAY_MS,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)"
          }
        );
        swapState.flipAnims.push(anim);
      }
    }
  }

  function swap(mutateFn, opts = {}) {
    if (typeof mutateFn !== "function") return;
    const dir = opts.dir === "back" ? "back" : "forward";
    const trigger = opts.trigger || null;
    root.dataset.navDir = dir;
    delete root.dataset.vtKind;
    launchTrigger(trigger, dir, 200);

    const parentDock = trigger?.closest?.("[data-dock-upgraded='true'], .has-sliding-pill, .timmy-pill-dock, .timmy-segmented, [role='tablist'], [data-timmy-dock]");
    if (parentDock) parentDock._timmyDock?.previewTo?.(trigger);

    if (activeSwap) {
      const prev = activeSwap;
      activeSwap = null;
      cleanupSwapState(prev);
      delete root.dataset.timmySwapping;
    }

    const stageEl = opts.stage || document.querySelector(".timmy-main, [data-timmy-stage], main");

    if (isReducedMotion() || !stageEl || typeof stageEl.animate !== "function") {
      mutateFn();
      requestAnimationFrame(() => resyncUnpositionedDocks(stageEl || document));
      delete root.dataset.timmySwapping;
      finishProgress();
      return;
    }

    const prevPanel = findVisibleDirectPanel(stageEl);
    let prevMetrics = null;
    if (prevPanel) {
      prevMetrics = {
        top: prevPanel.offsetTop,
        left: prevPanel.offsetLeft,
        width: prevPanel.offsetWidth,
        display: getComputedStyle(prevPanel).display,
        prevCss: prevPanel.style.cssText
      };
    }

    const outX = dir === "back" ? "10px" : "-10px";
    const inX = dir === "back" ? "-14px" : "14px";
    const swapState = {
      outAnim: null,
      inAnim: null,
      flipAnims: [],
      pendingMutate: null,
      restorePrev: null,
      restoreStage: null
    };
    activeSwap = swapState;

    const finalize = () => {
      if (activeSwap === swapState) {
        activeSwap = null;
        delete root.dataset.timmySwapping;
      }
      if (!parentDock) finishProgress();
    };

    if (prevPanel && prevMetrics && prevMetrics.width > 0) {
      const beforeSiblings = captureFollowingSiblings(stageEl);
      root.dataset.timmySwapping = "true";
      mutateFn();
      const nextPanel = findVisibleDirectPanel(stageEl);

      if (nextPanel && prevPanel !== nextPanel) {
        playSiblingFlips(beforeSiblings, swapState);

        const stageWasStatic = getComputedStyle(stageEl).position === "static";
        const prevStagePos = stageEl.style.position;
        if (stageWasStatic) {
          stageEl.style.position = "relative";
          swapState.restoreStage = () => {
            stageEl.style.position = prevStagePos;
          };
        }

        prevPanel.style.position = "absolute";
        prevPanel.style.top = `${prevMetrics.top}px`;
        prevPanel.style.left = `${prevMetrics.left}px`;
        prevPanel.style.width = `${prevMetrics.width}px`;
        prevPanel.style.display = prevMetrics.display || "block";
        prevPanel.style.pointerEvents = "none";
        prevPanel.style.zIndex = "0";
        const prevPanelRef = prevPanel;
        swapState.restorePrev = () => {
          prevPanelRef.style.cssText = prevMetrics.prevCss;
        };

        const outAnim = prevPanel.animate(
          [
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
            { opacity: 0, transform: `translate3d(${outX}, 0, 0)` }
          ],
          { duration: PANEL_OUT_MS, easing: "cubic-bezier(0.25, 1, 0.5, 1)", fill: "forwards" }
        );
        swapState.outAnim = outAnim;
        outAnim.onfinish = () => {
          outAnim.cancel();
          swapState.restorePrev?.();
          swapState.restorePrev = null;
        };

        const inAnim = nextPanel.animate(
          [
            { opacity: 0, transform: `translate3d(${inX}, 0, 0)` },
            { opacity: 1, transform: "translate3d(0, 0, 0)" }
          ],
          {
            duration: PANEL_IN_MS,
            delay: PANEL_IN_DELAY_MS,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            fill: "both"
          }
        );
        swapState.inAnim = inAnim;
        inAnim.onfinish = () => {
          inAnim.cancel();
          swapState.restoreStage?.();
          swapState.restoreStage = null;
          finalize();
        };
        inAnim.oncancel = () => {
          swapState.restorePrev?.();
          swapState.restorePrev = null;
          swapState.restoreStage?.();
          swapState.restoreStage = null;
        };
        requestAnimationFrame(() => resyncUnpositionedDocks(stageEl));
        return;
      }

      // Single visible panel mutated in place
      playSiblingFlips(beforeSiblings, swapState);
      const targetEl = nextPanel || stageEl;
      const inAnim = targetEl.animate(
        [
          { opacity: 0, transform: `translate3d(${inX}, 0, 0)` },
          { opacity: 1, transform: "translate3d(0, 0, 0)" }
        ],
        { duration: 290, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
      swapState.inAnim = inAnim;
      inAnim.onfinish = finalize;
      inAnim.oncancel = finalize;
      requestAnimationFrame(() => resyncUnpositionedDocks(stageEl));
      return;
    }

    // Single-container view swap (React/JS): smooth melt out -> mutate -> FLIP siblings + glide in
    if (!parentDock) startProgress();
    root.dataset.timmySwapping = "true";
    swapState.pendingMutate = mutateFn;

    const outAnim = stageEl.animate(
      [
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
        { opacity: 0, transform: `translate3d(${outX}, 0, 0)` }
      ],
      { duration: SINGLE_OUT_MS, easing: "cubic-bezier(0.25, 1, 0.5, 1)", fill: "forwards" }
    );
    swapState.outAnim = outAnim;
    outAnim.onfinish = () => {
      if (activeSwap !== swapState) return;
      outAnim.cancel();
      const beforeSiblings = captureFollowingSiblings(stageEl);
      const fn = swapState.pendingMutate;
      swapState.pendingMutate = null;
      if (fn) fn();
      playSiblingFlips(beforeSiblings, swapState);
      requestAnimationFrame(() => resyncUnpositionedDocks(stageEl));

      const inAnim = stageEl.animate(
        [
          { opacity: 0, transform: `translate3d(${inX}, 0, 0)` },
          { opacity: 1, transform: "translate3d(0, 0, 0)" }
        ],
        { duration: 290, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
      swapState.inAnim = inAnim;
      inAnim.onfinish = finalize;
      inAnim.oncancel = finalize;
    };
  }

  function setTheme(themeId, originEl = null, extraMutate = null) {
    const commit = () => {
      root.setAttribute("data-theme", themeId);
      root.style.colorScheme = "";
      root.style.removeProperty("--select-indicator");
      document.querySelectorAll("[data-set-theme]").forEach((btn) => {
        btn.setAttribute("aria-pressed", btn.dataset.setTheme === themeId ? "true" : "false");
      });
      saveThemeState();
      if (typeof extraMutate === "function") extraMutate();
    };

    if (document.startViewTransition && !isReducedMotion() && originEl) {
      const r = originEl.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const maxR = Math.ceil(
        Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy))
      );
      root.style.setProperty("--theme-x", `${Math.round(cx)}px`);
      root.style.setProperty("--theme-y", `${Math.round(cy)}px`);
      root.style.setProperty("--theme-r", `${maxR}px`);
      root.dataset.vtKind = "theme";
      const vt = document.startViewTransition(commit);
      vt.finished.finally(() => {
        delete root.dataset.vtKind;
      });
    } else {
      commit();
    }
  }

  /* ------------------------------------------------------------------------
     Frosted Glass Toast Viewport (aria-live)
     ------------------------------------------------------------------------ */
  function toast(message) {
    if (!message || !document.body) return null;
    let viewport = document.getElementById("toast-viewport") || document.querySelector(".timmy-toast-viewport");
    if (!viewport) {
      viewport = document.createElement("div");
      viewport.id = "toast-viewport";
      viewport.className = "timmy-toast-viewport";
      viewport.setAttribute("aria-live", "polite");
      viewport.setAttribute("aria-atomic", "true");
      document.body.appendChild(viewport);
    }
    while (viewport.children.length >= 3) {
      viewport.firstElementChild?.remove();
    }
    const el = document.createElement("div");
    el.className = "timmy-toast timmy-frosted-glass";
    el.textContent = message;
    viewport.appendChild(el);
    window.setTimeout(() => {
      el.classList.add("is-leaving");
      window.setTimeout(() => el.remove(), 220);
    }, 2200);
    return el;
  }

  /* ------------------------------------------------------------------------
     Hooke's-Law Left/Right Spring Jelly Pill Docks & Tabs
     ------------------------------------------------------------------------ */
  const DEFAULT_DOCK_ACTIVE =
    '[aria-selected="true"], [aria-pressed="true"], [aria-current="page"], [aria-current="true"], [aria-expanded="true"], [data-state="active"], .active';

  function bindDock(dockEl, activeSelector = DEFAULT_DOCK_ACTIVE) {
    if (!dockEl) return () => {};
    if (dockEl._timmyDock) {
      dockEl._timmyDock.selector = activeSelector;
      dockEl._timmyDock.move(false);
      return dockEl._timmyDock.move;
    }

    dockEl.classList.add("has-sliding-pill");
    dockEl.dataset.dockUpgraded = "true";
    const pos = getComputedStyle(dockEl).position;
    if (pos === "static") dockEl.style.position = "relative";

    let indicator = dockEl.querySelector(":scope > .timmy-dock-indicator");
    if (!indicator) {
      indicator = document.createElement("span");
      indicator.className = "timmy-dock-indicator is-unpositioned";
      indicator.setAttribute("aria-hidden", "true");
      dockEl.prepend(indicator);
    }

    function ensureRaisedChildren() {
      Array.from(dockEl.children).forEach((child) => {
        if (child !== indicator && getComputedStyle(child).position === "static") {
          child.style.position = "relative";
          child.style.zIndex = "1";
        }
      });
    }
    ensureRaisedChildren();

    const K_POS = 380;
    const C_POS = 28;
    const K_JELLY = 480;
    const C_JELLY = 27;

    let curX = null;
    let curY = null;
    let curW = 0;
    let curH = 0;
    let targetX = 0;
    let targetY = 0;
    let targetW = 0;
    let targetH = 0;
    let paintedW = -1;
    let paintedH = -1;
    let velX = 0;
    let velY = 0;
    let velW = 0;
    let velH = 0;
    let pressAmt = 0;
    let pressVel = 0;
    let pressTarget = 0;
    let previewEl = null;
    let rafId = 0;
    let lastTs = 0;

    function paintPill(x, y, w, h, sx, sy) {
      indicator.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      const clampedW = Math.max(0, w);
      const clampedH = Math.max(0, h);
      if (Math.abs(clampedW - paintedW) > 0.2) {
        paintedW = clampedW;
        indicator.style.width = `${clampedW.toFixed(2)}px`;
      }
      if (Math.abs(clampedH - paintedH) > 0.2) {
        paintedH = clampedH;
        indicator.style.height = `${clampedH.toFixed(2)}px`;
      }
    }

    function stepDockSpring(now) {
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      velX += ((targetX - curX) * K_POS - velX * C_POS) * dt;
      velY += ((targetY - curY) * K_POS - velY * C_POS) * dt;
      velW += ((targetW - curW) * K_POS - velW * C_POS) * dt;
      velH += ((targetH - curH) * K_POS - velH * C_POS) * dt;

      curX += velX * dt;
      curY += velY * dt;
      curW += velW * dt;
      curH += velH * dt;

      pressVel += ((pressTarget - pressAmt) * K_JELLY - pressVel * C_JELLY) * dt;
      pressAmt += pressVel * dt;

      const absVx = Math.abs(velX);
      const absVy = Math.abs(velY);
      const horizDom = absVx >= absVy;
      const speedX = Math.min(1, absVx / 900);
      const speedY = Math.min(1, absVy / 720);

      let sx = 1 + pressAmt * 0.055;
      let sy = 1 - pressAmt * 0.075;
      if (horizDom && speedX > 0.01) {
        sx += speedX * 0.105;
        sy -= speedX * 0.06;
      } else if (!horizDom && speedY > 0.01) {
        sy += speedY * 0.105;
        sx -= speedY * 0.06;
      }

      paintPill(curX, curY, curW, curH, sx, sy);

      const posSettled =
        Math.abs(targetX - curX) < 0.25 &&
        Math.abs(targetY - curY) < 0.25 &&
        Math.abs(targetW - curW) < 0.25 &&
        Math.abs(targetH - curH) < 0.25 &&
        Math.abs(velX) < 1.2 &&
        Math.abs(velY) < 1.2 &&
        Math.abs(velW) < 1.2 &&
        Math.abs(velH) < 1.2;
      const jellySettled =
        Math.abs(pressTarget - pressAmt) < 0.004 && Math.abs(pressVel) < 0.02;

      if (posSettled && jellySettled) {
        curX = targetX;
        curY = targetY;
        curW = targetW;
        curH = targetH;
        pressAmt = pressTarget;
        velX = 0;
        velY = 0;
        velW = 0;
        velH = 0;
        pressVel = 0;
        rafId = 0;
        lastTs = 0;
        paintPill(
          curX,
          curY,
          curW,
          curH,
          1 + pressAmt * 0.055,
          1 - pressAmt * 0.075
        );
        return;
      }
      rafId = requestAnimationFrame(stepDockSpring);
    }

    function kickDockSpring() {
      if (!rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(stepDockSpring);
      }
    }

    const dockObj = {
      selector: activeSelector,
      indicator,
      move: null,
      previewTo: null,
      isUnpositioned: () => indicator.classList.contains("is-unpositioned")
    };

    const move = (animate = true, explicitEl = null) => {
      const candidate =
        explicitEl ||
        (previewEl && dockEl.contains(previewEl) ? previewEl : null) ||
        dockEl.querySelector(dockObj.selector);

      if (!candidate || candidate.offsetWidth === 0) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          lastTs = 0;
        }
        curX = null;
        paintedW = -1;
        paintedH = -1;
        if (!indicator.classList.contains("is-unpositioned")) {
          indicator.classList.add("is-unpositioned");
        }
        return;
      }

      const wasUnpositioned = indicator.classList.contains("is-unpositioned") || curX === null;
      if (wasUnpositioned) ensureRaisedChildren();
      if (indicator.classList.contains("is-unpositioned")) {
        indicator.classList.remove("is-unpositioned");
      }

      const nextX = candidate.offsetLeft;
      const nextY = candidate.offsetTop;
      const nextW = candidate.offsetWidth;
      const nextH = candidate.offsetHeight;

      if (
        animate &&
        !wasUnpositioned &&
        rafId !== 0 &&
        Math.abs(nextX - targetX) < 0.5 &&
        Math.abs(nextY - targetY) < 0.5 &&
        Math.abs(nextW - targetW) < 0.5 &&
        Math.abs(nextH - targetH) < 0.5
      ) {
        return;
      }

      targetX = nextX;
      targetY = nextY;
      targetW = nextW;
      targetH = nextH;

      if (!animate || wasUnpositioned || isReducedMotion()) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
          lastTs = 0;
        }
        curX = nextX;
        curY = nextY;
        curW = nextW;
        curH = nextH;
        velX = 0;
        velY = 0;
        velW = 0;
        velH = 0;
        paintPill(curX, curY, curW, curH, 1, 1);
        return;
      }

      kickDockSpring();
    };

    const previewTo = (el) => {
      if (!el || !dockEl.contains(el)) return;
      previewEl = el;
      move(true, el);
      window.setTimeout(() => {
        if (previewEl === el) previewEl = null;
      }, 220);
    };

    dockEl.addEventListener("pointerdown", (e) => {
      const btn = e.target?.closest?.("button, a, [role='tab']");
      if (!btn || !dockEl.contains(btn) || btn === indicator || btn.disabled) return;
      if (isReducedMotion() || curX === null) return;
      pressTarget = 1;
      const btnX = btn.offsetLeft;
      const diffX = btnX - curX;
      if (Math.abs(diffX) > 4) {
        const lean = Math.max(-6, Math.min(6, Math.sign(diffX) * Math.min(6, Math.abs(diffX) * 0.08)));
        velX += lean * 18;
      }
      kickDockSpring();
    });

    const releasePress = () => {
      if (pressTarget === 0) return;
      pressTarget = 0;
      if (curX !== null && !isReducedMotion()) kickDockSpring();
    };
    dockEl.addEventListener("pointerup", releasePress);
    dockEl.addEventListener("pointercancel", releasePress);
    dockEl.addEventListener("pointerleave", releasePress);

    if (dockEl.getAttribute("role") === "tablist") {
      dockEl.addEventListener("keydown", (e) => {
        const tabs = Array.from(dockEl.querySelectorAll('[role="tab"]:not(:disabled)'));
        if (tabs.length < 2) return;
        const idx = tabs.indexOf(document.activeElement);
        if (idx < 0) return;
        let next = -1;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (idx + 1) % tabs.length;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = tabs.length - 1;
        if (next >= 0) {
          e.preventDefault();
          tabs[next].focus();
          tabs[next].click();
        }
      });
    }

    dockObj.move = move;
    dockObj.previewTo = previewTo;
    dockEl._timmyDock = dockObj;

    if ("ResizeObserver" in window) {
      new ResizeObserver(() => {
        if (rafId) {
          const active = dockEl.querySelector(dockObj.selector);
          if (active && active.offsetWidth > 0) {
            targetX = active.offsetLeft;
            targetY = active.offsetTop;
            targetW = active.offsetWidth;
            targetH = active.offsetHeight;
          }
        } else {
          move(false);
        }
      }).observe(dockEl);
    }

    let moveQueued = false;
    const dockObs = new MutationObserver((mutations) => {
      if (!mutations.some((m) => m.target !== indicator && m.target !== dockEl)) return;
      if (moveQueued) return;
      moveQueued = true;
      queueMicrotask(() => {
        moveQueued = false;
        previewEl = null;
        move(true);
      });
    });
    dockObs.observe(dockEl, {
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-selected", "aria-pressed", "aria-current", "aria-expanded", "data-state", "class"]
    });

    move(false);
    return move;
  }

  function upgradeDocks(rootNode = document) {
    const sel = ".has-sliding-pill, .timmy-pill-dock, .timmy-segmented, [role='tablist'], [data-timmy-dock]";
    const targets = [];
    if (rootNode.matches?.(sel)) targets.push(rootNode);
    rootNode.querySelectorAll?.(sel).forEach((el) => targets.push(el));
    targets.forEach((dock) => bindDock(dock));
  }

  /* ------------------------------------------------------------------------
     Spring Physics Sliders (Hooke's Law: stiffness 340, damping 21)
     ------------------------------------------------------------------------ */
  function defaultFormatBubble(inputEl, val) {
    const unit = inputEl.closest(".timmy-slider")?.dataset.sliderUnit || "";
    const suffix = inputEl.closest(".timmy-slider")?.dataset.sliderSuffix || "";
    if (unit === "time") {
      const s = Math.max(0, Math.round(val));
      return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    }
    const step = Number(inputEl.step || 1);
    const decimals = step > 0 && step < 1 ? Math.min(2, String(step).split(".")[1]?.length || 1) : 0;
    return `${decimals > 0 ? val.toFixed(decimals) : Math.round(val)}${suffix}`;
  }

  function bindSlider(inputEl, opts = {}) {
    if (!inputEl || inputEl.tagName !== "INPUT" || inputEl.type !== "range") {
      return { setImmediate() {} };
    }
    if (inputEl.hasAttribute("data-no-timmy-slider")) return { setImmediate() {} };

    if (inputEl._timmySliderCtrl) {
      inputEl._timmySliderCtrl.updateConfig(opts);
      return inputEl._timmySliderCtrl.api;
    }

    inputEl.dataset.timmySliderUpgraded = "true";
    let wrap = inputEl.closest(".timmy-slider");
    if (!wrap && inputEl.parentNode) {
      wrap = document.createElement("span");
      wrap.className = "timmy-slider";
      wrap.dataset.timmySliderAuto = "true";
      const stage = document.createElement("span");
      stage.className = "timmy-slider-stage";
      stage.setAttribute("aria-hidden", "true");
      stage.innerHTML =
        '<span class="timmy-slider-track"><span class="timmy-slider-fill"></span></span>' +
        '<span class="timmy-slider-thumb"></span>' +
        '<span class="timmy-slider-bubble"></span>';
      inputEl.parentNode.insertBefore(wrap, inputEl);
      wrap.appendChild(stage);
      wrap.appendChild(inputEl);
    }

    const bubble = wrap?.querySelector(".timmy-slider-bubble");
    let config = { formatBubble: opts.formatBubble || null, onFrame: opts.onFrame || null };

    const min = () => Number(inputEl.min || 0);
    const max = () => Number(inputEl.max || 100);
    const valToP = () => {
      const span = Math.max(1e-6, max() - min());
      return Math.max(0, Math.min(1, (Number(inputEl.value) - min()) / span));
    };

    let currentP = valToP();
    let targetP = currentP;
    let velP = 0;
    let rafId = 0;
    let lastTs = 0;
    let isDragging = false;
    const STIFFNESS = 340;
    const DAMPING = 21;

    function paint(p, rawVal, sx, sy, tiltDeg) {
      if (wrap) {
        const clamped = Math.max(0, Math.min(1, p));
        wrap.style.setProperty("--slider-p", p.toFixed(4));
        wrap.style.setProperty("--slider-fill-p", clamped.toFixed(4));
        wrap.style.setProperty("--thumb-sx", sx.toFixed(3));
        wrap.style.setProperty("--thumb-sy", sy.toFixed(3));
        wrap.style.setProperty("--bubble-tilt", `${tiltDeg.toFixed(1)}deg`);
      }
      if (bubble) {
        bubble.textContent = config.formatBubble
          ? config.formatBubble(rawVal, p)
          : defaultFormatBubble(inputEl, rawVal);
      }
    }

    function stepSpring(now) {
      const dt = lastTs ? Math.min(0.032, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      const force = (targetP - currentP) * STIFFNESS - velP * DAMPING;
      velP += force * dt;
      currentP += velP * dt;

      const span = max() - min();
      const springVal = min() + currentP * span;
      const baseScale = isDragging ? 1.2 : 1;
      const speed = Math.min(1, Math.abs(velP) / 3.4);
      const sx = baseScale + speed * 0.24;
      const sy = baseScale - speed * 0.14;
      const tilt = Math.max(-10, Math.min(10, -velP * 5.2));

      paint(currentP, springVal, sx, sy, tilt);
      config.onFrame?.(currentP, springVal, false);

      if (Math.abs(targetP - currentP) < 0.0005 && Math.abs(velP) < 0.002 && !isDragging) {
        currentP = targetP;
        velP = 0;
        rafId = 0;
        lastTs = 0;
        paint(targetP, Number(inputEl.value), 1, 1, 0);
        config.onFrame?.(targetP, Number(inputEl.value), true);
        return;
      }
      rafId = requestAnimationFrame(stepSpring);
    }

    function kickSpring(nextTarget) {
      targetP = Math.max(0, Math.min(1, nextTarget));
      if (isReducedMotion()) {
        currentP = targetP;
        velP = 0;
        const val = Number(inputEl.value);
        paint(targetP, val, 1, 1, 0);
        config.onFrame?.(targetP, val, true);
        return;
      }
      if (!rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(stepSpring);
      }
    }

    inputEl.addEventListener("pointerdown", () => {
      isDragging = true;
      wrap?.classList.add("is-dragging");
      if (!isReducedMotion()) {
        wrap?.style.setProperty("--thumb-sx", "1.2");
        wrap?.style.setProperty("--thumb-sy", "1.2");
      }
    });

    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      wrap?.classList.remove("is-dragging");
      kickSpring(valToP());
    };
    inputEl.addEventListener("pointerup", endDrag);
    inputEl.addEventListener("pointercancel", endDrag);
    inputEl.addEventListener("blur", endDrag);
    inputEl.addEventListener("input", () => kickSpring(valToP()));
    inputEl.addEventListener("change", () => kickSpring(valToP()));

    if (rangeValueDesc?.get && rangeValueDesc?.set) {
      Object.defineProperty(inputEl, "value", {
        configurable: true,
        get() {
          return rangeValueDesc.get.call(this);
        },
        set(val) {
          const prev = rangeValueDesc.get.call(this);
          rangeValueDesc.set.call(this, val);
          if (String(prev) !== String(val) && !isDragging) {
            kickSpring(valToP());
          }
        }
      });
    }

    const api = {
      setImmediate(p, rawVal) {
        currentP = Math.max(0, Math.min(1, p));
        targetP = currentP;
        velP = 0;
        paint(currentP, rawVal, 1, 1, 0);
      }
    };

    inputEl._timmySliderCtrl = {
      api,
      updateConfig(nextOpts) {
        if (nextOpts.formatBubble) config.formatBubble = nextOpts.formatBubble;
        if (nextOpts.onFrame) config.onFrame = nextOpts.onFrame;
        paint(currentP, Number(inputEl.value), 1, 1, 0);
      }
    };

    paint(currentP, Number(inputEl.value), 1, 1, 0);
    return api;
  }

  function upgradeSliders(rootNode = document) {
    rootNode
      .querySelectorAll?.('input[type="range"]:not([data-no-timmy-slider]):not([data-timmy-slider-upgraded="true"])')
      .forEach((inp) => bindSlider(inp));
  }

  /* ------------------------------------------------------------------------
     Modal Dialog In & Out Choreography
     ------------------------------------------------------------------------ */
  function closeNestedPopovers(dialog) {
    dialog.querySelectorAll(".timmy-dropdown-menu.is-open").forEach((menu) => {
      menu.classList.remove("is-open", "is-closing");
      try {
        if (menu.matches(":popover-open")) menu.hidePopover();
      } catch {
        menu.style.display = "none";
      }
      const trg = menu.closest(".timmy-dropdown")?.querySelector(".timmy-dropdown-trigger");
      if (trg) {
        trg.setAttribute("aria-expanded", "false");
        trg.removeAttribute("aria-activedescendant");
      }
    });
  }

  function upgradeDialog(dialog) {
    if (!dialog || dialog.tagName !== "DIALOG" || dialog.hasAttribute("data-no-timmy-dialog")) return null;
    if (dialog.dataset.timmyDialogUpgraded === "true") return dialog;
    dialog.dataset.timmyDialogUpgraded = "true";
    dialog.classList.add("timmy-dialog");
    if (!dialog.classList.contains("timmy-liquid-glass")) {
      dialog.classList.add("timmy-frosted-glass");
    }

    let closeTimer = 0;
    let isClosing = false;
    let pendingReturnValue;

    dialog.showModal = function timmyShowModal() {
      window.clearTimeout(closeTimer);
      isClosing = false;
      pendingReturnValue = undefined;
      dialog.classList.remove("is-closing");
      if (dialog.open) return;
      if (showModalProto) showModalProto.call(dialog);
      else dialog.setAttribute("open", "");
    };

    dialog.close = function timmyClose(returnValue) {
      if (!dialog.open) return;
      closeNestedPopovers(dialog);
      if (returnValue !== undefined) pendingReturnValue = returnValue;

      if (isReducedMotion()) {
        window.clearTimeout(closeTimer);
        isClosing = false;
        dialog.classList.remove("is-closing");
        const finalVal = pendingReturnValue;
        pendingReturnValue = undefined;
        if (closeDialogProto) {
          if (finalVal !== undefined) closeDialogProto.call(dialog, finalVal);
          else closeDialogProto.call(dialog);
        } else {
          dialog.removeAttribute("open");
        }
        return;
      }

      if (isClosing) return;
      isClosing = true;
      dialog.classList.add("is-closing");
      window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(() => {
        isClosing = false;
        dialog.classList.remove("is-closing");
        const finalVal = pendingReturnValue;
        pendingReturnValue = undefined;
        if (!dialog.open) return;
        if (closeDialogProto) {
          if (finalVal !== undefined) closeDialogProto.call(dialog, finalVal);
          else closeDialogProto.call(dialog);
        } else {
          dialog.removeAttribute("open");
        }
      }, DIALOG_EXIT_MS);
    };

    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      dialog.close();
    });

    dialog.addEventListener("submit", (e) => {
      const form = e.target;
      if (!form || form.tagName !== "FORM") return;
      const sub = e.submitter;
      const method = (sub?.getAttribute("formmethod") || form.getAttribute("method") || "").toLowerCase();
      if (method === "dialog") {
        e.preventDefault();
        dialog.close(sub?.value ?? "");
      }
    });

    dialog.addEventListener("click", (e) => {
      const closeBtn = e.target?.closest?.("[data-dialog-close]");
      if (closeBtn && dialog.contains(closeBtn)) {
        e.preventDefault();
        dialog.close(closeBtn.value || undefined);
        return;
      }
      if (e.target === dialog && (e.clientX > 0 || e.clientY > 0)) {
        const rect = dialog.getBoundingClientRect();
        const outside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (outside) dialog.close();
      }
    });

    return dialog;
  }

  function upgradeDialogs(rootNode = document) {
    rootNode.querySelectorAll?.("dialog:not([data-no-timmy-dialog])").forEach((d) => upgradeDialog(d));
  }

  /* ------------------------------------------------------------------------
     Custom Frosted Perspex Dropdown Listbox
     ------------------------------------------------------------------------ */
  function upgradeSelect(select) {
    if (!select || select.tagName !== "SELECT") return null;
    if (select.multiple || (select.size && select.size > 1) || select.hasAttribute("data-no-timmy-select")) return null;
    if (select.dataset.timmyUpgraded === "true") return null;

    select.dataset.timmyUpgraded = "true";
    selectUid += 1;
    const baseId = select.id || `timmy-select-${selectUid}`;
    const triggerId = `${baseId}-trigger`;
    const listboxId = `${baseId}-listbox`;

    const wrapper = document.createElement("div");
    wrapper.className = "timmy-dropdown";
    if (select.parentNode) select.parentNode.insertBefore(wrapper, select);
    wrapper.appendChild(select);

    select.hidden = true;
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "timmy-dropdown-trigger";
    trigger.id = triggerId;
    trigger.setAttribute("role", "combobox");
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", listboxId);
    trigger.disabled = select.disabled;

    if (select.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
      if (lbl) {
        if (!lbl.id) lbl.id = `${baseId}-label`;
        lbl.setAttribute("for", triggerId);
        trigger.setAttribute("aria-labelledby", lbl.id);
      }
    }
    if (!trigger.hasAttribute("aria-labelledby") && select.getAttribute("aria-label")) {
      trigger.setAttribute("aria-label", select.getAttribute("aria-label"));
    }

    const triggerLabel = document.createElement("span");
    triggerLabel.className = "timmy-dropdown-label";
    trigger.appendChild(triggerLabel);
    trigger.insertAdjacentHTML("beforeend", CHEVRON_SVG);
    wrapper.appendChild(trigger);

    const menu = document.createElement("div");
    menu.className = "timmy-dropdown-menu timmy-frosted-glass";
    menu.id = listboxId;
    menu.setAttribute("role", "listbox");
    menu.setAttribute("popover", "manual");
    menu.tabIndex = -1;
    if (trigger.getAttribute("aria-labelledby")) {
      menu.setAttribute("aria-labelledby", trigger.getAttribute("aria-labelledby"));
    }

    const list = document.createElement("div");
    list.className = "timmy-dropdown-list";
    const highlight = document.createElement("span");
    highlight.className = "timmy-dropdown-highlight";
    highlight.setAttribute("aria-hidden", "true");
    list.appendChild(highlight);
    menu.appendChild(list);
    wrapper.appendChild(menu);

    let optionNodes = [];
    let activeIdx = 0;
    let isOpen = false;
    let closeTimer = 0;
    let typeBuffer = "";
    let typeTimer = 0;

    function buildOptions() {
      optionNodes.forEach((n) => n.remove());
      optionNodes = [];
      Array.from(select.options).forEach((opt, idx) => {
        const item = document.createElement("div");
        item.className = "timmy-dropdown-option";
        item.setAttribute("role", "option");
        item.id = `${baseId}-opt-${idx}`;
        item.dataset.value = opt.value;
        item.setAttribute("aria-selected", opt.selected ? "true" : "false");
        if (opt.disabled) item.setAttribute("aria-disabled", "true");

        const txt = document.createElement("span");
        txt.className = "timmy-dropdown-opt-text";
        txt.textContent = opt.textContent;
        item.appendChild(txt);
        item.insertAdjacentHTML("beforeend", CHECK_SVG);

        item.addEventListener("pointerenter", () => {
          if (!opt.disabled && isOpen) moveHighlight(idx, true);
        });
        item.addEventListener("pointerdown", (e) => e.preventDefault());
        item.addEventListener("click", (e) => {
          e.stopPropagation();
          if (opt.disabled) return;
          commitSelection(idx);
          closeMenu(true);
        });

        list.appendChild(item);
        optionNodes.push(item);
      });
    }

    function syncFromNative() {
      const selIdx = Math.max(0, select.selectedIndex);
      const selOpt = select.options[selIdx];
      triggerLabel.textContent = selOpt ? selOpt.textContent : "";
      optionNodes.forEach((node, idx) => {
        node.setAttribute("aria-selected", idx === selIdx ? "true" : "false");
      });
      activeIdx = selIdx;
    }

    function moveHighlight(idx, animate = true) {
      if (!optionNodes.length) return;
      const clamped = Math.max(0, Math.min(optionNodes.length - 1, idx));
      activeIdx = clamped;
      const targetNode = optionNodes[clamped];
      if (!targetNode) return;
      trigger.setAttribute("aria-activedescendant", targetNode.id);
      if (!animate || isReducedMotion()) list.classList.add("timmy-no-transitions");
      list.style.setProperty("--opt-y", `${targetNode.offsetTop}px`);
      list.style.setProperty("--opt-h", `${targetNode.offsetHeight}px`);
      list.classList.add("has-highlight");
      if (!animate || isReducedMotion()) {
        void highlight.offsetWidth;
        list.classList.remove("timmy-no-transitions");
      }
      targetNode.scrollIntoView({ block: "nearest" });
    }

    function positionMenu() {
      const tr = trigger.getBoundingClientRect();
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const safeEdge = 12;
      const gap = 6;
      const width = Math.min(Math.max(tr.width, 180), vw - safeEdge * 2);
      let left = tr.left;
      if (left + width > vw - safeEdge) left = vw - safeEdge - width;
      if (left < safeEdge) left = safeEdge;

      const measuredH = Math.min(280, menu.scrollHeight || optionNodes.length * 42 + 16);
      const spaceBelow = vh - tr.bottom - safeEdge - gap;
      const spaceAbove = tr.top - safeEdge - gap;
      const placeTop = spaceBelow < measuredH && spaceAbove > spaceBelow;
      let top = placeTop ? tr.top - gap - Math.min(measuredH, spaceAbove) : tr.bottom + gap;
      if (top < safeEdge) top = safeEdge;

      menu.dataset.placement = placeTop ? "top" : "bottom";
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
      menu.style.width = `${Math.round(width)}px`;
    }

    function openMenu(initialIdx = null) {
      if (select.disabled) return;
      if (activeSelectInstance && activeSelectInstance !== instance) {
        activeSelectInstance.closeMenu(false);
      }
      window.clearTimeout(closeTimer);
      isOpen = true;
      activeSelectInstance = instance;
      syncFromNative();

      menu.classList.remove("is-closing");
      try {
        if (!menu.matches(":popover-open")) menu.showPopover();
      } catch {
        menu.style.display = "block";
      }
      positionMenu();
      moveHighlight(initialIdx !== null ? initialIdx : Math.max(0, select.selectedIndex), false);
      trigger.setAttribute("aria-expanded", "true");
      requestAnimationFrame(() => {
        if (isOpen) menu.classList.add("is-open");
      });
    }

    function closeMenu(restoreFocus = false) {
      if (!isOpen) return;
      isOpen = false;
      if (activeSelectInstance === instance) activeSelectInstance = null;
      trigger.setAttribute("aria-expanded", "false");
      trigger.removeAttribute("aria-activedescendant");
      menu.classList.remove("is-open");

      const finish = () => {
        try {
          if (menu.matches(":popover-open")) menu.hidePopover();
        } catch {
          menu.style.display = "none";
        }
        menu.classList.remove("is-closing");
      };

      if (isReducedMotion()) finish();
      else {
        menu.classList.add("is-closing");
        window.clearTimeout(closeTimer);
        closeTimer = window.setTimeout(finish, 145);
      }
      if (restoreFocus) trigger.focus({ preventScroll: true });
    }

    function commitSelection(idx) {
      const opt = select.options[idx];
      if (!opt || opt.disabled) return;
      const changed = select.selectedIndex !== idx;
      if (selectIndexDesc?.set) selectIndexDesc.set.call(select, idx);
      else select.selectedIndex = idx;
      syncFromNative();
      if (changed) {
        select.dispatchEvent(new Event("input", { bubbles: true }));
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    function stepEnabled(startIdx, delta) {
      const total = select.options.length;
      if (!total) return 0;
      let cursor = startIdx;
      for (let i = 0; i < total; i++) {
        cursor = (cursor + delta + total) % total;
        if (!select.options[cursor].disabled) return cursor;
      }
      return startIdx;
    }

    if (selectValueDesc?.get && selectValueDesc?.set) {
      Object.defineProperty(select, "value", {
        configurable: true,
        get() {
          return selectValueDesc.get.call(this);
        },
        set(val) {
          selectValueDesc.set.call(this, val);
          syncFromNative();
        }
      });
    }

    select.addEventListener("change", syncFromNative);
    select.form?.addEventListener("reset", () => requestAnimationFrame(syncFromNative));
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      if (isOpen) closeMenu(false);
      else openMenu();
    });

    trigger.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!isOpen) openMenu();
        else moveHighlight(stepEnabled(activeIdx, 1), true);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (!isOpen) openMenu(optionNodes.length - 1);
        else moveHighlight(stepEnabled(activeIdx, -1), true);
      } else if (e.key === "Home" && isOpen) {
        e.preventDefault();
        moveHighlight(stepEnabled(-1, 1), true);
      } else if (e.key === "End" && isOpen) {
        e.preventDefault();
        moveHighlight(stepEnabled(0, -1), true);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!isOpen) openMenu();
        else {
          commitSelection(activeIdx);
          closeMenu(true);
        }
      } else if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      } else if (e.key === "Tab" && isOpen) {
        closeMenu(false);
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        typeBuffer += e.key.toLowerCase();
        window.clearTimeout(typeTimer);
        typeTimer = window.setTimeout(() => {
          typeBuffer = "";
        }, 500);
        const matchIdx = Array.from(select.options).findIndex(
          (o) => !o.disabled && o.textContent.trim().toLowerCase().startsWith(typeBuffer)
        );
        if (matchIdx >= 0) {
          if (isOpen) moveHighlight(matchIdx, true);
          else commitSelection(matchIdx);
        }
      }
    });

    const instance = { wrapper, trigger, menu, closeMenu, openMenu, positionMenu, sync: syncFromNative };
    buildOptions();
    syncFromNative();
    return instance;
  }

  function upgradeSelects(rootNode = document) {
    rootNode
      .querySelectorAll?.("select:not([multiple]):not([size]):not([data-no-timmy-select]):not([data-timmy-upgraded='true'])")
      .forEach((sel) => upgradeSelect(sel));
  }

  /* ------------------------------------------------------------------------
     Animated <details> Accordions
     ------------------------------------------------------------------------ */
  function upgradeSingleDetails(details) {
    if (!details || details.tagName !== "DETAILS" || details.hasAttribute("data-no-timmy-details")) return;
    if (details.dataset.timmyDetailsUpgraded === "true") return;
    details.dataset.timmyDetailsUpgraded = "true";
    details.classList.add("timmy-details");

    const summary = details.querySelector(":scope > summary");
    if (!summary) return;
    let anim = null;

    summary.addEventListener("click", (e) => {
      if (isReducedMotion() || !details.animate) return;
      e.preventDefault();
      if (anim) anim.cancel();
      details.style.overflow = "hidden";

      if (!details.open) {
        const startH = `${details.offsetHeight}px`;
        details.open = true;
        delete details.dataset.detailsClosing;
        const endH = `${details.scrollHeight}px`;
        anim = details.animate([{ height: startH }, { height: endH }], {
          duration: 360,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)"
        });
        anim.onfinish = () => {
          anim = null;
          details.style.height = "";
          details.style.overflow = "";
        };
      } else {
        const startH = `${details.offsetHeight}px`;
        const endH = `${summary.offsetHeight}px`;
        details.dataset.detailsClosing = "true";
        anim = details.animate([{ height: startH }, { height: endH }], {
          duration: 210,
          easing: "cubic-bezier(0.4, 0, 1, 1)"
        });
        anim.onfinish = () => {
          anim = null;
          details.open = false;
          delete details.dataset.detailsClosing;
          details.style.height = "";
          details.style.overflow = "";
        };
      }
    });
  }

  function upgradeDetails(rootNode = document) {
    rootNode.querySelectorAll?.("details:not([data-no-timmy-details])").forEach((d) => upgradeSingleDetails(d));
  }

  function upgradeAll(rootNode = document) {
    upgradeDocks(rootNode);
    upgradeSliders(rootNode);
    upgradeDialogs(rootNode);
    upgradeSelects(rootNode);
    upgradeDetails(rootNode);
  }

  /* ------------------------------------------------------------------------
     Global Delegation & Observers
     ------------------------------------------------------------------------ */
  const boot = applySavedStateOnBoot();
  let vtHandledReveal = false;

  window.addEventListener("pagereveal", (e) => {
    const saved = readStateStore();
    let dir = saved.dir === "back" ? "back" : "forward";
    if (!saved.dir && e.viewTransition && window.navigation?.activation?.navigationType === "traverse") {
      dir = "back";
    }
    root.dataset.navDir = dir;
    if (e.viewTransition && !isReducedMotion()) {
      vtHandledReveal = true;
      finishProgress();
    }
  });

  window.addEventListener("pageswap", () => {
    saveThemeState();
    writeStateStore({ dir: root.dataset.navDir || "forward", ts: Date.now() });
  });

  window.addEventListener("pageshow", (e) => {
    resetTransientNavState();
    if (e.persisted) playPageArrival("back", true);
  });

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!activeSelectInstance) return;
      const t = e.target;
      if (activeSelectInstance.wrapper.contains(t) || activeSelectInstance.menu.contains(t)) return;
      activeSelectInstance.closeMenu(false);
    },
    true
  );

  window.addEventListener(
    "resize",
    () => {
      if (activeSelectInstance) activeSelectInstance.positionMenu();
    },
    { passive: true }
  );

  window.addEventListener(
    "wheel",
    () => {
      if (activeSelectInstance) activeSelectInstance.positionMenu();
    },
    { passive: true }
  );

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0) return;

    const dlgOpen = e.target?.closest?.("[data-dialog-open]");
    if (dlgOpen) {
      const id = dlgOpen.getAttribute("data-dialog-open");
      const dlg = id ? document.getElementById(id) : null;
      if (dlg && typeof dlg.showModal === "function") {
        e.preventDefault();
        dlg.showModal();
        return;
      }
    }

    const themeBtn = e.target?.closest?.("[data-set-theme]");
    if (themeBtn && !themeBtn.hasAttribute("data-custom-theme")) {
      const themeId = themeBtn.dataset.setTheme;
      if (themeId) {
        e.preventDefault();
        setTheme(themeId, themeBtn);
        return;
      }
    }

    const viewBtn = e.target?.closest?.("[data-view-target], [role='tab'][aria-controls]:not([data-tab-target])");
    if (viewBtn) {
      const targetId = viewBtn.getAttribute("data-view-target") || viewBtn.getAttribute("aria-controls");
      const targetPanel = targetId ? document.getElementById(targetId) : null;
      if (targetPanel) {
        const prevSelected = viewBtn.getAttribute("aria-selected");
        const siblings = Array.from(viewBtn.parentElement?.children || []).filter((el) =>
          el.matches("[data-view-target], [role='tab']")
        );
        const curIdx = siblings.findIndex((el) => el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-pressed") === "true");
        const nextIdx = siblings.indexOf(viewBtn);
        queueMicrotask(() => {
          if (viewBtn.getAttribute("aria-selected") !== prevSelected) return;
          const dir = nextIdx >= 0 && curIdx >= 0 && nextIdx < curIdx ? "back" : "forward";
          swap(() => {
            siblings.forEach((btn) => {
              const on = btn === viewBtn;
              if (btn.hasAttribute("aria-selected")) btn.setAttribute("aria-selected", on ? "true" : "false");
              if (btn.hasAttribute("aria-pressed")) btn.setAttribute("aria-pressed", on ? "true" : "false");
              const pid = btn.getAttribute("data-view-target") || btn.getAttribute("aria-controls");
              const pel = pid ? document.getElementById(pid) : null;
              if (pel) {
                pel.hidden = !on;
                pel.setAttribute("data-active", on ? "true" : "false");
              }
            });
          }, { dir, trigger: viewBtn });
        });
        return;
      }
    }

    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    const navBtn = e.target?.closest?.("[data-nav-href]");
    if (navBtn) {
      const rawUrl = navBtn.getAttribute("data-nav-href");
      if (!rawUrl || navBtn.hasAttribute("disabled")) return;
      e.preventDefault();
      go(rawUrl, { dir: navBtn.dataset.navDir || "forward", trigger: navBtn });
      return;
    }

    const anchor = e.target?.closest?.("a[href]");
    if (!anchor) return;
    if (anchor.hasAttribute("data-no-nav") || anchor.hasAttribute("download")) return;
    const targetAttr = (anchor.getAttribute("target") || "").toLowerCase();
    if (targetAttr && targetAttr !== "_self") return;
    const rawHref = (anchor.getAttribute("href") || "").trim();
    if (!rawHref || rawHref.startsWith("#")) return;
    if (/^(?:mailto:|tel:|javascript:|data:|blob:)/i.test(rawHref)) return;

    const targetUrl = resolveHref(rawHref);
    if (!targetUrl || !["http:", "https:", "file:"].includes(targetUrl.protocol)) return;
    if (
      targetUrl.origin === window.location.origin &&
      targetUrl.pathname === window.location.pathname &&
      targetUrl.search === window.location.search
    ) {
      return;
    }

    e.preventDefault();
    go(targetUrl.href, { dir: anchor.dataset.navDir || "forward", trigger: anchor });
  });

  function init() {
    ensureProgressBar();
    upgradeAll(document);
    if (!vtHandledReveal && boot.fromNav) {
      playPageArrival(boot.dir);
    }
    if ("MutationObserver" in window && document.body && !observer) {
      observer = new MutationObserver((mutations) => {
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (
              node.classList?.contains("timmy-slider") ||
              node.classList?.contains("timmy-dropdown") ||
              node.classList?.contains("timmy-dock-indicator") ||
              node.classList?.contains("timmy-nav-progress") ||
              node.classList?.contains("timmy-toast") ||
              node.classList?.contains("timmy-toast-viewport")
            ) {
              continue;
            }
            upgradeAll(node);
          }
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  const publicApi = {
    go,
    swap,
    setTheme,
    saveThemeState,
    toast,
    bindDock,
    upgradeDocks,
    bindSlider,
    upgradeSlider: bindSlider,
    upgradeSliders,
    upgradeSelect,
    upgradeSelects,
    upgradeDialog,
    upgradeDialogs,
    upgradeDetails,
    upgradeAll
  };

  window.TimmyUI = publicApi;
  window.TimmyNav = { go, swap, saveThemeState };
  window.TimmyDialog = { upgrade: upgradeDialog, upgradeAll: upgradeDialogs };
  window.TimmySelect = { upgrade: upgradeSelect, upgradeAll: upgradeSelects };
  window.TimmySlider = { bind: bindSlider, upgrade: bindSlider, upgradeAll: upgradeSliders };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
