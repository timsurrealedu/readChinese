/* Timmy's Touch v6.4.2: GPU-Light, Dramatic Physical UX Runtime (timmy-ui.js)
   Auto-upgrades pages, routes, tabs/docks, GPU sliders, dropdowns, modals, checklists, details,
   theme switches, FLIP lists, auto-hide navbars, predictive back, and toasts. */
(() => {
  const root = document.documentElement;
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
  const NAME_PREFIX = "timmy-nav:";
  const THEME_KEY = "timmy-theme";
  const CUSTOM_KEY = "timmy-custom-seeds";
  const DIR_KEY = "timmy-nav-dir";
  const TS_KEY = "timmy-nav-ts";

  const PAGE_EXIT_MS = 115;
  const PAGE_ENTER_MS = 360;
  const PANEL_OUT_MS = 140;
  const PANEL_IN_MS = 280;
  const PANEL_IN_DELAY_MS = 75;
  const SINGLE_OUT_MS = 95;
  const DIALOG_EXIT_MS = 185;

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
  let customBackHandler = null;
  let isReplayingBack = false;
  const backHistory = [];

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

  function syncReducedMotionAttr() {
    root.dataset.reducedMotion = isReducedMotion() ? "true" : "false";
  }
  syncReducedMotionAttr();
  reducedMotionQuery.addEventListener?.("change", syncReducedMotionAttr);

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
    state.heightAnim?.cancel();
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
      if (stageEl && typeof stageEl.animate === "function") {
        const panel = findVisibleDirectPanel(stageEl) || stageEl;
        panel.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 130, easing: "ease-out" });
      }
      requestAnimationFrame(() => {
        resyncUnpositionedDocks(stageEl || document);
        upgradeReveals(stageEl || document);
      });
      delete root.dataset.timmySwapping;
      finishProgress();
      return;
    }

    const prevPanel = findVisibleDirectPanel(stageEl);
    let prevMetrics = null;
    if (prevPanel) {
      const prevRect = prevPanel.getBoundingClientRect();
      const stageRect = stageEl.getBoundingClientRect();
      prevMetrics = {
        relTop: prevRect.top - stageRect.top,
        relLeft: prevRect.left - stageRect.left,
        width: prevRect.width,
        prevStageH: stageRect.height,
        display: getComputedStyle(prevPanel).display,
        prevCss: prevPanel.style.cssText
      };
    }

    const outX = dir === "back" ? "14px" : "-14px";
    const inX = dir === "back" ? "-18px" : "18px";
    const swapState = {
      outAnim: null,
      inAnim: null,
      heightAnim: null,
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
      root.dataset.timmySwapping = "true";
      mutateFn();
      const nextPanel = findVisibleDirectPanel(stageEl);

      if (nextPanel && prevPanel !== nextPanel) {
        const nextStageH = stageEl.getBoundingClientRect().height;
        const stageWasStatic = getComputedStyle(stageEl).position === "static";
        const prevStagePos = stageEl.style.position;
        const prevStageOverflow = stageEl.style.overflow;
        const prevStageHeight = stageEl.style.height;

        if (stageWasStatic) {
          stageEl.style.position = "relative";
        }
        stageEl.style.overflow = "hidden";
        swapState.restoreStage = () => {
          if (stageWasStatic) stageEl.style.position = prevStagePos;
          stageEl.style.overflow = prevStageOverflow;
          stageEl.style.height = prevStageHeight;
        };

        if (Math.abs(nextStageH - prevMetrics.prevStageH) > 2) {
          const hAnim = stageEl.animate(
            [
              { height: `${prevMetrics.prevStageH.toFixed(1)}px` },
              { height: `${nextStageH.toFixed(1)}px` }
            ],
            {
              duration: PANEL_IN_MS + PANEL_IN_DELAY_MS,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "forwards"
            }
          );
          swapState.heightAnim = hAnim;
          hAnim.onfinish = () => {
            hAnim.cancel();
            stageEl.style.height = prevStageHeight;
          };
        }

        prevPanel.dataset.timmySwappingOut = "true";
        prevPanel.style.position = "absolute";
        prevPanel.style.top = `${prevMetrics.relTop.toFixed(1)}px`;
        prevPanel.style.left = `${prevMetrics.relLeft.toFixed(1)}px`;
        prevPanel.style.width = `${prevMetrics.width.toFixed(1)}px`;
        prevPanel.style.margin = "0";
        prevPanel.style.display = prevMetrics.display || "block";
        prevPanel.style.pointerEvents = "none";
        prevPanel.style.zIndex = "0";
        const prevPanelRef = prevPanel;
        swapState.restorePrev = () => {
          delete prevPanelRef.dataset.timmySwappingOut;
          prevPanelRef.style.cssText = prevMetrics.prevCss;
        };

        prevPanel.style.willChange = "transform, opacity";
        nextPanel.style.willChange = "transform, opacity";

        const outAnim = prevPanel.animate(
          [
            { opacity: 1, transform: "translate3d(0, 0, 0)" },
            { opacity: 0, transform: `translate3d(${outX}, 0, 0)` }
          ],
          { duration: PANEL_OUT_MS, easing: "cubic-bezier(0.32, 0, 0.2, 1)", fill: "forwards" }
        );
        swapState.outAnim = outAnim;
        outAnim.onfinish = () => {
          outAnim.cancel();
          swapState.restorePrev?.();
          swapState.restorePrev = null;
        };

        const inAnim = nextPanel.animate(
          [
            { opacity: 0, transform: `translate3d(${inX}, 0, 0) scale(0.992)` },
            { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }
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
          nextPanel.style.willChange = "auto";
          swapState.heightAnim?.cancel();
          swapState.restoreStage?.();
          swapState.restoreStage = null;
          finalize();
        };
        inAnim.oncancel = () => {
          nextPanel.style.willChange = "auto";
          swapState.heightAnim?.cancel();
          swapState.restorePrev?.();
          swapState.restorePrev = null;
          swapState.restoreStage?.();
          swapState.restoreStage = null;
        };
        requestAnimationFrame(() => {
          resyncUnpositionedDocks(stageEl);
          upgradeReveals(nextPanel);
        });
        return;
      }

      // Single visible panel mutated in place
      const panelCount = stageEl.querySelectorAll(":scope > [role='tabpanel'], :scope > .timmy-view, :scope > [data-timmy-view], :scope > .tab-panel").length;
      if (nextPanel && prevPanel === nextPanel && panelCount > 1) {
        finalize();
        return;
      }
      const beforeSiblings = captureFollowingSiblings(stageEl);
      playSiblingFlips(beforeSiblings, swapState);
      const targetEl = nextPanel || stageEl;
      const inAnim = targetEl.animate(
        [
          { opacity: 0, transform: `translate3d(${inX}, 0, 0) scale(0.985)` },
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }
        ],
        { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
      );
      swapState.inAnim = inAnim;
      inAnim.onfinish = finalize;
      inAnim.oncancel = finalize;
      requestAnimationFrame(() => {
        resyncUnpositionedDocks(stageEl);
        upgradeReveals(targetEl);
      });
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
      confirm(originEl);
      vt.finished.finally(() => {
        delete root.dataset.vtKind;
      });
    } else {
      commit();
    }
  }

  /* ------------------------------------------------------------------------
     FLIP List Transitions, Micro-Feedback (shake / confirm), & Frosted Toasts
     ------------------------------------------------------------------------ */
  function flip(container, mutateFn, opts = {}) {
    if (!container || typeof mutateFn !== "function") return;
    if (isReducedMotion() || typeof Element.prototype.animate !== "function") {
      mutateFn();
      return;
    }
    const sel = opts.selector || ":scope > *";
    const dur = opts.duration || 360;
    const before = new Map();
    container.querySelectorAll(sel).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) before.set(el, r);
    });
    mutateFn();
    before.forEach((prevRect, el) => {
      if (!el.isConnected) return;
      const nextRect = el.getBoundingClientRect();
      const dx = prevRect.left - nextRect.left;
      const dy = prevRect.top - nextRect.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        el.animate(
          [
            { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)` },
            { transform: "translate3d(0, 0, 0)" }
          ],
          { duration: dur, easing: "cubic-bezier(0.22, 1.14, 0.36, 1)" }
        );
      }
    });
  }

  function shake(el) {
    if (!el || typeof el.animate !== "function") return;
    window.clearTimeout(el._timmyShakeTimer);
    el.classList.add("timmy-is-shaking");
    el._timmyShakeTimer = window.setTimeout(() => {
      el.classList.remove("timmy-is-shaking");
    }, 440);
    if (isReducedMotion()) {
      el.animate([{ opacity: 0.72 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
      return;
    }
    el.animate(
      [
        { transform: "translate3d(0, 0, 0) rotate(0deg)" },
        { transform: "translate3d(-11px, 0, 0) rotate(-1.2deg)" },
        { transform: "translate3d(9px, 0, 0) rotate(1deg)" },
        { transform: "translate3d(-6px, 0, 0) rotate(-0.6deg)" },
        { transform: "translate3d(3.5px, 0, 0) rotate(0.3deg)" },
        { transform: "translate3d(0, 0, 0) rotate(0deg)" }
      ],
      { duration: 360, easing: "ease-in-out" }
    );
  }

  function confirm(el) {
    if (!el || typeof el.animate !== "function" || isReducedMotion()) return;
    el.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.12, 0.94)" },
        { transform: "scale(0.96, 1.06)" },
        { transform: "scale(1)" }
      ],
      { duration: 380, easing: "cubic-bezier(0.22, 1.15, 0.36, 1)" }
    );
  }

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
    const el = document.createElement("div");
    el.className = "timmy-toast timmy-frosted-glass";
    el.textContent = message;
    flip(viewport, () => {
      while (viewport.children.length >= 3) {
        viewport.firstElementChild?.remove();
      }
      viewport.appendChild(el);
    }, { duration: 300 });
    window.setTimeout(() => {
      el.classList.add("is-leaving");
      window.setTimeout(() => {
        flip(viewport, () => el.remove(), { duration: 260 });
      }, 170);
    }, 2300);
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
    const cs = getComputedStyle(dockEl);
    if (cs.position === "static" && cs.display !== "none" && !dockEl.classList.contains("timmy-bottom-nav")) {
      dockEl.style.position = "relative";
    }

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

    const K_POS = 420;
    const C_POS = 23;
    const K_JELLY = 460;
    const C_JELLY = 20;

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

      let sx = 1 + pressAmt * 0.085;
      let sy = 1 - pressAmt * 0.115;
      if (horizDom && speedX > 0.01) {
        sx += speedX * 0.22;
        sy -= speedX * 0.13;
      } else if (!horizDom && speedY > 0.01) {
        sy += speedY * 0.22;
        sx -= speedY * 0.13;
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
          1 + pressAmt * 0.085,
          1 - pressAmt * 0.115
        );
        indicator.style.willChange = "auto";
        return;
      }
      rafId = requestAnimationFrame(stepDockSpring);
    }

    function kickDockSpring() {
      if (!rafId) {
        lastTs = 0;
        indicator.style.willChange = "transform";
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
      }, 1200);
    };

    dockEl.addEventListener("pointerdown", (e) => {
      const btn = e.target?.closest?.("button, a, [role='tab']");
      if (!btn || !dockEl.contains(btn) || btn === indicator || btn.disabled) return;
      if (btn.matches(activeSelector)) return;
      if (isReducedMotion() || curX === null) return;
      pressTarget = 1;
      const btnX = btn.offsetLeft;
      const diffX = btnX - curX;
      if (Math.abs(diffX) > 4) {
        const lean = Math.max(-10, Math.min(10, Math.sign(diffX) * Math.min(10, Math.abs(diffX) * 0.12)));
        velX += lean * 26;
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
      inputEl.parentNode.insertBefore(wrap, inputEl);
      wrap.appendChild(inputEl);
    }
    if (wrap && !wrap.querySelector(".timmy-slider-stage")) {
      const stage = document.createElement("span");
      stage.className = "timmy-slider-stage";
      stage.setAttribute("aria-hidden", "true");
      stage.innerHTML =
        '<span class="timmy-slider-track"><span class="timmy-slider-fill"></span></span>' +
        '<span class="timmy-slider-thumb"></span>' +
        '<span class="timmy-slider-bubble"></span>';
      wrap.insertBefore(stage, inputEl);
    }

    const stageEl = wrap?.querySelector(".timmy-slider-stage");
    const fillEl = wrap?.querySelector(".timmy-slider-fill");
    const thumbEl = wrap?.querySelector(".timmy-slider-thumb");
    const bubble = wrap?.querySelector(".timmy-slider-bubble");
    let config = { formatBubble: opts.formatBubble || null, onFrame: opts.onFrame || null };
    let stageWidth = stageEl ? stageEl.getBoundingClientRect().width : 0;
    let lastBubbleText = "";

    if (stageEl && "ResizeObserver" in window) {
      new ResizeObserver(() => {
        stageWidth = stageEl.getBoundingClientRect().width;
        paint(currentP, Number(inputEl.value), 1, 1, 0);
      }).observe(stageEl);
    }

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
    const STIFFNESS = 360;
    const DAMPING = 17;

    function paint(p, rawVal, sx, sy, tiltDeg) {
      const clamped = Math.max(0, Math.min(1, p));
      if (wrap) {
        if (stageWidth > 0 && thumbEl && fillEl) {
          if (wrap.dataset.gpuSlider !== "true") wrap.dataset.gpuSlider = "true";
          const px = p * stageWidth;
          fillEl.style.transform = `scaleX(${clamped.toFixed(4)})`;
          thumbEl.style.translate = `calc(${px.toFixed(2)}px - 50%) -50%`;
          thumbEl.style.scale = `${sx.toFixed(3)} ${sy.toFixed(3)}`;
          if (bubble) {
            bubble.style.translate = `calc(${px.toFixed(2)}px - 50%) 0px`;
            bubble.style.rotate = `${tiltDeg.toFixed(1)}deg`;
          }
        } else {
          wrap.style.setProperty("--slider-p", p.toFixed(4));
          wrap.style.setProperty("--slider-fill-p", clamped.toFixed(4));
          wrap.style.setProperty("--thumb-sx", sx.toFixed(3));
          wrap.style.setProperty("--thumb-sy", sy.toFixed(3));
          wrap.style.setProperty("--bubble-tilt", `${tiltDeg.toFixed(1)}deg`);
        }
      }
      if (bubble) {
        const nextText = config.formatBubble
          ? config.formatBubble(rawVal, p)
          : defaultFormatBubble(inputEl, rawVal);
        if (nextText !== lastBubbleText) {
          lastBubbleText = nextText;
          bubble.textContent = nextText;
        }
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
      const baseScale = isDragging ? 1.15 : 1;
      const speed = Math.min(1, Math.abs(velP) / 3.4);
      const sx = baseScale + speed * 0.18;
      const sy = baseScale - speed * 0.11;
      const tilt = Math.max(-14, Math.min(14, -velP * 6.5));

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
      if (!stageWidth && stageEl) stageWidth = stageEl.getBoundingClientRect().width;
      if (!isReducedMotion()) {
        paint(currentP, Number(inputEl.value), 1.15, 1.15, 0);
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

    /* Mobile Bottom Sheet swipe-down-to-dismiss (<= 640px) */
    let sheetStartY = 0;
    let sheetDy = 0;
    let sheetDragging = false;

    const startSheetDrag = (y, target) => {
      if (window.innerWidth > 640 || !dialog.open || isClosing) return false;
      const rect = dialog.getBoundingClientRect();
      const inHandle = Boolean(target?.closest?.(".timmy-sheet-handle")) || y - rect.top <= 56;
      if (!inHandle) return false;
      sheetDragging = true;
      sheetStartY = y;
      sheetDy = 0;
      dialog.style.transition = "none";
      return true;
    };

    const moveSheetDrag = (y) => {
      if (!sheetDragging) return;
      sheetDy = Math.max(0, y - sheetStartY);
      dialog.style.transform = `translate3d(0, ${sheetDy.toFixed(1)}px, 0)`;
    };

    const endSheetDrag = () => {
      if (!sheetDragging) return;
      sheetDragging = false;
      dialog.style.transition = "";
      dialog.style.transform = "";
      if (sheetDy > 90) {
        dialog.close();
      }
      sheetDy = 0;
    };

    dialog.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) startSheetDrag(e.touches[0].clientY, e.target);
      },
      { passive: true }
    );
    dialog.addEventListener(
      "touchmove",
      (e) => {
        if (sheetDragging && e.touches.length === 1) moveSheetDrag(e.touches[0].clientY);
      },
      { passive: true }
    );
    dialog.addEventListener("touchend", endSheetDrag, { passive: true });
    dialog.addEventListener("touchcancel", endSheetDrag, { passive: true });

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
        const bodyEl = details.querySelector(".timmy-details-body") || summary.nextElementSibling;
        bodyEl?.animate?.(
          [
            { opacity: 0, transform: "translate3d(0, -14px, 0) scale(0.96)" },
            { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }
          ],
          { duration: 340, easing: "cubic-bezier(0.22, 1.08, 0.36, 1)" }
        );
        anim = details.animate([{ height: startH }, { height: endH }], {
          duration: 320,
          easing: "cubic-bezier(0.22, 1.08, 0.36, 1)"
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
        const bodyEl = details.querySelector(".timmy-details-body") || summary.nextElementSibling;
        bodyEl?.animate?.(
          [
            { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
            { opacity: 0, transform: "translate3d(0, -8px, 0) scale(0.97)" }
          ],
          { duration: 140, easing: "cubic-bezier(0.4, 0, 1, 1)" }
        );
        anim = details.animate([{ height: startH }, { height: endH }], {
          duration: 185,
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

  /* ------------------------------------------------------------------------
     Progressive Viewport Reveals, Stagger (<= 320ms), & Fine-Pointer Glint/Magnetic
     ------------------------------------------------------------------------ */
  let revealObserver = null;

  function showRevealTarget(el, delayMs = 0) {
    if (!el || el.dataset.timmyReveal === "shown") return;
    if (delayMs > 0 && !isReducedMotion()) {
      el.style.setProperty("--timmy-reveal-delay", `${Math.round(delayMs)}ms`);
    } else {
      el.style.removeProperty("--timmy-reveal-delay");
    }
    el.dataset.timmyReveal = "shown";
  }

  function revealNode(target) {
    if (!target) return;
    if (target.hasAttribute("data-timmy-stagger")) {
      const items = Array.from(target.children).filter((c) => c.nodeType === 1);
      const count = Math.max(1, items.length);
      const step = Math.min(42, 280 / count);
      items.forEach((child, idx) => {
        showRevealTarget(child, idx * step);
      });
      target.dataset.timmyStaggerDone = "true";
      return;
    }
    showRevealTarget(target, Number(target.dataset.timmyRevealDelay || 0));
  }

  function ensureRevealObserver() {
    if (revealObserver || !("IntersectionObserver" in window)) return revealObserver;
    revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          revealObserver.unobserve(entry.target);
          revealNode(entry.target);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -24px 0px" }
    );
    return revealObserver;
  }

  function upgradeReveals(rootNode = document) {
    if (!rootNode) return;
    const targets = [];
    const sel = "[data-timmy-reveal], [data-timmy-stagger]";
    if (rootNode.matches?.(sel)) targets.push(rootNode);
    rootNode.querySelectorAll?.(sel).forEach((el) => targets.push(el));
    if (!targets.length) return;

    const vh = window.innerHeight || 800;
    const io = ensureRevealObserver();
    for (const el of targets) {
      if (el.dataset.timmyReveal === "shown" || el.dataset.timmyStaggerDone === "true") continue;
      if (el.hasAttribute("data-timmy-stagger")) {
        Array.from(el.children).forEach((child) => {
          if (child.nodeType === 1 && !child.dataset.timmyReveal) {
            child.dataset.timmyReveal = "pending";
          }
        });
      } else if (!el.dataset.timmyReveal) {
        el.dataset.timmyReveal = "pending";
      }

      const rect = el.getBoundingClientRect();
      if (!io || isReducedMotion() || (rect.top < vh * 0.96 && rect.bottom > 0)) {
        revealNode(el);
      } else {
        io.observe(el);
      }
    }
  }

  /* ------------------------------------------------------------------------
     v6.4.0 Auto-Hide Mobile Navbar & Google Pixel Predictive Back Gesture
     ------------------------------------------------------------------------ */
  let navScrollBound = false;
  let navLastY = window.scrollY || 0;
  let navTicking = false;

  function updateAutoHideNavbars() {
    navTicking = false;
    const navs = document.querySelectorAll(
      ".timmy-navbar[data-auto-hide='true'], [data-timmy-navbar][data-auto-hide='true'], .timmy-bottom-nav[data-auto-hide='true']"
    );
    if (!navs.length) return;
    const y = Math.max(0, window.scrollY || window.pageYOffset || 0);
    const delta = y - navLastY;
    navs.forEach((nav) => {
      if (y > 16) nav.dataset.navCondensed = "true";
      else delete nav.dataset.navCondensed;

      if (y <= 32) {
        delete nav.dataset.navHidden;
      } else if (delta > 12 && y > 64) {
        nav.dataset.navHidden = "true";
      } else if (delta < -12) {
        delete nav.dataset.navHidden;
      }
    });
    if (Math.abs(delta) > 12 || y <= 32) {
      navLastY = y;
    }
  }

  function upgradeAutoHideNavbars(rootNode = document) {
    const hasNav = rootNode.querySelector?.(
      ".timmy-navbar[data-auto-hide='true'], [data-timmy-navbar][data-auto-hide='true'], .timmy-bottom-nav[data-auto-hide='true']"
    );
    if (!hasNav || navScrollBound) return;
    navScrollBound = true;
    navLastY = Math.max(0, window.scrollY || window.pageYOffset || 0);
    window.addEventListener(
      "scroll",
      () => {
        if (navTicking) return;
        navTicking = true;
        requestAnimationFrame(updateAutoHideNavbars);
      },
      { passive: true }
    );
  }

  function setBackHandler(fn) {
    customBackHandler = typeof fn === "function" ? fn : null;
  }

  function triggerBack() {
    const openDialogs = Array.from(document.querySelectorAll("dialog[open]"));
    if (openDialogs.length) {
      const topDialog = openDialogs[openDialogs.length - 1];
      topDialog.close();
      return true;
    }
    if (typeof customBackHandler === "function") {
      const handled = customBackHandler();
      if (handled !== false) return true;
    }
    while (backHistory.length) {
      const prevBtn = backHistory.pop();
      if (prevBtn && document.contains(prevBtn)) {
        isReplayingBack = true;
        try {
          prevBtn.click();
        } finally {
          queueMicrotask(() => {
            isReplayingBack = false;
          });
        }
        return true;
      }
    }
    if (window.history.length > 1) {
      window.history.back();
      return true;
    }
    return false;
  }

  let predictiveBackInit = false;
  function initPredictiveBack() {
    if (predictiveBackInit || !document.body) return;
    predictiveBackInit = true;

    const EDGE_PX = 28;
    const COMMIT_P = 0.45;
    let backdropEl = null;
    let pillEl = null;
    let active = false;
    let decided = false;
    let startX = 0;
    let startY = 0;
    let curX = 0;
    let curY = 0;
    let raf = 0;
    let wasReady = false;
    let stageEl = null;

    const ensureOverlay = () => {
      if (!backdropEl) {
        backdropEl = document.createElement("div");
        backdropEl.className = "timmy-back-backdrop";
        backdropEl.setAttribute("aria-hidden", "true");
        document.body.appendChild(backdropEl);
      }
      if (!pillEl) {
        pillEl = document.createElement("div");
        pillEl.className = "timmy-back-pill";
        pillEl.setAttribute("aria-hidden", "true");
        pillEl.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/></svg>';
        document.body.appendChild(pillEl);
      }
    };

    const resolveStage = () =>
      document.querySelector("[data-timmy-stage], .timmy-main, main") || document.body;

    const paintFrame = () => {
      raf = 0;
      if (!active || !decided) return;
      const dx = Math.max(0, curX - startX);
      const dy = curY - startY;
      const maxDrag = Math.min(260, Math.max(150, window.innerWidth * 0.45));
      const p = Math.max(0, Math.min(1, dx / maxDrag));
      const ready = p >= COMMIT_P;

      if (ready && !wasReady) {
        wasReady = true;
        pillEl?.classList.add("is-ready");
        if (typeof navigator.vibrate === "function") {
          try {
            navigator.vibrate(10);
          } catch {}
        }
      } else if (!ready && wasReady) {
        wasReady = false;
        pillEl?.classList.remove("is-ready");
      }

      if (!isReducedMotion() && stageEl) {
        const scale = 1 - p * 0.09;
        const tx = p * 26;
        const ty = Math.max(-20, Math.min(20, dy * 0.16));
        const radius = (p * 24).toFixed(1);
        stageEl.style.transformOrigin = "center center";
        stageEl.style.transition = "none";
        stageEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
        stageEl.style.borderRadius = `${radius}px`;
      }

      if (backdropEl) {
        backdropEl.style.opacity = (p * 0.24).toFixed(3);
      }
      if (pillEl) {
        const pillX = -20 + p * 34;
        const pillScale = 0.82 + p * 0.22;
        pillEl.style.transition = "none";
        pillEl.style.opacity = Math.min(1, p * 2.2).toFixed(3);
        pillEl.style.transform = `translate3d(${pillX.toFixed(1)}px, -50%, 0) scale(${pillScale.toFixed(3)})`;
      }
    };

    const finishGesture = (commit) => {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      const hadDecided = decided;
      active = false;
      decided = false;
      wasReady = false;

      if (hadDecided && stageEl) {
        stageEl.style.transition = isReducedMotion()
          ? "opacity 140ms ease-out"
          : "transform var(--dur-spring) var(--spring-snappy), border-radius var(--dur-fluid) var(--ease-out-expo)";
        stageEl.style.transform = "";
        stageEl.style.borderRadius = "";
        window.setTimeout(() => {
          if (stageEl) {
            stageEl.style.transition = "";
            stageEl.style.transformOrigin = "";
          }
        }, 320);
      }
      if (backdropEl) {
        backdropEl.style.opacity = "0";
      }
      if (pillEl) {
        pillEl.style.transition =
          "transform var(--dur-fast) var(--ease-out-expo), opacity var(--dur-fast) var(--ease-out-expo)";
        pillEl.style.opacity = "0";
        pillEl.style.transform = "translate3d(-24px, -50%, 0) scale(0.82)";
        pillEl.classList.remove("is-ready");
      }
      if (commit && hadDecided) {
        triggerBack();
      }
    };

    const onStart = (x, y) => {
      if (x > EDGE_PX) return;
      active = true;
      decided = false;
      wasReady = false;
      startX = curX = x;
      startY = curY = y;
      stageEl = resolveStage();
    };

    const onMove = (x, y) => {
      if (!active) return;
      curX = x;
      curY = y;
      const dx = curX - startX;
      const dy = curY - startY;
      if (!decided) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > dx) {
          active = false;
          return;
        }
        if (dx > 8 && dx > Math.abs(dy) * 1.15) {
          decided = true;
          ensureOverlay();
        } else {
          return;
        }
      }
      if (!raf) raf = requestAnimationFrame(paintFrame);
    };

    const onEnd = () => {
      if (!active) return;
      const dx = Math.max(0, curX - startX);
      const maxDrag = Math.min(260, Math.max(150, window.innerWidth * 0.45));
      const commit = decided && dx / maxDrag >= COMMIT_P;
      finishGesture(commit);
    };

    window.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) onStart(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: true }
    );
    window.addEventListener(
      "touchmove",
      (e) => {
        if (active && e.touches.length === 1) onMove(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: true }
    );
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", () => finishGesture(false), { passive: true });

    /* Optional pointer edge-drag for desktop showcase testing (opt-in via data-predictive-back-pointer="true") */
    window.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (root.dataset.predictiveBackPointer !== "true") return;
      onStart(e.clientX, e.clientY);
    });
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || !active) return;
      onMove(e.clientX, e.clientY);
    });
    window.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "mouse" || !active) return;
      onEnd();
    });
    window.addEventListener("pointercancel", () => {
      if (active) finishGesture(false);
    });
  }

  function upgradeAll(rootNode = document) {
    upgradeDocks(rootNode);
    upgradeSliders(rootNode);
    upgradeDialogs(rootNode);
    upgradeSelects(rootNode);
    upgradeDetails(rootNode);
    upgradeReveals(rootNode);
    upgradeAutoHideNavbars(rootNode);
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
        const isAlreadyActive =
          (viewBtn.getAttribute("aria-selected") === "true" || viewBtn.getAttribute("aria-pressed") === "true") &&
          !targetPanel.hidden &&
          targetPanel.getAttribute("data-active") !== "false";
        if (isAlreadyActive) return;

        const prevSelected = viewBtn.getAttribute("aria-selected");
        const siblings = Array.from(viewBtn.parentElement?.children || []).filter((el) =>
          el.matches("[data-view-target], [role='tab']")
        );
        const curIdx = siblings.findIndex((el) => el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-pressed") === "true");
        const nextIdx = siblings.indexOf(viewBtn);
        const prevBtn = curIdx >= 0 ? siblings[curIdx] : null;
        if (!isReplayingBack && prevBtn && prevBtn !== viewBtn) {
          backHistory.push(prevBtn);
          if (backHistory.length > 24) backHistory.shift();
        }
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
    if (root.dataset.timmySpa === "true" || anchor.closest("[data-timmy-spa-nav='true']")) return;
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
    initPredictiveBack();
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
    flip,
    shake,
    confirm,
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
    upgradeReveals,
    upgradeAutoHideNavbars,
    setBackHandler,
    triggerBack,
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
