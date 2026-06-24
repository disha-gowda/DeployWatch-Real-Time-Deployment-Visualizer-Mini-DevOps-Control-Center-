import StatusBadge from "./StatusBadge.jsx";

export default function StageStrip({ stages = [] }) {
  return (
    <div className="space-y-3">
      <div className="text-sm font-semibold text-slate-100">Deployment stages</div>
      <div className="grid gap-2 md:grid-cols-6">
        {stages.map((s) => (
          <div
            key={s.key}
            className="rounded-xl bg-slate-900/60 p-3 ring-1 ring-white/5"
            title={s.label}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="truncate text-xs text-slate-300">{s.label}</div>
              <StatusBadge status={s.status} />
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-1.5 rounded-full bg-slate-600 transition-[width] duration-500"
                style={{
                  width:
                    s.status === "success"
                      ? "100%"
                      : s.status === "running"
                        ? "60%"
                        : s.status === "failed"
                          ? "100%"
                          : "10%"
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

