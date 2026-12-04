import { useEffect } from "react";
import { ArrowLeft, ArrowRight, Check, Compass, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function AppTour({
  open,
  steps = [],
  stepIndex = 0,
  onStepChange,
  onFinish,
  onSkip,
  onNavigate,
  audience = "student",
}) {
  const total = steps.length;
  const clampedIdx = Math.max(0, Math.min(stepIndex, Math.max(0, total - 1)));
  const step = steps[clampedIdx];
  const isFirst = clampedIdx === 0;
  const isLast = clampedIdx === total - 1;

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

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby="app-tour-title"
      data-testid="app-tour"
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

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSkip}
            data-testid="tour-skip-btn"
            className="rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            Skip
          </button>
          {onNavigate && step.route && (
            <button
              type="button"
              onClick={() => onNavigate(step.route)}
              data-testid="tour-open-page-btn"
              className="rounded-md border px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
            >
              Open view
            </button>
          )}
        </div>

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
  );
}
