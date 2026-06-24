function Metric({ label, value, suffix, tone }) {
  return (
    <div className="rounded-2xl bg-slate-900/60 p-4 ring-1 ring-white/5">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tabular-nums ${tone}`}>{value}{suffix}</div>
    </div>
  );
}

export default function MetricsRow({ metrics }) {
  const cpu = metrics?.cpuPct ?? 0;
  const mem = metrics?.memPct ?? 0;
  const net = metrics?.netKbps ?? 0;

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Metric label="CPU usage" value={Math.round(cpu)} suffix="%" tone="text-sky-200" />
      <Metric label="RAM usage" value={Math.round(mem)} suffix="%" tone="text-emerald-200" />
      <Metric label="Network" value={Math.round(net)} suffix=" kbps" tone="text-amber-200" />
    </div>
  );
}

