import StatusBadge from "./StatusBadge.jsx";

function bar(pct, color) {
  const v = Math.max(0, Math.min(100, Number(pct || 0)));
  return (
    <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-800">
      <div className={`h-2 rounded-full ${color}`} style={{ width: `${v}%` }} />
    </div>
  );
}

export default function PodTable({ namespace, pods = [] }) {
  return (
    <div className="rounded-2xl bg-slate-900/60 p-4 ring-1 ring-white/5">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold">Kubernetes pod health</div>
        <div className="text-xs text-slate-300">ns: {namespace || "default"}</div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs text-slate-400">
            <tr>
              <th className="py-2 pr-4">Pod</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2 pr-4">CPU</th>
              <th className="py-2 pr-4">Mem</th>
              <th className="py-2 pr-4">Restarts</th>
            </tr>
          </thead>
          <tbody className="text-slate-100">
            {pods.length === 0 ? (
              <tr>
                <td className="py-3 text-slate-400" colSpan={5}>
                  No pod data yet.
                </td>
              </tr>
            ) : (
              pods.map((p) => (
                <tr key={p.name} className="border-t border-white/5">
                  <td className="py-2 pr-4 font-medium">{p.name}</td>
                  <td className="py-2 pr-4">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="py-2 pr-4">
                    <div className="flex items-center gap-2">
                      {bar(p.cpuPct, "bg-sky-500")}
                      <span className="text-xs tabular-nums text-slate-300">{Math.round(p.cpuPct)}%</span>
                    </div>
                  </td>
                  <td className="py-2 pr-4">
                    <div className="flex items-center gap-2">
                      {bar(p.memPct, "bg-emerald-500")}
                      <span className="text-xs tabular-nums text-slate-300">{Math.round(p.memPct)}%</span>
                    </div>
                  </td>
                  <td className="py-2 pr-4 tabular-nums">{p.restarts}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

