import { Store } from "lucide-react";

export function StallSelector({ stalls, value, onChange, canSwitch, testId = "vendor-stall-selector" }) {
  const current = stalls.find((s) => s.id === value) || stalls[0];
  if (!canSwitch) {
    return (
      <div className="rounded-lg border bg-secondary/60 px-3 py-2.5" data-testid="vendor-assigned-stall">
        <p className="text-sm font-semibold">{current?.name || "Stall"}</p>
        <p className="text-xs text-muted-foreground">{current?.counter || "Counter"} · Assigned stall</p>
      </div>
    );
  }
  return (
    <div className="rounded-lg border bg-secondary/60 px-3 py-2.5">
      <label htmlFor={testId} className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Store className="h-3.5 w-3.5 text-brand" aria-hidden /> Active stall
      </label>
      <select
        id={testId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="w-full rounded-md border bg-white px-2.5 py-1.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-brand"
      >
        {stalls.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({s.counter})
          </option>
        ))}
      </select>
    </div>
  );
}
