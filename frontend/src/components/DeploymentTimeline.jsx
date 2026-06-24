function formatClock(ts) {
  if (ts == null) return "—";
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function dotClass(status) {
  if (status === "success") return "bg-emerald-400 ring-emerald-500/40";
  if (status === "failed") return "bg-rose-400 ring-rose-500/40";
  if (status === "running") return "bg-amber-400 ring-amber-500/40 animate-pulse";
  return "bg-slate-600 ring-white/10";
}

export default function DeploymentTimeline({ stages = [] }) {
  const items = stages
    .filter((s) => s.key !== "commit" || s.status !== "queued")
    .map((s) => {
      const t = s.finishedAt ?? s.startedAt;
      return { ...s, sortTs: t ?? 0 };
    })
    .sort((a, b) => a.sortTs - b.sortTs || a.label.localeCompare(b.label));

  return (
    <div className="rounded-2xl bg-slate-900/60 p-4 ring-1 ring-white/5">
      <div className="text-sm font-semibold">Deployment timeline</div>
      <div className="mt-4 space-y-0">
        {items.length === 0 ? (
          <div className="text-sm text-slate-400">No stage data yet.</div>
        ) : (
          items.map((s, idx) => (
            <div key={s.key} className="flex gap-3">
              <div className="flex flex-col items-center">
                <div className={`mt-1 h-2.5 w-2.5 rounded-full ring-2 ${dotClass(s.status)}`} />
                {idx < items.length - 1 ? <div className="w-px flex-1 min-h-[28px] bg-white/10" /> : null}
              </div>
              <div className="pb-4">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-sm font-medium text-slate-200">{s.label}</span>
                  <span className="text-[11px] uppercase tracking-wide text-slate-500">{s.status}</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {s.status === "queued"
                    ? "Waiting…"
                    : s.status === "running"
                      ? `Started ${formatClock(s.startedAt)}`
                      : `${formatClock(s.startedAt)} → ${formatClock(s.finishedAt)}`}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
