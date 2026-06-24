function classesForStatus(status) {
  switch (status) {
    case "success":
    case "Running":
      return "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30";
    case "running":
    case "Pending":
      return "bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/30";
    case "failed":
    case "CrashLoopBackOff":
    case "Failed":
      return "bg-rose-500/15 text-rose-200 ring-1 ring-rose-500/30";
    case "queued":
      return "bg-slate-500/15 text-slate-200 ring-1 ring-slate-400/20";
    default:
      return "bg-slate-500/10 text-slate-200 ring-1 ring-slate-400/10";
  }
}

export default function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs ${classesForStatus(status)}`}>
      {status}
    </span>
  );
}

