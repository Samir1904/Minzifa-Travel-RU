/* One native-position smooth scroller shared by all three pages. */
(() => {
  "use strict";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const nativeTouch = document.body.hasAttribute("data-native-touch-scroll")
    ? matchMedia("(pointer: coarse), (max-width: 700px)")
    : null;
  // Keep these three values together when tuning the site's scroll feel.
  const settings = Object.freeze({ wheelMultiplier: 0.99, duration: 1, anchorDuration: 1.5 });
  let lenis,
    tick,
    unsubscribe,
    printing = false;
  const easing = (t) => 1 - Math.pow(1 - t, 4);
  const destroy = () => {
    if (tick) window.gsap?.ticker.remove(tick);
    unsubscribe?.();
    lenis?.destroy();
    lenis = tick = unsubscribe = undefined;
  };
  const mount = () => {
    destroy();
    if (reduced.matches || nativeTouch?.matches || printing || !window.Lenis) return;
    lenis = new Lenis({
      duration: settings.duration,
      lerp: 0,
      easing,
      wheelMultiplier: settings.wheelMultiplier,
      smoothWheel: true,
      syncTouch: false,
      autoRaf: !window.gsap,
      anchors: false,
      autoToggle: true,
      stopInertiaOnNavigate: false,
      prevent: (node) =>
        !!node.closest(
          "dialog, textarea, select, .site-nav__menu, [data-lenis-prevent]",
        ),
    });
    if (window.gsap) {
      tick = (time) => lenis?.raf(time * 1000);
      window.gsap.ticker.add(tick);
      window.gsap.ticker.lagSmoothing(0);
    }
    unsubscribe = lenis.on("scroll", () => window.ScrollTrigger?.update());
  };
  const to = (target, { duration = settings.anchorDuration } = {}) => {
    if (lenis) {
      lenis.scrollTo(target, { duration, lerp: 0, easing, force: true });
      return;
    }

    const behavior = reduced.matches ? "instant" : "smooth";
    if (typeof target === "number") window.scrollTo({ top: target, behavior });
    else target.scrollIntoView({ behavior, block: "start" });
  };
  document.addEventListener("click", (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const a = event.target.closest("a[href]");
    if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self"))
      return;
    const url = new URL(a.href, location.href);
    const canonical = (p) =>
      p.replace(/\/index(?:\.html)?$/, "/").replace(/\.html$/, "");
    if (
      !url.hash ||
      url.origin !== location.origin ||
      canonical(url.pathname) !== canonical(location.pathname) ||
      url.search !== location.search
    )
      return;
    let target;
    try {
      target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    } catch {
      return;
    }
    if (!target || target.tagName === "DIALOG") return;
    event.preventDefault();
    if (location.hash !== url.hash) history.pushState(null, "", url.hash);
    if (!target.hasAttribute("tabindex")) {
      target.tabIndex = -1;
      target.addEventListener(
        "blur",
        () => target.removeAttribute("tabindex"),
        { once: true },
      );
    }
    target.focus({ preventScroll: true });
    to(target);
  });
  reduced.addEventListener("change", mount);
  nativeTouch?.addEventListener("change", mount);
  window.addEventListener("beforeprint", () => {
    printing = true;
    destroy();
  });
  window.addEventListener("afterprint", () => {
    printing = false;
    mount();
  });
  window.addEventListener("pagehide", destroy);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) mount();
  });
  window.MinzifaScroll = { to, destroy, mount, settings };
  mount();
})();
