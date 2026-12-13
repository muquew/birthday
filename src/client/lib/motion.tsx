import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject
} from "react";
import { flushSync } from "react-dom";
import type { NavigateFunction } from "react-router-dom";

/**
 * Motion primitives — CSS/WAAPI/View-Transitions only, no library.
 * Everything here honours prefers-reduced-motion: transitions become
 * instant navigation, counts render their final value, and the CSS
 * kill-switch in styles.css flattens keyframe/transition durations.
 */

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => {
    finished: Promise<void>;
    ready: Promise<void>;
    updateCallbackDone: Promise<void>;
  };
};

/**
 * Reading order of the main destinations, so page transitions can be
 * direction-aware: moving forward （今日 → 年册 → 管理， and through the
 * admin sub-pages in nav order) slides the new page in from the right;
 * moving back slides it in from the left. The direction is published
 * as classes on <html> for both the View Transition keyframes and the
 * CSS .page-enter fallback.
 */
function routeOrder(path: string): number {
  const clean = path.replace(/^\/xingxing(?=\/|$)/, "") || "/";
  if (clean === "/") return 0;
  if (clean === "/year") return 1;
  if (clean === "/admin" || clean === "/admin/login") return 2;
  if (clean === "/admin/import") return 2.1;
  if (clean === "/admin/audit") return 2.2;
  if (clean === "/admin/logs") return 2.3;
  if (clean === "/admin/settings") return 2.4;
  if (clean.startsWith("/admin")) return 2;
  return 1;
}

export function navDirection(from: string, to: string): "forward" | "back" {
  return routeOrder(to) >= routeOrder(from) ? "forward" : "back";
}

/**
 * Navigate inside a View Transition when the browser supports it so the
 * outgoing page slides out while the incoming page settles in from the
 * direction of travel (see ::view-transition rules in styles.css).
 * Falls back to a plain navigation — the keyed .page-enter animation in
 * Layout is the CSS fallback choreography and reads the same direction
 * classes. Modified clicks (new tab etc.) are left to the browser by
 * the caller checking `isPlainClick` first.
 */
export function transitionNavigate(navigate: NavigateFunction, to: string): void {
  const root = document.documentElement;
  const direction = navDirection(window.location.pathname, to);
  root.classList.remove("nav-forward", "nav-back");
  root.classList.add(`nav-${direction}`);
  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || prefersReducedMotion()) {
    navigate(to);
    return;
  }
  root.classList.add("vt-running", `vt-dir-${direction}`);
  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => navigate(to));
    });
    const done = () => root.classList.remove("vt-running", "vt-dir-forward", "vt-dir-back");
    transition.finished.then(done, done);
  } catch {
    root.classList.remove("vt-running", "vt-dir-forward", "vt-dir-back");
    navigate(to);
  }
}

/**
 * Scroll-triggered reveal: elements already in (or near) the viewport
 * reveal immediately; elements below the fold wait, hidden, until they
 * approach the viewport, then rise in once. Nothing can get stuck
 * hidden: without IntersectionObserver or under reduced motion the
 * element is never hidden at all. `--i` on the element staggers it.
 */
export function useReveal<T extends HTMLElement>() {
  // Callback ref + state so the effect also runs when the element
  // mounts late (e.g. after the loading skeleton swaps to content).
  const [el, setEl] = useState<T | null>(null);
  useEffect(() => {
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
    el.classList.add("reveal");
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      el.classList.add("is-revealed");
      return;
    }
    el.classList.add("is-reveal-pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          el.classList.remove("is-reveal-pending");
          el.classList.add("is-revealed");
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px 260px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return setEl;
}

/**
 * Pointer parallax for the hero sky: publishes smoothed --px/--py
 * (-1..1) custom properties on the element; CSS translates the dust
 * and constellation layers by different amounts for depth. Desktop
 * fine pointers only, rAF-lerped so it glides rather than tracks,
 * fully off under reduced motion or touch.
 */
export function useParallax<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  useEffect(() => {
    if (!el || prefersReducedMotion()) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let raf = 0;
    let running = false;
    const tick = () => {
      currentX += (targetX - currentX) * 0.07;
      currentY += (targetY - currentY) * 0.07;
      el.style.setProperty("--px", currentX.toFixed(3));
      el.style.setProperty("--py", currentY.toFixed(3));
      if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
        raf = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };
    const kick = () => {
      if (!running) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };
    const onMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      targetX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      targetY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      kick();
    };
    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      kick();
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(raf);
    };
  }, [el]);
  return setEl;
}

/** True for an unmodified primary-button click we may intercept. */
export function isPlainClick(event: MouseEvent): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/**
 * Sliding indicator ("destination highlight") for pill navs: measures
 * the active child (marked with [data-pill-active="true"]) inside the
 * container and returns a style for an absolutely-positioned pill that
 * springs to it. Re-measures on active-key change and container resize.
 * Returns null until measured so the pill never flashes at 0,0.
 */
export function useSlidingPill(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string
): CSSProperties | null {
  const [style, setStyle] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => {
      const marked = container.querySelector<HTMLElement>(
        '[data-pill-active="true"], [data-pill-anchor="true"]'
      );
      const active = marked?.closest<HTMLElement>("a, button") ?? marked;
      if (!active) {
        setStyle(null);
        return;
      }
      setStyle({
        width: active.offsetWidth,
        height: active.offsetHeight,
        transform: `translate(${active.offsetLeft}px, ${active.offsetTop}px)`
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    window.addEventListener("resize", measure);
    // Fonts settling can change label widths after first paint.
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, activeKey]);

  return style;
}

/**
 * Animated count: eases from the previous value to the new one on mount
 * (from 0) and whenever the value changes, so countdowns and totals
 * "tick" instead of snapping. Renders the exact final value; screen
 * readers get the final number from a visually-hidden copy.
 */
export function CountUp({
  value,
  delayMs = 0,
  durationMs = 750,
  className
}: {
  value: number;
  delayMs?: number;
  durationMs?: number;
  className?: string;
}) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  const fromRef = useRef(0);
  const rafRef = useRef(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      fromRef.current = value;
      setShown(value);
      return;
    }
    const from = fromRef.current;
    if (from === value) {
      setShown(value);
      return;
    }
    let start: number | undefined;
    const tick = (now: number) => {
      if (start === undefined) start = now + delayMs;
      const t = Math.min(1, Math.max(0, (now - start) / durationMs));
      // easeOutExpo-ish: fast lift, gentle settle on the final number.
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const current = Math.round(from + (value - from) * eased);
      setShown(current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, delayMs, durationMs]);

  return (
    <span className={className}>
      <span className="sr-only">{value}</span>
      <span aria-hidden>{shown}</span>
    </span>
  );
}
