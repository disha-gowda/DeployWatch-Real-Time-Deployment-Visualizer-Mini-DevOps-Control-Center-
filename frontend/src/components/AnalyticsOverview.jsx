import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const COLORS = { success: "#34d399", failed: "#fb7185", running: "#fbbf24" };

export default function AnalyticsOverview({ summary }) {
  if (!summary) {
    return (
      <div className="rounded-2xl bg-slate-900/50 p-4 ring-1 ring-white/5">
        <div className="text-sm font-semibold">Deployment analytics</div>
        <div className="mt-3 text-sm text-slate-400">Loading…</div>
      </div>
    );
  }

  const pieData = [
    { name: "Success", value: summary.successCount, key: "success" },
    { name: "Failed", value: summary.failedCount, key: "failed" },
    { name: "Running", value: summary.runningCount, key: "running" }
  ].filter((d) => d.value > 0);

  const hasPie = pieData.length > 0;

  return (
    <div className="rounded-2xl bg-slate-900/50 p-4 ring-1 ring-white/5">
      <div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
        <div className="text-sm font-semibold">Deployment analytics</div>
        {summary.successRatePct != null ? (
          <div className="text-xs text-slate-400">
            Success rate: <span className="text-slate-200">{summary.successRatePct}%</span> of finished runs
          </div>
        ) : (
          <div className="text-xs text-slate-500">Run a few deployments to see success rate</div>
        )}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-[1.1fr_minmax(0,1fr)] md:items-center">
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-slate-950/60 p-3 ring-1 ring-white/5">
            <div className="text-[11px] uppercase tracking-wide text-slate-500">Total runs</div>
            <div className="mt-1 text-xl font-semibold text-slate-100">{summary.totalRuns}</div>
          </div>
          <div className="rounded-xl bg-slate-950/60 p-3 ring-1 ring-white/5">
            <div className="text-[11px] uppercase tracking-wide text-slate-500">Avg duration</div>
            <div className="mt-1 text-xl font-semibold text-slate-100">
              {summary.avgDurationSec != null ? `${summary.avgDurationSec}s` : "—"}
            </div>
          </div>
          <div className="col-span-2 rounded-xl bg-slate-950/60 p-3 ring-1 ring-white/5 sm:col-span-1">
            <div className="text-[11px] uppercase tracking-wide text-slate-500">Active projects</div>
            <div className="mt-1 text-xl font-semibold text-slate-100">{summary.activeProjects}</div>
          </div>
        </div>

        <div className="h-[140px] w-full">
          {hasPie ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={44} outerRadius={58} paddingAngle={2}>
                  {pieData.map((entry) => (
                    <Cell key={entry.key} fill={COLORS[entry.key] || "#94a3b8"} stroke="rgba(15,23,42,0.9)" strokeWidth={1} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ background: "#0f172a", border: "1px solid rgba(148,163,184,0.25)", borderRadius: 12 }}
                  labelStyle={{ color: "#e2e8f0" }}
                  itemStyle={{ color: "#e2e8f0" }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">No runs to chart yet</div>
          )}
        </div>
      </div>
    </div>
  );
}
