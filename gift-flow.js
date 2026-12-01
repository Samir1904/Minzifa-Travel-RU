(() => {
  "use strict";

  const flow = document.querySelector("[data-gift-flow]");
  const source = flow.querySelector("[data-gift-source]");
  const how = flow.querySelector(".gift-how");
  const howTicket = how.querySelector("[data-gift-how-ticket]");
  const howRail = how.querySelector(".gift-how__rail");
  const steps = Array.from(how.querySelectorAll(".gift-how__step"));
  const preview = flow.querySelector(".gift-order__preview");
  const poster = preview.querySelector("img");
  const turn = preview.querySelector("[data-gift-turn]");
  const order = flow.querySelector("#gift-order");
  const form = order.querySelector("form");
  const viewer = flow.querySelector("[data-gift-flow-viewer]");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const scrollableSteps = matchMedia("(max-width: 700px)");
  const touchLayout = matchMedia("(pointer: coarse), (max-width: 700px)");
  const travels = () => !reducedMotion.matches;
  const poses = [[0, 0, 0], [0.22, -0.14, -0.055], [Math.PI, 0, 0]];
  const frontUrls = new Map(Array.from(form.querySelectorAll('input[name="giftChoice"]'), input =>
    [input.value, input.closest("label").querySelector("img").getAttribute("src")],
  ));
  const images = new Map();
  const activeSections = new Set();

  let artwork;
  let resources;
  let ticket;
  let scrollFrame = 0;
  let resizeObserver;
  let resizeFrame = 0;
  let lifecycle;
  let epoch = 0;
  let mounting = false;
  let disposed = false;
  let rendererUnavailable = false;
  let docked = false;
  let frontChoice = "";
  let requestedFront = "";
  let layout;
  let viewportRefresh = false;
  let paintFrame = 0;
  let mountTimer;

  function readOrder() {
    return {
      denomination: form.elements.giftChoice.value || "custom",
      recipient: form.elements.recipient.value,
      sender: form.elements.sender.value,
      message: form.elements.message.value,
    };
  }

  function loadImage(url) {
    if (!images.has(url)) {
      const image = new Image();
      image.src = url;
      images.set(url, image.decode().then(() => image));
    }
    return images.get(url);
  }

  function loadArtwork() {
    resources ??= Promise.all([
      import("./vendor/gift-ticket3d.js?v=9"),
      loadImage(poster.getAttribute("src")),
      loadImage(source.getAttribute("src")),
      document.fonts.load('400 42px "Playfair Display"').catch(() => []),
      document.fonts.load("400 40px Inter").catch(() => []),
    ]).then(([runtime, backImage, frontImage]) => {
      const back = runtime.createGiftBackArtwork(backImage);
      const front = document.createElement("canvas");
      front.width = back.canvas.width;
      front.height = back.canvas.height;
      const context = front.getContext("2d");
      context.drawImage(frontImage, 0, 0, front.width, front.height);
      back.canvas.className = "gift-order__artwork";
      back.canvas.setAttribute("aria-hidden", "true");
      frontChoice = requestedFront = "custom";
      artwork = { Ticket: runtime.GiftTicket3D, back, front, context };
      return artwork;
    });
    return resources;
  }

  function paint() {
    paintFrame = 0;
    if (!artwork) return;
    const selection = readOrder();
    if (artwork.back.draw(selection)) ticket?.refreshArtwork({ back: true });

    const choice = docked || !travels() ? selection.denomination : "custom";
    if (choice === requestedFront) return;
    requestedFront = choice;
    if (choice === frontChoice) return;
    const url = choice === "custom" ? source.getAttribute("src") : frontUrls.get(choice);
    loadImage(url).then(image => {
      if (choice !== requestedFront || !artwork) return;
      const { context, front } = artwork;
      context.clearRect(0, 0, front.width, front.height);
      context.drawImage(image, 0, 0, front.width, front.height);
      frontChoice = choice;
      ticket?.refreshArtwork({ front: true });
    }).catch(() => {
      if (requestedFront === choice) requestedFront = frontChoice;
    });
  }

  function queuePaint() {
    paintFrame ||= requestAnimationFrame(paint);
  }

  function updatePresentation() {
    const live = viewer.dataset.renderer === "webgl";
    flow.toggleAttribute("data-flow-moving", live && travels());
    flow.toggleAttribute("data-flow-preview", live);
    flow.toggleAttribute("data-flow-docked", live && docked);
    turn.hidden = !live || !docked;
    if (!artwork) return;
    const canvas = artwork.back.canvas;
    preview.toggleAttribute("data-composed", !live);
    if (!live && !canvas.isConnected) preview.prepend(canvas);
    if (live && canvas.isConnected) canvas.remove();
  }

  function setDocked(value) {
    if (value === docked) return;
    docked = value;
    if (ticket) {
      ticket.setMode(value ? "drag" : "scroll");
      if (value) ticket.showView("back");
    }
    queuePaint();
    updatePresentation();
  }

  function measure() {
    const frame = flow.getBoundingClientRect();
    const height = how.clientHeight;
    const offsets = [0.66, 0.47, 0.56];
    const points = [source, howTicket, preview].map((element, index) => {
      const rect = element.getBoundingClientRect();
      const x = rect.left - frame.left + rect.width / 2;
      const y = rect.top - frame.top + rect.height / 2;
      return { x, y, width: rect.width, stop: y - height * offsets[index] };
    });
    points[1].stop = Math.max(points[1].stop, points[0].stop + 1);
    const anchorInset = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0)
      + (parseFloat(getComputedStyle(order).scrollMarginTop) || 0);
    const orderAnchor = Math.floor(order.getBoundingClientRect().top - frame.top - anchorInset) - 1;
    // Both the direct order link and a normal scroll need to reach the docked pose.
    points[2].stop = Math.max(Math.min(points[2].stop, orderAnchor), points[1].stop + 1);
    const base = Math.max(...points.map(point => point.width));
    layout = { points, base, top: frame.top + window.scrollY };
    viewportRefresh = true;
    const nextWidth = `${base / 0.88}px`;
    const nextHeight = `${base / 0.88 * 0.63}px`;
    if (viewer.style.width !== nextWidth) viewer.style.width = nextWidth;
    if (viewer.style.height !== nextHeight) viewer.style.height = nextHeight;
  }

  function place(offset) {
    const { points, base } = layout;
    const index = offset < points[1].stop ? 0 : 1;
    const from = points[index];
    const to = points[index + 1];
    const ratio = Math.max(0, Math.min(1, (offset - from.stop) / (to.stop - from.stop)));
    const ease = ratio * ratio * (3 - 2 * ratio);
    const x = from.x + (to.x - from.x) * ease;
    // A shared tangent keeps the screen velocity continuous at the How waypoint.
    // At the source and order anchors the ticket moves with its section.
    const tangent = index === 0 ? ratio * ratio * (ratio - 1) : ratio * (1 - ratio) ** 2;
    const y = from.y + (to.y - from.y) * ease + (to.stop - from.stop) * tangent;
    const scale = (from.width + (to.width - from.width) * ease) / base;
    const angles = poses[index].map((angle, axis) => angle + (poses[index + 1][axis] - angle) * ease);
    const lightTravel = (index + ratio) / 2;
    viewer.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale})`;
    const atOrder = offset >= points[2].stop - 0.01;
    setDocked(atOrder);
    ticket?.setScrollPose(angles, lightTravel);
    return { angles, lightTravel };
  }

  function renderAtScroll(now) {
    scrollFrame = 0;
    if (!layout || !ticket) return;
    place(window.scrollY - layout.top);
    if (viewportRefresh) {
      viewportRefresh = false;
      ticket.refreshViewport();
    }
    ticket.renderScrollFrame(now);
  }

  function queueScroll() {
    scrollFrame ||= requestAnimationFrame(renderAtScroll);
  }

  function connectScroll() {
    window.addEventListener("scroll", queueScroll, { passive: true, signal: lifecycle.signal });
    queueScroll();
  }

  async function mount() {
    const attempt = ++epoch;
    mounting = true;
    try {
      await loadArtwork();
      if (attempt !== epoch) return;
      paint();
      updatePresentation();
      if (rendererUnavailable) return;

      const travel = travels();
      (travel ? flow : preview).append(viewer);
      viewer.removeAttribute("style");
      let start = { angles: poses[2], lightTravel: 1 };
      if (travel) {
        measure();
        start = place(window.scrollY - layout.top);
      } else {
        setDocked(true);
      }
      const { Ticket, front, back } = artwork;
      viewer.addEventListener("gift-ticket-renderer", updatePresentation, { signal: lifecycle.signal });
      viewer.addEventListener("gift-ticket-view", ({ detail: { view } }) => {
        if (view !== "edge") turn.textContent = view === "front" ? "Показать оборот" : "Показать лицевую сторону";
      }, { signal: lifecycle.signal });

      ticket = new Ticket(viewer, {
        frontTexture: source.getAttribute("src"),
        backTexture: poster.getAttribute("src"),
        frontArtwork: front,
        backArtwork: back.canvas,
        rotationMode: docked ? "drag" : "scroll",
        externalScroll: travel,
        enableFloating: false,
        initialRotation: start.angles,
        initialLightTravel: start.lightTravel,
        fieldOfView: 8,
      });
      if (docked) ticket.showView("back");
      if (travel) {
        connectScroll();
        resizeObserver = new ResizeObserver(() => {
          resizeFrame ||= requestAnimationFrame(() => {
            resizeFrame = 0;
            measure();
            queueScroll();
          });
        });
        for (const element of [source, howTicket, preview, flow]) resizeObserver.observe(element);
      }
      if (!await ticket.ready && attempt === epoch) {
        rendererUnavailable = true;
        stop();
      }
    } catch {
      if (attempt === epoch) {
        rendererUnavailable = true;
        stop();
      }
    } finally {
      if (attempt === epoch) mounting = false;
    }
  }

  function stop() {
    epoch += 1;
    clearTimeout(mountTimer);
    mountTimer = undefined;
    mounting = false;
    lifecycle?.abort();
    resizeObserver?.disconnect();
    cancelAnimationFrame(resizeFrame);
    resizeFrame = 0;
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    ticket?.destroy();
    ticket = undefined;
    docked = false;
    updatePresentation();
  }

  function updateMount() {
    if (disposed) return;
    const near = travels() ? activeSections.size > 0 : activeSections.has(preview);
    if (!near) {
      if (ticket || mounting || mountTimer) stop();
      return;
    }
    if (ticket || mounting || mountTimer || rendererUnavailable) return;
    const start = () => {
      mountTimer = undefined;
      lifecycle = new AbortController();
      mount();
    };
    if (touchLayout.matches) mountTimer = setTimeout(start, 140);
    else start();
  }

  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) activeSections.add(entry.target);
      else activeSections.delete(entry.target);
    }
    updateMount();
  }, { rootMargin: "260px" });
  for (const element of [source.closest(".gift-catalog__item"), how, order]) visibility.observe(element);
  const previewVisibility = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) activeSections.add(preview);
    else activeSections.delete(preview);
    updateMount();
  });
  previewVisibility.observe(preview);

  turn.addEventListener("click", () => {
    if (docked) ticket?.showView(ticket.view === "front" ? "back" : "front");
  });
  form.addEventListener("input", queuePaint);
  form.addEventListener("change", queuePaint);
  function updateMotion() {
    stop();
    updateMount();
  }
  reducedMotion.addEventListener("change", updateMotion);
  window.addEventListener("pagehide", () => {
    disposed = true;
    stop();
  });
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    disposed = false;
    updateMount();
  });

  let alignment;
  let stepVisibility;
  let touchAligned = false;
  function alignSteps(progress) {
    const spread = 1 - progress * progress * (3 - 2 * progress);
    for (const [index, step] of steps.entries()) {
      const offset = (index - (steps.length - 1) / 2) * spread;
      step.style.translate = offset ? `0 calc(var(--gift-step-stagger) * ${offset})` : "";
    }
  }

  function connectAlignment() {
    alignment?.kill();
    alignment = undefined;
    stepVisibility?.disconnect();
    how.removeAttribute("data-aligning");
    if (reducedMotion.matches) {
      alignSteps(1);
      return;
    }
    if (touchLayout.matches) {
      alignSteps(touchAligned ? 1 : 0);
      if (touchAligned) return;
      stepVisibility = new IntersectionObserver(([entry]) => {
        if (entry.intersectionRatio < 0.35) return;
        stepVisibility.disconnect();
        touchAligned = true;
        how.setAttribute("data-aligning", "");
        alignSteps(1);
      }, { threshold: 0.35 });
      stepVisibility.observe(howRail);
      return;
    }
    if (!window.ScrollTrigger) {
      alignment = undefined;
      alignSteps(1);
      return;
    }
    const chapterTop = () => how.getBoundingClientRect().top + window.scrollY;
    alignment = window.ScrollTrigger.create({
      trigger: how,
      start: () => chapterTop() - how.clientHeight * 0.72,
      end: () => chapterTop() - how.clientHeight * 0.12,
      onUpdate: trigger => alignSteps(trigger.progress),
      onRefresh: trigger => alignSteps(trigger.progress),
    });
    alignSteps(alignment.progress);
  }

  function updateRailFocus() {
    if (scrollableSteps.matches) howRail.tabIndex = 0;
    else howRail.removeAttribute("tabindex");
  }

  reducedMotion.addEventListener("change", connectAlignment);
  scrollableSteps.addEventListener("change", updateRailFocus);
  touchLayout.addEventListener("change", connectAlignment);
  connectAlignment();
  updateRailFocus();

  const entrances = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entrances.unobserve(entry.target);
      if (!reducedMotion.matches) {
        entry.target.animate(
          [{ opacity: 0 }, { opacity: 1 }],
          { duration: 540, delay: Math.min(180, Number(entry.target.dataset.giftStep) * 65),
            fill: "backwards", easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      }
    }
  }, { threshold: 0.18 });
  steps.forEach((step, index) => {
    step.dataset.giftStep = index;
    entrances.observe(step);
  });
})();
