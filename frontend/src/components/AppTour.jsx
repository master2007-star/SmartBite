import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Compass, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function computeCardStyle(targetRect, audience) {
  if (typeof window === "undefined" || !targetRect || window.innerWidth < 640) {
    return undefined;
  }
  const cardWidth = Math.min(384, window.innerWidth - 32);
  const approxHeight = 250;
  const margin = 14;
  const spaceBelow = window.innerHeight - targetRect.bottom;
  const top =
    spaceBelow >= approxHeight + margin
      ? targetRect.bottom + margin
      : targetRect.top >= approxHeight + margin + 72
        ? targetRect.top - approxHeight - margin
        : Math.max(76, Math.min(window.innerHeight - approxHeight - (audience === "student" ? 24 : 20), targetRect.bottom + margin));

  const left = Math.max(16, Math.min(window.innerWidth - cardWidth - 16, targetRect.left));
  return { position: "fixed", top: `${Math.round(top)}px`, left: `${Math.round(left)}px`, right: "auto", bottom: "auto", width: `${cardWidth}px` };
}

export function AppTour({
  open,
  steps = [],
  stepIndex = 0,
  currentPath = "",
  onStepChange,
  onFinish,
  onSkip,
  audience = "student",
}) {
  const total = steps.length;
  const clampedIdx = Math.max(0, Math.min(stepIndex, Math.max(0, total - 1)));
  const step = steps[clampedIdx];
  const isFirst = clampedIdx === 0;
  const isLast = clampedIdx === total - 1;

  const [targetRect, setTargetRect] = useState(null);
  const [targetMissing, setTargetMissing] = useState(false);

  const measureTarget = useCallback(() => {
    if (!open || !step?.target || typeof document === "undefined") {
      setTargetRect(null);
      setTargetMissing(Boolean(open && step?.target));
      return null;
    }
    const el = document.querySelector(step.target);
    if (!el) {
      setTargetRect(null);
      setTargetMissing(true);
      return null;
    }
    const r = el.getBoundingClientRect();
    setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom, right: r.right });
    setTargetMissing(false);
    return el;
  }, [open, step?.target]);

  useEffect(() => {
    if (!open || !step) {
      setTargetRect(null);
      setTargetMissing(false);
      return undefined;
    }

    let scrolled = false;
    let resizeObs = null;
    const syncAndScroll = () => {
      const el = measureTarget();
      if (el && !scrolled) {
        scrolled = true;
        el.scrollIntoView?.({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "center",
          inline: "nearest",
        });
        if (typeof ResizeObserver !== "undefined") {
          resizeObs?.disconnect();
          resizeObs = new ResizeObserver(() => measureTarget());
          resizeObs.observe(el);
        }
      }
    };

    syncAndScroll();
    const retryTimers = [60, 220, 500].map((ms) => setTimeout(syncAndScroll, ms));

    let mutObs = null;
    if (typeof MutationObserver !== "undefined" && document.body) {
      mutObs = new MutationObserver(() => {
        if (!scrolled) syncAndScroll();
        if (scrolled) mutObs?.disconnect();
      });
      mutObs.observe(document.body, { childList: true, subtree: true });
    }

    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        measureTarget();
      });
    };
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("scroll", scheduleMeasure, true);

    return () => {
      retryTimers.forEach(clearTimeout);
      mutObs?.disconnect();
      resizeObs?.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("scroll", scheduleMeasure, true);
    };
  }, [open, step, currentPath, measureTarget]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        onSkip?.();
      } else if (e.key === "ArrowRight" && !isLast) {
        onStepChange?.(clampedIdx + 1);
      } else if (e.key === "ArrowLeft" && !isFirst) {
        onStepChange?.(clampedIdx - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, clampedIdx, isFirst, isLast, onSkip, onStepChange]);

  if (!open || !step) return null;

  const pct = Math.round(((clampedIdx + 1) / total) * 100);
  const desktopCardStyle = computeCardStyle(targetRect, audience);

  return (
    <>
      {targetRect && targetRect.width > 0 && targetRect.height > 0 && (
        <div
          aria-hidden="true"
          data-testid="tour-spotlight"
          className="pointer-events-none fixed z-30 rounded-xl border-2 border-brand ring-4 ring-brand/30 shadow-[0_0_0_9999px_rgba(17,24,39,0.22)] transition-all duration-200 motion-reduce:transition-none"
          style={{
            top: `${Math.max(4, targetRect.top - 6)}px`,
            left: `${Math.max(4, targetRect.left - 6)}px`,
            width: `${targetRect.width + 12}px`,
            height: `${targetRect.height + 12}px`,
          }}
        />
      )}

      <aside
        role="dialog"
        aria-modal="false"
        aria-labelledby="app-tour-title"
        data-testid="app-tour"
        style={desktopCardStyle}
        className={cn(
          "fixed z-40 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border border-brand/25 bg-card p-4 shadow-xl ring-1 ring-black/5",
          "left-3 right-3 sm:left-auto sm:right-6",
          audience === "student" ? "bottom-20 md:bottom-6" : "bottom-4 sm:bottom-6"
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand-ink">
              <Compass className="h-4 w-4" aria-hidden />
            </span>
            <span className="text-xs font-semibold uppercase tracking-wide text-brand-ink" data-testid="tour-progress-label">
              Step {clampedIdx + 1} of {total}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip tour"
            data-testid="tour-close-btn"
            className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary" aria-hidden>
          <div
            className="h-full rounded-full bg-brand transition-[width] duration-200 motion-reduce:transition-none"
            style={{ width: `${pct}%` }}
          />
        </div>

        <h3 id="app-tour-title" className="mt-3 text-base font-bold text-foreground" data-testid="tour-step-title">
          {step.title}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground" data-testid="tour-step-description">
          {step.description}
        </p>

        {targetMissing && (
          <p
            data-testid="tour-fallback-note"
            className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-warn-bg px-2.5 py-2 text-xs text-warn-fg"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{step.fallbackNote || "This section appears once data is available on this page."}</span>
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSkip}
            data-testid="tour-skip-btn"
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            Skip
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => onStepChange?.(clampedIdx - 1)}
              data-testid="tour-back-btn"
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={onFinish}
                data-testid="tour-finish-btn"
                className="inline-flex items-center gap-1 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand/90"
              >
                <Check className="h-3.5 w-3.5" aria-hidden /> Finish
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStepChange?.(clampedIdx + 1)}
                data-testid="tour-next-btn"
                className="inline-flex items-center gap-1 rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand/90"
              >
                Next <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
