(() => {
  "use strict";

  const story = document.querySelector("[data-gift-story]");
  const viewer = story.querySelector("[data-gift-viewer]");
  const slots = Array.from(story.querySelectorAll("[data-gift-slot]"));
  const hero = story.querySelector(".gift-story__hero");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const touchLayout = matchMedia("(pointer: coarse), (max-width: 700px)");
  const radians = Math.PI / 180;

  // The middle pose keeps the face readable during the transition.
  const rotations = [
    [-7.893, -22.959, 0],
    [-14, -10, 4],
    [6.909, -10.581, -2.95],
  ].map(angles => angles.map(angle => angle * radians));

  let ticket;
  let driver;
  let observer;
  let resizeObserver;
  let resizeFrame = 0;
  let points = [];
  let generation = 0;
  let stageWidth = 0;
  let storyTop = 0;
  let mounting = false;
  let unavailable = false;
  let mountTimer;

  function measure() {
    const bounds = story.getBoundingClientRect();
    storyTop = bounds.top + window.scrollY;
    const middle = hero.clientHeight / 2;
    points = slots.map((slot, index) => {
      const rect = slot.getBoundingClientRect();
      const y = rect.top - bounds.top + rect.height / 2;
      return { x: rect.left - bounds.left + rect.width / 2, y, width: rect.width, scroll: index ? y - middle : 0 };
    });
    points[1].scroll = Math.max(points[1].scroll, 1);
    points[2].scroll = Math.max(points[2].scroll, points[1].scroll + 1);
    stageWidth = Math.max(...points.map(point => point.width));
    const width = stageWidth / 0.88;
    const nextWidth = `${width}px`;
    const nextHeight = `${width * 0.63}px`;
    if (viewer.style.width !== nextWidth) viewer.style.width = nextWidth;
    if (viewer.style.height !== nextHeight) viewer.style.height = nextHeight;
  }

  function place(value) {
    const offset = value * points[2].scroll;
    const index = offset < points[1].scroll ? 0 : 1;
    const from = points[index];
    const to = points[index + 1];
    const fraction = (offset - from.scroll) / (to.scroll - from.scroll);
    const eased = fraction * fraction * (3 - 2 * fraction);
    const x = from.x + (to.x - from.x) * eased;
    const screenY = from.y - from.scroll + ((to.y - to.scroll) - (from.y - from.scroll)) * eased;
    const scale = (from.width + (to.width - from.width) * eased) / stageWidth;
    const angles = rotations[index].map((angle, axis) =>
      angle + (rotations[index + 1][axis] - angle) * eased,
    );
    viewer.style.transform = `translate3d(${x}px, ${offset + screenY}px, 0) translate(-50%, -50%) scale(${scale})`;
    ticket?.setScrollPose(angles, value);
    return angles;
  }

  function connectScroll() {
    let frame = 0;
    let viewportRefresh = true;
    const render = (now) => {
      frame = 0;
      const offset = window.scrollY - storyTop;
      place(Math.min(1, Math.max(0, offset / points[2].scroll)));
      if (viewportRefresh) {
        viewportRefresh = false;
        ticket?.refreshViewport();
      }
      ticket?.renderScrollFrame(now);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(render); };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return {
      refresh() {
        measure();
        viewportRefresh = true;
        onScroll();
      },
      destroy() {
        cancelAnimationFrame(frame);
        window.removeEventListener("scroll", onScroll);
      },
    };
  }

  function onRenderer({ detail: { state } }) {
    story.toggleAttribute("data-webgl", state === "webgl");
  }

  async function mount() {
    const attempt = ++generation;
    mounting = true;
    try {
      const { GiftTicket3D } = await import("./vendor/gift-ticket3d.js?v=8");
      if (attempt !== generation || reducedMotion.matches) return;
      measure();
      const initial = Math.min(1, Math.max(0, (window.scrollY - storyTop) / points[2].scroll));
      const initialRotation = place(initial);
      viewer.addEventListener("gift-ticket-renderer", onRenderer);
      ticket = new GiftTicket3D(viewer, {
        frontTexture: slots[0].querySelector("img").getAttribute("src"),
        backTexture: viewer.dataset.back,
        scrollTarget: story,
        rotationMode: "hybrid",
        initialRotation,
        initialLightTravel: initial,
        externalScroll: true,
        enableFloating: false,
        fieldOfView: 8,
      });
      driver = connectScroll();
      resizeObserver = new ResizeObserver(() => {
        resizeFrame ||= requestAnimationFrame(() => {
          resizeFrame = 0;
          driver?.refresh();
        });
      });
      for (const element of [story, ...slots]) resizeObserver.observe(element);
      if (!await ticket.ready && attempt === generation) {
        unavailable = true;
        releaseTicket();
      }
    } catch {
      if (attempt === generation) {
        unavailable = true;
        releaseTicket();
      }
    } finally {
      if (attempt === generation) mounting = false;
    }
  }

  function releaseTicket() {
    generation += 1;
    clearTimeout(mountTimer);
    mounting = false;
    resizeObserver?.disconnect();
    cancelAnimationFrame(resizeFrame);
    resizeFrame = 0;
    driver?.destroy();
    viewer.removeEventListener("gift-ticket-renderer", onRenderer);
    ticket?.destroy();
    story.removeAttribute("data-webgl");
    ticket = driver = undefined;
  }

  function unmount() {
    observer?.disconnect();
    releaseTicket();
  }

  function prepare() {
    unmount();
    if (reducedMotion.matches) return;
    observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        releaseTicket();
        return;
      }
      if (ticket || mounting || unavailable) return;
      if (touchLayout.matches) mountTimer = setTimeout(mount, 140);
      else mount();
    }, { rootMargin: "160px" });
    observer.observe(story);
  }

  reducedMotion.addEventListener("change", prepare);
  window.addEventListener("pagehide", unmount);
  window.addEventListener("pageshow", event => { if (event.persisted) prepare(); });
  prepare();
})();
