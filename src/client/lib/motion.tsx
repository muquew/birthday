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
 * Navigate inside a View Transition when the browser supports it so the
 * outgoing page slides/fades out while the incoming page settles in
 * (see ::view-transition rules in styles.css). Falls back to a plain
 * navigation — the keyed .page-enter animation in Layout is the CSS
 * fallback choreography. Modified clicks (new tab etc.) are left to
 * the browser by the caller checking `isPlainClick` first.
 */
export function transitionNavigate(navigate: NavigateFunction, to: string): void {
  const doc = document as ViewTransitionDocument;
  if (!doc.startViewTransition || prefersReducedMotion()) {
    navigate(to);
    return;
  }
  const root = document.documentElement;
  root.classList.add("vt-running");
  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => navigate(to));
    });
    const done = () => root.classList.remove("vt-running");
    transition.finished.then(done, done);
  } catch {
    root.classList.remove("vt-running");
    navigate(to);
  }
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
