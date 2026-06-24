import crypto from "node:crypto";
import mongoose from "mongoose";
import { RunModel } from "./models/Run.js";
import { LogLineModel } from "./models/LogLine.js";
import { ProjectModel } from "./models/Project.js";
import { normalizeRepoUrl } from "./schemas.js";

function syntheticCommitSha(repo, branch) {
  const base = `${repo}|${branch}`;
  let h = 0;
  for (let i = 0; i < base.length; i++) h = (h * 31 + base.charCodeAt(i)) >>> 0;
  return h.toString(16).padStart(8, "0").padEnd(40, "0").slice(0, 40);
}

export function newId(prefix = "") {
  const id = crypto.randomBytes(8).toString("hex");
  return prefix ? `${prefix}_${id}` : id;
}

/**
 * Mongo-backed store.
 */
export function createStore() {
  async function createProject({ userId, name, repo, branch = "main", deployDocker = true, deployKubernetes = true }) {
    const projectId = newId("prj");
    const project = {
      projectId,
      userId: new mongoose.Types.ObjectId(userId),
      name: name.trim(),
      repo: normalizeRepoUrl(repo),
      branch: branch.trim(),
      deployDocker,
      deployKubernetes
    };
    await ProjectModel.create(project);
    return project;
  }

  async function listProjects({ userId, limit = 50 } = {}) {
    const q = userId ? { userId: new mongoose.Types.ObjectId(userId) } : {};
    return await ProjectModel.find(q).sort({ updatedAt: -1 }).limit(limit).lean();
  }

  async function getProjectForUser(projectId, userId) {
    return await ProjectModel.findOne({
      projectId,
      userId: new mongoose.Types.ObjectId(userId)
    }).lean();
  }

  async function deleteProjectForUser(projectId, userId) {
    const res = await ProjectModel.deleteOne({
      projectId,
      userId: new mongoose.Types.ObjectId(userId)
    });
    return res.deletedCount === 1;
  }

  async function createRun({
    userId,
    projectId = null,
    projectName = "",
    repo,
    branch,
    commitSha,
    deployDocker = true,
    deployKubernetes = true,
    simulated = false
  }) {
    const runId = newId("run");
    const now = Date.now();
    const repoNorm = normalizeRepoUrl(repo);
    const sha = commitSha && commitSha.length >= 7 ? commitSha : syntheticCommitSha(repoNorm, branch);

    const run = {
      runId,
      userId: new mongoose.Types.ObjectId(userId),
      projectId,
      projectName,
      deployDocker,
      deployKubernetes,
      repo: repoNorm,
      branch,
      commitSha: sha,
      status: "running", // running|success|failed
      progress: 0,
      startedAt: now,
      finishedAt: null,
      stages: [
        { key: "commit", label: "Code Commit", status: "success", startedAt: now, finishedAt: now },
        { key: "build", label: "Build", status: "queued", startedAt: null, finishedAt: null },
        { key: "test", label: "Test", status: "queued", startedAt: null, finishedAt: null },
        { key: "dockerize", label: "Dockerize", status: "queued", startedAt: null, finishedAt: null },
        { key: "deploy", label: "Deploy", status: "queued", startedAt: null, finishedAt: null },
        { key: "monitor", label: "Monitor", status: "queued", startedAt: null, finishedAt: null }
      ],
      failedTests: [],
      kubernetes: {
        namespace: "default",
        pods: []
      },
      metrics: {
        cpuPct: 0,
        memPct: 0,
        netKbps: 0
      },
      failure: null,
      simulated: Boolean(simulated)
    };

    await RunModel.create(run);
    return run;
  }

  async function getRun(runId) {
    return await RunModel.findOne({ runId }).lean();
  }

  async function getRunForUser(runId, userId) {
    return await RunModel.findOne({
      runId,
      userId: new mongoose.Types.ObjectId(userId)
    }).lean();
  }

  async function listRuns({ limit = 20, userId } = {}) {
    const q = userId ? { userId: new mongoose.Types.ObjectId(userId) } : {};
    return await RunModel.find(q)
      .sort({ startedAt: -1 })
      .limit(limit)
      .lean();
  }

  async function appendLog(runId, line) {
    await LogLineModel.create({ runId, ts: Date.now(), line });
    return line;
  }

  async function getLogs(runId, { tail = 200 } = {}) {
    const docs = await LogLineModel.find({ runId })
      .sort({ ts: -1 })
      .limit(tail)
      .lean();
    return docs.reverse().map((d) => d.line);
  }

  async function applyEvent(runId, event) {
    const run = await getRun(runId);
    if (!run) return { ok: false, error: "run_not_found" };

    const now = Date.now();
    switch (event.type) {
      case "stage_update": {
        const stage = run.stages.find((s) => s.key === event.stageKey);
        if (!stage) return { ok: false, error: "stage_not_found" };
        stage.status = event.status;
        if (event.status === "running" && !stage.startedAt) stage.startedAt = now;
        if ((event.status === "success" || event.status === "failed") && !stage.finishedAt) stage.finishedAt = now;
        break;
      }
      case "progress": {
        run.progress = Math.max(0, Math.min(100, event.progress));
        break;
      }
      case "run_status": {
        run.status = event.status;
        if (event.status !== "running" && !run.finishedAt) run.finishedAt = now;
        break;
      }
      case "failed_tests": {
        run.failedTests = event.failedTests;
        break;
      }
      case "k8s_pods": {
        run.kubernetes = {
          namespace: event.namespace || run.kubernetes.namespace,
          pods: event.pods
        };
        break;
      }
      case "metrics": {
        run.metrics = {
          cpuPct: event.cpuPct,
          memPct: event.memPct,
          netKbps: event.netKbps
        };
        break;
      }
      case "log": {
        await appendLog(runId, event.line);
        break;
      }
      case "deployment_failure": {
        run.failure = {
          stageKey: event.stageKey,
          message: event.message,
          suggestedFix: event.suggestedFix
        };
        break;
      }
      default:
        return { ok: false, error: "unknown_event_type" };
    }

    await RunModel.updateOne({ runId }, run);
    return { ok: true, run: await getRun(runId) };
  }

  return {
    createProject,
    listProjects,
    getProjectForUser,
    deleteProjectForUser,
    createRun,
    getRun,
    getRunForUser,
    listRuns,
    appendLog,
    getLogs,
    applyEvent
  };
}

