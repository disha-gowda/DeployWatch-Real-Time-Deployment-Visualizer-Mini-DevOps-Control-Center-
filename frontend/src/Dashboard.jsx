import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useNavigate } from "react-router-dom";
import { BACKEND_WS } from "./config";
import {
  createProject,
  createRun,
  deleteProject,
  fetchAnalyticsSummary,
  getToken,
  githubStart,
  listGithubRepos,
  listProjects,
  listRuns
} from "./api";
import { useAuth } from "./AuthContext.jsx";
import StatusBadge from "./components/StatusBadge.jsx";
import ProgressBar from "./components/ProgressBar.jsx";
import StageStrip from "./components/StageStrip.jsx";
import PodTable from "./components/PodTable.jsx";
import LogsPanel from "./components/LogsPanel.jsx";
import FailedTests from "./components/FailedTests.jsx";
import MetricsRow from "./components/MetricsRow.jsx";
import AnalyticsOverview from "./components/AnalyticsOverview.jsx";
import DeploymentTimeline from "./components/DeploymentTimeline.jsx";
import DeploymentFailure from "./components/DeploymentFailure.jsx";

function formatTime(ms) {
  if (!ms) return "—";
  return new Date(ms).toLocaleTimeString();
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const socketRef = useRef(null);
  const [runs, setRuns] = useState([]);
  const [run, setRun] = useState(null);
  const [logs, setLogs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [analytics, setAnalytics] = useState(null);

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const selectedProject = useMemo(
    () => projects.find((p) => p.projectId === selectedProjectId) || null,
    [projects, selectedProjectId]
  );
  const [githubRepos, setGithubRepos] = useState([]);
  const [githubBusy, setGithubBusy] = useState(false);

  const [projectName, setProjectName] = useState("");
  const [repo, setRepo] = useState("https://github.com/vercel/next.js");
  const [branch, setBranch] = useState("main");
  const [deployDocker, setDeployDocker] = useState(true);
  const [deployKubernetes, setDeployKubernetes] = useState(true);
  const [useSimulator, setUseSimulator] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);

  const currentRunId = run?.runId || "";
  const selectedRunIdRef = useRef("");

  useEffect(() => {
    selectedRunIdRef.current = currentRunId;
  }, [currentRunId]);

  const header = useMemo(() => {
    if (!run) return null;
    const durationMs = (run.finishedAt || Date.now()) - run.startedAt;
    const durationSec = Math.max(0, Math.round(durationMs / 1000));
    const label = run.projectName?.trim() ? run.projectName : run.repo;
    return {
      title: `${label} · ${run.branch}`,
      subtitle: `${run.commitSha.slice(0, 8)} · started ${formatTime(run.startedAt)} · ${durationSec}s`
    };
  }, [run]);

  async function loadAnalytics() {
    try {
      const s = await fetchAnalyticsSummary();
      setAnalytics(s);
    } catch {
      /* non-blocking */
    }
  }

  async function refreshProjects() {
    const data = await listProjects();
    setProjects(data);
    setSelectedProjectId((prev) => {
      if (prev && data.some((p) => p.projectId === prev)) return prev;
      return data[0]?.projectId || "";
    });
  }

  async function refreshGithubRepos() {
    try {
      const repos = await listGithubRepos();
      setGithubRepos(repos);
    } catch {
      setGithubRepos([]);
    }
  }

  async function onConnectGithub() {
    setError("");
    setGithubBusy(true);
    try {
      const url = await githubStart();
      window.location.assign(url);
    } catch (e) {
      setError(e?.message || "Failed to start GitHub OAuth");
      setGithubBusy(false);
    }
  }

  async function refreshRuns() {
    const data = await listRuns();
    setRuns(data);
    setRun((prev) => {
      if (prev && data.some((r) => r.runId === prev.runId)) return prev;
      return data[0] || null;
    });
    await loadAnalytics();
  }

  async function onSaveProject() {
    setError("");
    setBusy(true);
    try {
      await createProject({
        name: projectName.trim() || "My Project",
        repo: repo.trim(),
        branch: branch.trim(),
        deployDocker,
        deployKubernetes
      });
      await refreshProjects();
    } catch (e) {
      setError(e?.message || "Failed to save project");
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteProject() {
    if (!selectedProjectId) return;
    setError("");
    setBusy(true);
    try {
      await deleteProject(selectedProjectId);
      await refreshProjects();
    } catch (e) {
      setError(e?.message || "Failed to delete project");
    } finally {
      setBusy(false);
    }
  }

  async function startDeployment({ simulate = useSimulator } = {}) {
    setError("");
    setBusy(true);
    try {
      const newRun = await createRun({
        projectId: selectedProjectId || undefined,
        projectName: projectName.trim() || undefined,
        repo: selectedProjectId ? undefined : repo.trim(),
        branch: selectedProjectId ? undefined : branch.trim(),
        deployDocker: selectedProjectId ? undefined : deployDocker,
        deployKubernetes: selectedProjectId ? undefined : deployKubernetes,
        simulate
      });
      await refreshRuns();
      setRun(newRun);
      setLogs([]);
    } catch (e) {
      setError(e?.message || "Failed to start deployment");
    } finally {
      setBusy(false);
    }
  }

  function onDeploy() {
    return startDeployment({ simulate: useSimulator });
  }

  function onRetryDeploy() {
    return startDeployment({ simulate: useSimulator });
  }

  useEffect(() => {
    refreshProjects().catch(() => {});
    refreshRuns().catch(() => {});
    refreshGithubRepos().catch(() => {});
  }, []);

  useEffect(() => {
    const qp = new URLSearchParams(window.location.search);
    if (qp.get("github") === "connected") {
      refreshGithubRepos().catch(() => {});
      qp.delete("github");
      const next = qp.toString();
      const url = `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash || ""}`;
      window.history.replaceState(null, "", url);
    }
  }, []);

  useEffect(() => {
    const socket = io(BACKEND_WS, {
      transports: ["websocket"],
      auth: { token: getToken() }
    });
    socketRef.current = socket;

    socket.on("connect", () => setSocketConnected(true));
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", () => {
      setSocketConnected(false);
    });

    socket.on("run", (r) => {
      if (!r?.runId || r.runId !== selectedRunIdRef.current) return;
      setRun(r);
      if (r.finishedAt) loadAnalytics();
    });
    socket.on("logs", ({ runId, lines }) => {
      if (runId && runId === selectedRunIdRef.current) setLogs(lines || []);
    });
    socket.on("event", ({ runId, event }) => {
      if (!runId || runId !== selectedRunIdRef.current) return;
      if (event?.type === "log") setLogs((prev) => [...prev, event.line]);
    });
    socket.on("subscribe_error", () => {
      setError("Could not subscribe to this run (access denied).");
    });

    return () => {
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;
    if (!currentRunId) return;
    socket.emit("subscribe", { runId: currentRunId });
  }, [currentRunId]);

  return (
    <div className="min-h-screen">
      <div className="border-b border-white/5 bg-slate-950/40 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="text-lg font-semibold">DeployVision</div>
              <div className="text-xs text-slate-400">
                Real-time deployments · pods · logs · metrics
                <span className="ml-2 inline-flex items-center gap-1">
                  <span
                    className={`inline-block h-1.5 w-1.5 rounded-full ${socketConnected ? "bg-emerald-400" : "bg-rose-400"}`}
                  />
                  {socketConnected ? "Live" : "Offline"}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">
                {user?.username} <span className="text-slate-600">·</span> {user?.email}
              </span>
              <button
                type="button"
                onClick={onConnectGithub}
                disabled={githubBusy}
                className="rounded-xl bg-slate-800 px-3 py-2 text-sm text-slate-200 ring-1 ring-white/5 hover:bg-slate-700 disabled:opacity-60"
                title="Connect GitHub to list repositories"
              >
                {githubBusy ? "Connecting…" : "Connect GitHub"}
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate("/login", { replace: true });
                }}
                className="rounded-xl bg-slate-800 px-3 py-2 text-sm text-slate-200 ring-1 ring-white/5 hover:bg-slate-700"
              >
                Sign out
              </button>
            </div>
          </div>

          <div className="mt-5">
            <AnalyticsOverview summary={analytics} />
          </div>

          <div className="mt-5 rounded-2xl bg-slate-900/50 p-4 ring-1 ring-white/5">
            <div className="text-sm font-medium text-slate-200">New deployment</div>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs text-slate-400">GitHub repositories (connected account)</label>
                  <button
                    type="button"
                    onClick={() => refreshGithubRepos().catch(() => {})}
                    className="rounded-lg bg-slate-800 px-2 py-1 text-xs text-slate-200 ring-1 ring-white/5 hover:bg-slate-700"
                  >
                    Refresh
                  </button>
                </div>
                <select
                  className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 text-sm text-slate-100 ring-1 ring-white/10"
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  disabled={Boolean(selectedProjectId)}
                >
                  <option value={repo}>Current: {repo}</option>
                  {githubRepos.map((r) => (
                    <option key={r.id} value={r.htmlUrl}>
                      {r.fullName} {r.private ? "(private)" : ""}
                    </option>
                  ))}
                </select>
                <div className="mt-1 text-[11px] text-slate-500">
                  Tip: Save as a project after selecting a repo.
                </div>
              </div>
              <div className="md:col-span-2">
                <label className="text-xs text-slate-400">Saved project</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <select
                    className="min-w-[260px] flex-1 rounded-xl bg-slate-950 px-3 py-2 text-sm text-slate-100 ring-1 ring-white/10"
                    value={selectedProjectId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedProjectId(id);
                      const p = projects.find((x) => x.projectId === id);
                      if (p) {
                        setProjectName(p.name || "");
                        setRepo(p.repo || "");
                        setBranch(p.branch || "main");
                        setDeployDocker(Boolean(p.deployDocker));
                        setDeployKubernetes(Boolean(p.deployKubernetes));
                      }
                    }}
                  >
                    <option value="">(No saved project — deploy ad-hoc)</option>
                    {projects.map((p) => (
                      <option key={p.projectId} value={p.projectId}>
                        {p.name} · {p.branch}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => refreshProjects().catch(() => {})}
                    className="rounded-xl bg-slate-800 px-3 py-2 text-sm text-slate-200 ring-1 ring-white/5 hover:bg-slate-700"
                  >
                    Refresh projects
                  </button>
                  <button
                    type="button"
                    onClick={onSaveProject}
                    disabled={busy}
                    className="rounded-xl bg-emerald-500/15 px-3 py-2 text-sm text-emerald-100 ring-1 ring-emerald-500/25 hover:bg-emerald-500/20 disabled:opacity-60"
                  >
                    Save project
                  </button>
                  <button
                    type="button"
                    onClick={onDeleteProject}
                    disabled={busy || !selectedProjectId}
                    className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-100 ring-1 ring-rose-500/20 hover:bg-rose-500/15 disabled:opacity-60"
                    title={!selectedProjectId ? "Select a project first" : ""}
                  >
                    Delete
                  </button>
                </div>
                {selectedProject ? (
                  <div className="mt-2 text-xs text-slate-500">
                    Using: <span className="text-slate-300">{selectedProject.repo}</span>
                  </div>
                ) : null}
              </div>
              <div>
                <label className="text-xs text-slate-400">Project name</label>
                <input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="MyApp"
                  className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 text-sm ring-1 ring-white/10"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">GitHub repo URL</label>
                <input
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  disabled={Boolean(selectedProjectId)}
                  className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 text-sm ring-1 ring-white/10"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">Branch</label>
                <input
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  disabled={Boolean(selectedProjectId)}
                  className="mt-1 w-full rounded-xl bg-slate-950 px-3 py-2 text-sm ring-1 ring-white/10"
                />
              </div>
              <div className="flex flex-wrap items-end gap-4 pb-1">
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                  <input type="checkbox" checked={deployDocker} onChange={(e) => setDeployDocker(e.target.checked)} disabled={Boolean(selectedProjectId)} className="rounded border-slate-600" />
                  Docker
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={deployKubernetes}
                    onChange={(e) => setDeployKubernetes(e.target.checked)}
                    disabled={Boolean(selectedProjectId)}
                    className="rounded border-slate-600"
                  />
                  Kubernetes
                </label>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onDeploy}
                disabled={busy}
                className="rounded-xl bg-sky-500/20 px-4 py-2 text-sm font-semibold text-sky-200 ring-1 ring-sky-500/30 hover:bg-sky-500/25 disabled:opacity-60"
              >
                {busy ? "Starting…" : "Deploy"}
              </button>
              <button
                type="button"
                onClick={onRetryDeploy}
                disabled={busy || !run || run.status === "running"}
                className="rounded-xl bg-amber-500/15 px-3 py-2 text-sm text-amber-100 ring-1 ring-amber-500/25 hover:bg-amber-500/20 disabled:opacity-60"
                title="Start a new deployment with the same project settings"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => refreshRuns().catch(() => {})}
                className="rounded-xl bg-slate-800 px-3 py-2 text-sm text-slate-200 ring-1 ring-white/5 hover:bg-slate-700"
              >
                Refresh runs
              </button>
              <select
                className="rounded-xl bg-slate-900 px-3 py-2 text-sm text-slate-200 ring-1 ring-white/5"
                value={currentRunId}
                onChange={(e) => {
                  const r = runs.find((x) => x.runId === e.target.value);
                  if (r) {
                    setRun(r);
                    setLogs([]);
                  }
                }}
              >
                <option value="" disabled>
                  Select a run…
                </option>
                {runs.map((r) => (
                  <option key={r.runId} value={r.runId}>
                    {(r.projectName || r.repo || "").slice(0, 24)} · {r.branch} · {r.status}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error ? <div className="mt-3 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200 ring-1 ring-rose-500/20">{error}</div> : null}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6">
        {!run ? (
          <div className="rounded-2xl bg-slate-900/60 p-6 ring-1 ring-white/5">
            <div className="text-sm text-slate-300">No runs yet. Start a deployment above.</div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl bg-slate-900/60 p-4 ring-1 ring-white/5">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="text-base font-semibold">{header?.title}</div>
                  <div className="mt-1 text-xs text-slate-400">{header?.subtitle}</div>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
                    {run.deployDocker ? (
                      <span className="rounded-lg bg-slate-800 px-2 py-0.5 ring-1 ring-white/5">Docker</span>
                    ) : null}
                    {run.deployKubernetes ? (
                      <span className="rounded-lg bg-slate-800 px-2 py-0.5 ring-1 ring-white/5">Kubernetes</span>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={run.status} />
                  <div className="text-xs text-slate-400">runId: {run.runId}</div>
                </div>
              </div>
              <div className="mt-4">
                <ProgressBar value={run.progress} />
              </div>
            </div>

            <DeploymentFailure failure={run.failure} status={run.status} />

            <StageStrip stages={run.stages} />

            <DeploymentTimeline stages={run.stages} />

            <MetricsRow metrics={run.metrics} />

            <div className="grid gap-4 md:grid-cols-2">
              <PodTable namespace={run.kubernetes?.namespace} pods={run.kubernetes?.pods || []} />
              <FailedTests failedTests={run.failedTests || []} />
            </div>

            <LogsPanel lines={logs} />
          </div>
        )}
      </div>
    </div>
  );
}
