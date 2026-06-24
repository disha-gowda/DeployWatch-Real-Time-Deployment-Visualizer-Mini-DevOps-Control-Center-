import { useEffect, useMemo, useRef } from "react";

function downloadLogs(lines) {
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `deployvision-logs-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function LogsPanel({ lines = [] }) {
  const ref = useRef(null);
  const display = useMemo(() => lines.slice(-250), [lines]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [display.length]);

  return (
    <div className="rounded-2xl bg-slate-900/60 p-4 ring-1 ring-white/5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-sm font-semibold">Live logs</div>
        <button
          type="button"
          onClick={() => downloadLogs(display)}
          disabled={display.length === 0}
          className="rounded-lg bg-slate-800 px-2 py-1 text-xs text-slate-200 ring-1 ring-white/5 hover:bg-slate-700 disabled:opacity-50"
        >
          Export
        </button>
      </div>
      <div
        ref={ref}
        className="mt-3 h-72 overflow-auto rounded-xl bg-black/30 p-3 font-mono text-xs leading-relaxed text-slate-200"
      >
        {display.length === 0 ? (
          <div className="text-slate-400">No logs yet.</div>
        ) : (
          display.map((l, idx) => (
            <div key={idx} className="whitespace-pre-wrap break-words">
              {l}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
