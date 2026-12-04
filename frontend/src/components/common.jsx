import { motion } from "framer-motion";
import { FlaskConical, Inbox } from "lucide-react";
import { STATUS_META } from "@/lib/orders";
import { WAIT_BADGE_LABELS } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONES = {
  info: "bg-info-bg text-info-fg",
  warn: "bg-warn-bg text-warn-fg",
  ok: "bg-ok-bg text-ok-fg",
  bad: "bg-bad-bg text-bad-fg",
  neutral: "bg-secondary text-muted-foreground",
  brand: "bg-brand-soft text-brand-ink",
};

export const Pill = ({ tone = "neutral", children, className, dot = true, ...rest }) => (
  <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-current/10 px-2.5 py-0.5 text-xs font-medium", TONES[tone], className)} {...rest}>
    {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
    {children}
  </span>
);

export const StatusPill = ({ status, ...rest }) => {
  const meta = STATUS_META[status] || { label: status, tone: "neutral" };
  return <Pill tone={meta.tone} {...rest}>{meta.label}</Pill>;
};

export const DemoTag = ({ children = "Demo simulation", className, ...rest }) => (
  <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-dashed border-amber-400 bg-warn-bg px-2 py-0.5 text-[11px] font-semibold text-warn-fg", className)} {...rest}>
    <FlaskConical className="h-3 w-3" aria-hidden /> {children}
  </span>
);

const CROWD = { low: { label: "Low crowd", bars: 1, tone: "ok" }, moderate: { label: "Moderate crowd", bars: 2, tone: "warn" }, high: { label: "Busy", bars: 3, tone: "bad" } };

export const CrowdMeter = ({ level, testId }) => {
  const c = CROWD[level];
  const color = { ok: "bg-emerald-600", warn: "bg-amber-500", bad: "bg-red-600" }[c.tone];
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-foreground" data-testid={testId}>
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((b) => (
          <span key={b} className={cn("w-1.5 rounded-sm", b <= c.bars ? color : "bg-border")} style={{ height: 4 + b * 4 }} />
        ))}
      </span>
      {c.label}
    </span>
  );
};

const WAIT_TONE = { live: "ok", estimated: "neutral", vendor: "warn" };

export const WaitBlock = ({ info, testId }) => {
  const kind = info?.sourceKind || "estimated";
  const badge = WAIT_BADGE_LABELS[kind] || "ESTIMATED";
  return (
    <div data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-lg font-semibold tnum leading-tight">{info.min}–{info.max} min</p>
        <span
          className={cn(
            "inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase",
            TONES[WAIT_TONE[kind] || "neutral"]
          )}
          data-testid={testId ? `${testId}-badge` : "wait-source-badge"}
        >
          {badge}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{info.source}</p>
    </div>
  );
};

export const PageHeader = ({ title, subtitle, action, testId }) => (
  <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between" data-testid={testId}>
    <div>
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
    </div>
    {action}
  </div>
);

export const EmptyState = ({ title, body, action, testId }) => (
  <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-card/90 px-6 py-12 text-center shadow-sm" data-testid={testId}>
    <Inbox className="mb-3 h-8 w-8 text-muted-foreground" aria-hidden />
    <p className="font-semibold">{title}</p>
    {body && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const VegMark = ({ veg }) => (
  <span title={veg ? "Vegetarian" : "Non-vegetarian"} aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
    className={cn("inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px]", veg ? "border-emerald-700" : "border-red-700")}>
    <span className={cn("h-2 w-2 rounded-full", veg ? "bg-emerald-700" : "bg-red-700")} />
  </span>
);

export const Card = ({ className, children, ...rest }) => (
  <div className={cn("rounded-xl border border-border/80 bg-card shadow-sm", className)} {...rest}>{children}</div>
);

export const FadeIn = ({ children, delay = 0, className }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay }} className={className}>
    {children}
  </motion.div>
);

export const Initials = ({ name, className }) => (
  <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-sm font-semibold text-brand-ink", className)} aria-hidden>
    {name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
  </span>
);
