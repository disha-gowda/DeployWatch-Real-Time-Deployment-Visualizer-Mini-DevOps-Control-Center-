export default function DeploymentFailure({ failure, status }) {
  if (status !== "failed" || !failure?.message) return null;

  return (
    <div className="rounded-2xl bg-rose-500/10 p-4 ring-1 ring-rose-500/25">
      <div className="text-sm font-semibold text-rose-100">Deployment failure</div>
      {failure.stageKey ? (
        <div className="mt-1 text-xs uppercase tracking-wide text-rose-200/70">Stage: {failure.stageKey}</div>
      ) : null}
      <div className="mt-3 rounded-xl bg-black/20 p-3 text-sm text-rose-50 ring-1 ring-rose-500/20">
        <span className="font-medium text-rose-200">Error: </span>
        {failure.message}
      </div>
      {failure.suggestedFix ? (
        <div className="mt-3 text-sm text-slate-200">
          <span className="font-medium text-emerald-200/90">Suggested fix: </span>
          {failure.suggestedFix}
        </div>
      ) : null}
    </div>
  );
}
