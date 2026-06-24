export default function FailedTests({ failedTests = [] }) {
  return (
    <div className="rounded-2xl bg-slate-900/60 p-4 ring-1 ring-white/5">
      <div className="text-sm font-semibold">Failed test analyzer</div>
      <div className="mt-3 space-y-3">
        {failedTests.length === 0 ? (
          <div className="text-sm text-slate-400">No failing tests.</div>
        ) : (
          failedTests.map((t, idx) => (
            <div key={idx} className="rounded-xl bg-rose-500/5 p-3 ring-1 ring-rose-500/20">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <div className="font-semibold text-rose-200">{t.name}</div>
                {t.suite ? <div className="text-xs text-slate-300">suite: {t.suite}</div> : null}
              </div>
              <div className="mt-2 text-sm text-slate-200">{t.message}</div>
              {t.stack ? (
                <pre className="mt-2 overflow-auto rounded-lg bg-black/30 p-2 text-xs text-slate-200">{t.stack}</pre>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

