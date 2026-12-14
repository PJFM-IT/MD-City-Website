export const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Marks links whose `#hash` matches the section currently in the middle of the viewport. */
export function trackActiveSection(linkSelector: string) {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(linkSelector));
  const ids = [...new Set(links.map((a) => a.hash.slice(1)).filter(Boolean))];
  const sections = ids
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => el !== null);
  if (!sections.length || !("IntersectionObserver" in window)) return;

  const setActive = (id: string) => {
    links.forEach((a) => {
      const active = a.hash === `#${id}`;
      a.classList.toggle("is-active", active);
      if (active) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
  };

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    },
    { rootMargin: "-45% 0px -50% 0px" },
  );
  sections.forEach((s) => observer.observe(s));
}

/** Counts `[data-count]` elements up from 0 to their rendered value once they scroll into view. */
export function countUpOnView(selector = "[data-count]") {
  const nodes = document.querySelectorAll<HTMLElement>(selector);
  if (!nodes.length || prefersReducedMotion() || !("IntersectionObserver" in window)) return;

  const format = new Intl.NumberFormat("en-US");
  const animate = (el: HTMLElement) => {
    const target = Number(el.dataset.count);
    const duration = 1600;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = format.format(Math.round(target * eased));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        animate(entry.target as HTMLElement);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.6 },
  );
  nodes.forEach((el) => {
    el.textContent = "0";
    observer.observe(el);
  });
}

/** Subtle vertical parallax for `[data-parallax="<speed>"]` elements (speed ~0.05–0.2). */
export function parallax(selector = "[data-parallax]") {
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(selector));
  if (!nodes.length || prefersReducedMotion()) return;

  let ticking = false;
  const update = () => {
    const vh = window.innerHeight;
    nodes.forEach((el) => {
      const rect = el.parentElement?.getBoundingClientRect() ?? el.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > vh) return;
      const speed = Number(el.dataset.parallax) || 0.1;
      const offset = (rect.top + rect.height / 2 - vh / 2) * -speed;
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });
    ticking = false;
  };

  window.addEventListener(
    "scroll",
    () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  window.addEventListener("resize", update);
  update();
}

/**
 * Stacking sections: every `<section>` directly inside `.stack-sections` stays pinned while the
 * next one slides up over it (the pinning itself is `position: sticky` in global.css).
 * A section taller than the screen is pinned only once its bottom reaches the bottom of the
 * screen, so all of it can be read before it is covered. In-page links are scrolled to where a
 * section starts, because the browser would otherwise jump to where a pinned section is drawn.
 */
export function stackSections(containerSelector = ".stack-sections") {
  const container = document.querySelector<HTMLElement>(containerSelector);
  if (!container) return;
  const sections = Array.from(container.children).filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.tagName === "SECTION",
  );
  if (!sections.length) return;

  // Layout is measured only when it changes (load, resize), never while scrolling: where each
  // section starts, its height, and whether it pins.
  let heights: number[] = [];
  let starts: number[] = [];
  let pins: boolean[] = [];
  let pageTop = 0;
  let total = 0;
  let screen = window.innerHeight;
  const update = () => {
    screen = window.innerHeight;
    heights = sections.map((s) => s.offsetHeight);
    pins = sections.map((s) => getComputedStyle(s).position === "sticky");
    pageTop = container.getBoundingClientRect().top + window.scrollY;
    let at = 0;
    starts = heights.map((h) => {
      const start = at;
      at += h;
      return start;
    });
    total = at;
    sections.forEach((s, i) => {
      const height = heights[i];
      s.style.setProperty("--stack-top", `${Math.min(0, screen - height)}px`);
      // Shrink towards the middle of the part that is on screen while the section is pinned.
      s.style.transformOrigin = `50% ${height > screen ? height - screen / 2 : height / 2}px`;
    });
    applied.fill(-1);
    cover();
  };

  // Where a section's top is on screen right now, worked out from the layout (not measured, so
  // the shrink and slide below never feed back into it): a pinned section stops at its
  // --stack-top and is carried off only when the end of the stack reaches it.
  const topOnScreen = (i: number, y: number) => {
    const natural = pageTop + starts[i] - y;
    if (!pins[i]) return natural;
    const pinned = Math.max(Math.min(0, screen - heights[i]), natural);
    return Math.min(pinned, pageTop + total - y - heights[i]);
  };

  // While the next section slides over a pinned one, the pinned one dims (--stack-cover, used in
  // global.css) and shrinks slightly; a covered section is moved as a ready-made layer
  // (.is-covered: will-change) instead of being redrawn.
  const shrink = !prefersReducedMotion();
  const applied: number[] = sections.map(() => -1);
  const cover = () => {
    const y = window.scrollY;
    sections.forEach((s, i) => {
      const shown = Math.min(heights[i], screen);
      const raw = i < sections.length - 1 && shown > 0 ? (shown - topOnScreen(i + 1, y)) / shown : 0;
      const amount = raw <= 0.001 ? 0 : raw >= 0.999 ? 1 : Math.round(raw * 200) / 200;
      if (amount === applied[i]) return;
      applied[i] = amount;
      if (amount === 0) {
        s.classList.remove("is-covered");
        s.style.removeProperty("--stack-cover");
        s.style.transform = "";
        return;
      }
      s.classList.add("is-covered");
      s.style.setProperty("--stack-cover", String(amount));
      // Completely covered: move it out of the screen (it cannot be seen anyway). The browser
      // still counts a pinned section as on screen even when another covers it, so without this
      // the film keeps playing, the 3D views keep drawing and the hero never starts its 3D city.
      if (amount === 1) s.style.transform = `translate3d(0, ${-2 * screen}px, 0)`;
      else s.style.transform = shrink ? `scale(${(1 - 0.05 * amount).toFixed(4)})` : "";
    });
  };
  let queued = false;
  window.addEventListener(
    "scroll",
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        cover();
      });
    },
    { passive: true },
  );

  update();
  window.addEventListener("resize", update);
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(update);
    sections.forEach((s) => observer.observe(s));
  }

  // Where a section starts on the page: the sections never overlap in the page's layout, only
  // in how they are drawn, so it is the container's top plus the heights of the ones before it.
  const startOf = (section: HTMLElement) => {
    let top = container.getBoundingClientRect().top + window.scrollY;
    for (const s of sections) {
      if (s === section) break;
      top += s.offsetHeight;
    }
    return top;
  };

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href*='#']");
    if (!link || link.origin !== location.origin || link.pathname !== location.pathname) return;
    const id = decodeURIComponent(link.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    const section = target ? sections.find((s) => s.contains(target)) : undefined;
    if (!target || !section) return;

    event.preventDefault();
    const inside = target.getBoundingClientRect().top - section.getBoundingClientRect().top;
    const header = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    window.scrollTo({ top: Math.max(0, startOf(section) + inside - header) });
    history.pushState(null, "", `#${id}`);
  });
}

/**
 * Section background images are lazy (loaded only when nearly on screen), which leaves a dark
 * section for a moment when someone scrolls quickly or has a slow connection. Once the page has
 * finished loading, fetch them one after another in the background so they are ready in time.
 */
export function warmSectionImages(selector = ".band__media img[loading='lazy']") {
  const images = Array.from(document.querySelectorAll<HTMLImageElement>(selector));
  if (!images.length) return;
  // Respect "data saver" on phones.
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return;

  const start = () => {
    let i = 0;
    const next = () => {
      const img = images[i++];
      if (!img) return;
      if (img.complete) return next();
      img.addEventListener("load", next, { once: true });
      img.addEventListener("error", next, { once: true });
      img.loading = "eager";
    };
    next();
  };
  const whenIdle = (fn: () => void) =>
    "requestIdleCallback" in window ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1200);
  if (document.readyState === "complete") whenIdle(start);
  else window.addEventListener("load", () => whenIdle(start), { once: true });
}
