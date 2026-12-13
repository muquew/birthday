import { Component, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, LoaderCircle, X } from "lucide-react";
import { Sparkle } from "./stars.js";
import { prefersReducedMotion, useSlidingPill } from "../lib/motion.js";

export function SectionHead({
  id,
  title,
  action
}: {
  id?: string;
  title: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <h2 id={id}>{title}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="state-box">
      <span className="state-icon" aria-hidden>
        <Sparkle size={22} />
      </span>
      <p className="state-title">{title}</p>
      {hint && <p className="state-hint">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="state-box" role="alert">
      <span className="state-icon is-error" aria-hidden>
        <AlertTriangle size={22} strokeWidth={1.6} />
      </span>
      <p className="state-title">没能打开星星墙</p>
      <p className="state-hint">{message}</p>
      <button type="button" className="btn btn-primary" onClick={onRetry}>
        重新加载
      </button>
    </div>
  );
}

export function LoadingState({ label = "正在点亮星星…" }: { label?: string }) {
  return (
    <div className="state-box" aria-busy="true">
      <span className="state-icon spin" aria-hidden>
        <LoaderCircle size={22} strokeWidth={1.6} />
      </span>
      <p className="state-title">{label}</p>
      <div className="skeleton-rows" aria-hidden>
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide,
  dismissible = true
}: {
  title: string;
  onClose: () => void;
  /** Render-prop form receives requestClose so in-panel buttons
   * (e.g. ConfirmDialog's cancel) get the exit animation too. */
  children: ReactNode | ((requestClose: () => void) => ReactNode);
  wide?: boolean;
  dismissible?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

  // User-initiated closes (Escape / backdrop / close button) play the
  // exit animation before unmounting; programmatic closes by the
  // parent (e.g. after a successful save) unmount as before.
  const requestClose = useCallback(() => {
    if (!dismissibleRef.current || closingRef.current) return;
    if (prefersReducedMotion()) {
      closeRef.current();
      return;
    }
    closingRef.current = true;
    setClosing(true);
    window.setTimeout(() => closeRef.current(), 260);
  }, []);
  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusables = () =>
      panel
        ? [...panel.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )].filter((el) => el.offsetParent !== null)
        : [];
    // Land on the first field, not the close button in the header.
    const firstField = panel?.querySelector<HTMLElement>(
      "input:not([disabled]), select:not([disabled]), textarea:not([disabled])"
    );
    (firstField ?? focusables().find((el) => el.getAttribute("aria-label") !== "关闭") ?? panel)?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") requestCloseRef.current();
      if (event.key !== "Tab") return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = panel?.contains(document.activeElement);
      if (!inside || document.activeElement === panel) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previouslyFocused?.focus?.();
    };
  }, []);

  // Portal: .page rise animation creates a stacking context that
  // would trap the modal under the mobile tabbar.
  return createPortal(
    <div className={`modal-backdrop${closing ? " is-closing" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && requestClose()}>
      <div
        ref={panelRef}
        className={`modal-panel${wide ? " is-wide" : ""}${closing ? " is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="关闭" disabled={!dismissible}>
            <X size={18} />
          </button>
        </div>
        {typeof children === "function" ? children(requestClose) : children}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onClose
}: {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose} dismissible={!busy}>
      {(requestClose) => (
        <>
          <p className="confirm-body">{body}</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={requestClose} disabled={busy}>
              取消
            </button>
            <button
              type="button"
              className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? "处理中…" : confirmLabel}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const pill = useSlidingPill(groupRef, value);
  return (
    <div className="segmented" role="group" aria-label={label} ref={groupRef}>
      {pill && <span className="slide-pill segmented-pill" style={pill} aria-hidden />}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === value ? "is-active" : ""}
          aria-pressed={option.value === value}
          data-pill-active={option.value === value ? "true" : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="toggle-row">
      <span>
        <span className="toggle-label">{label}</span>
        {hint && <span className="toggle-hint">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`toggle${checked ? " is-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle-thumb" />
      </button>
    </label>
  );
}

/** Last line of defence: a render crash or a stale lazy chunk after a
 * deploy must show a recoverable page, never a blank screen. Chunk
 * failures auto-reload once (fresh shell + chunk names); a second
 * failure stops and offers a manual reload. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    const chunky = /chunk|dynamically imported|module script|Failed to fetch/i.test(message);
    try {
      if (chunky && !sessionStorage.getItem("xingxing.chunk-reloaded")) {
        sessionStorage.setItem("xingxing.chunk-reloaded", "1");
        window.location.reload();
      }
    } catch { /* private mode: manual button below still works */ }
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="state-box" role="alert">
        <span className="state-icon is-error" aria-hidden>
          <AlertTriangle size={22} strokeWidth={1.6} />
        </span>
        <p className="state-title">页面没能打开</p>
        <p className="state-hint">可能是刚更新了版本，刷新一下就好。</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          重新加载
        </button>
      </div>
    );
  }
}
