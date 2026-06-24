import express from "express";
import cors from "cors";
import http from "node:http";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { Server as SocketIOServer } from "socket.io";
import { createStore } from "./store.js";
import { CreateProjectSchema, CreateRunSchema, EventSchema, LoginSchema, RegisterSchema } from "./schemas.js";
import { startSimulator } from "./simulate.js";
import { connectDb } from "./db.js";
import { UserModel } from "./models/User.js";
import { RunModel } from "./models/Run.js";
import { authMiddleware, authOrCiMiddleware, CI_USER_ID, signUserToken, verifyUserToken } from "./auth.js";

const PORT = Number(process.env.PORT || 4000);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
const ALLOWED_ORIGINS = [...new Set([FRONTEND_ORIGIN, "http://localhost:5173", "http://localhost:8080"])];

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    credentials: true
  })
);

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    credentials: true
  }
});

const store = createStore();
const simulators = new Map(); // runId -> stopFn
const githubOauthStates = new Map(); // state -> { userId, expiresAt }

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || "";
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || "";
const BACKEND_PUBLIC_URL = process.env.BACKEND_PUBLIC_URL || `http://localhost:${PORT}`;
const GITHUB_REDIRECT_URI = process.env.GITHUB_REDIRECT_URI || `${BACKEND_PUBLIC_URL}/api/auth/github/callback`;

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const payload = verifyUserToken(typeof token === "string" ? token : "");
  if (!payload?.sub) {
    next(new Error("unauthorized"));
    return;
  }
  socket.userId = payload.sub;
  next();
});

function broadcastRun(runId) {
  store.getRun(runId).then((run) => {
    if (run) io.to(runId).emit("run", run);
  });
}

function broadcastEvent(runId, event) {
  io.to(runId).emit("event", { runId, event, at: Date.now() });
  broadcastRun(runId);
}

io.on("connection", (socket) => {
  socket.on("subscribe", async ({ runId }) => {
    if (!runId) return;
    const run = await store.getRunForUser(runId, socket.userId);
    if (!run) {
      socket.emit("subscribe_error", { runId, error: "forbidden" });
      return;
    }
    socket.join(runId);
    socket.emit("run", run);
    socket.emit("logs", { runId, lines: await store.getLogs(runId, { tail: 200 }) });
  });
});

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    name: "DeployVision API",
    health: "/health",
    docs: {
      note: "Open the UI at http://localhost:5173 (dev) or http://localhost:8080 (docker)",
      auth: { register: "POST /api/auth/register", login: "POST /api/auth/login", me: "GET /api/auth/me" },
      endpoints: {
        runs: "GET/POST /api/runs (Bearer token)",
        ciRuns: "POST /api/ci/runs (X-DeployVision-Key)",
        run: "GET /api/runs/:runId",
        logs: "GET /api/runs/:runId/logs",
        analytics: "GET /api/analytics/summary (Bearer token)",
        events: "POST /api/events (Bearer or CI key)"
      }
    }
  });
});

app.get("/health", (_req, res) => {
  const mongoReady = mongoose.connection.readyState === 1;
  res.status(mongoReady ? 200 : 503).json({
    ok: mongoReady,
    service: "deployvision-backend",
    mongo: mongoReady ? "connected" : "disconnected",
    ci: Boolean(process.env.CI_API_KEY && CI_USER_ID)
  });
});

async function getRunForRequest(store, runId, req) {
  if (req.ciAuth) return store.getRun(runId);
  return store.getRunForUser(runId, req.user.id);
}

app.get("/api/auth/github/start", authMiddleware, (req, res) => {
  if (!GITHUB_CLIENT_ID) return res.status(400).json({ error: "github_oauth_not_configured" });

  const state = crypto.randomBytes(16).toString("hex");
  githubOauthStates.set(state, { userId: req.user.id, expiresAt: Date.now() + 10 * 60 * 1000 });

  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.searchParams.set("client_id", GITHUB_CLIENT_ID);
  authUrl.searchParams.set("redirect_uri", GITHUB_REDIRECT_URI);
  authUrl.searchParams.set("scope", "read:user repo");
  authUrl.searchParams.set("state", state);

  res.json({ url: authUrl.toString() });
});

app.get("/api/auth/github/callback", async (req, res) => {
  const code = String(req.query.code || "");
  const state = String(req.query.state || "");
  if (!code || !state) return res.status(400).send("Missing code/state");

  const st = githubOauthStates.get(state);
  githubOauthStates.delete(state);
  if (!st || st.expiresAt < Date.now()) return res.status(400).send("Invalid or expired state");
  if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) return res.status(400).send("GitHub OAuth not configured");

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: GITHUB_REDIRECT_URI
      })
    });
    const tokenBody = await tokenRes.json().catch(() => ({}));
    const accessToken = String(tokenBody?.access_token || "");
    if (!accessToken) return res.status(400).send("Token exchange failed");

    const ghUserRes = await fetch("https://api.github.com/user", {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${accessToken}`,
        "user-agent": "deployvision"
      }
    });
    const ghUser = await ghUserRes.json().catch(() => ({}));

    await UserModel.updateOne(
      { _id: st.userId },
      {
        $set: {
          "github.id": typeof ghUser?.id === "number" ? ghUser.id : null,
          "github.login": typeof ghUser?.login === "string" ? ghUser.login : null,
          "github.accessToken": accessToken
        }
      }
    );

    res.redirect(`${FRONTEND_ORIGIN}/?github=connected`);
  } catch {
    res.status(500).send("GitHub OAuth failed");
  }
});

app.get("/api/github/repos", authMiddleware, async (req, res) => {
  try {
    const user = await UserModel.findById(req.user.id).lean();
    const token = user?.github?.accessToken;
    if (!token) return res.status(400).json({ error: "github_not_connected" });

    const ghRes = await fetch("https://api.github.com/user/repos?per_page=100&sort=updated", {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "user-agent": "deployvision"
      }
    });
    const data = await ghRes.json().catch(() => []);
    if (!ghRes.ok) return res.status(502).json({ error: "github_api_error" });

    const repos = Array.isArray(data)
      ? data.map((r) => ({
          id: r.id,
          name: r.name,
          fullName: r.full_name,
          private: Boolean(r.private),
          defaultBranch: r.default_branch,
          updatedAt: r.updated_at,
          htmlUrl: r.html_url
        }))
      : [];
    res.json({ repos });
  } catch {
    res.status(500).json({ error: "server_error" });
  }
});

app.post("/api/auth/register", async (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "invalid_body", details: parsed.error.issues });

  const { username, email, password } = parsed.data;
  const existing = await UserModel.findOne({ $or: [{ email }, { username }] }).lean();
  if (existing) {
    return res.status(409).json({ error: "user_exists" });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await UserModel.create({ username, email, passwordHash });
  const token = signUserToken(user);
  res.status(201).json({
    token,
    user: { id: String(user._id), username: user.username, email: user.email }
  });
});

app.post("/api/auth/login", async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "invalid_body", details: parsed.error.issues });

  const { email, password } = parsed.data;
  const user = await UserModel.findOne({ email });
  if (!user) return res.status(401).json({ error: "invalid_credentials" });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "invalid_credentials" });

  const token = signUserToken(user);
  res.json({
    token,
    user: { id: String(user._id), username: user.username, email: user.email }
  });
});

app.get("/api/auth/me", authMiddleware, async (req, res) => {
  const user = await UserModel.findById(req.user.id).lean();
  if (!user) return res.status(404).json({ error: "user_not_found" });
  res.json({ user: { id: String(user._id), username: user.username, email: user.email } });
});

app.get("/api/runs", authMiddleware, (req, res) => {
  const limit = Number(req.query.limit || 20);
  store
    .listRuns({ limit, userId: req.user.id })
    .then((runs) => res.json({ runs }))
    .catch(() => res.status(500).json({ error: "server_error" }));
});

app.get("/api/runs/:runId", authMiddleware, (req, res) => {
  store
    .getRunForUser(req.params.runId, req.user.id)
    .then((run) => {
      if (!run) return res.status(404).json({ error: "run_not_found" });
      res.json({ run });
    })
    .catch(() => res.status(500).json({ error: "server_error" }));
});

app.get("/api/runs/:runId/logs", authMiddleware, (req, res) => {
  const tail = Number(req.query.tail || 200);
  store
    .getRunForUser(req.params.runId, req.user.id)
    .then((run) => {
      if (!run) return res.status(404).json({ error: "run_not_found" });
      return store.getLogs(req.params.runId, { tail }).then((lines) => {
        res.json({ runId: req.params.runId, lines });
      });
    })
    .catch(() => res.status(500).json({ error: "server_error" }));
});

app.get("/api/projects", authMiddleware, (req, res) => {
  const limit = Number(req.query.limit || 50);
  store
    .listProjects({ limit, userId: req.user.id })
    .then((projects) => res.json({ projects }))
    .catch(() => res.status(500).json({ error: "server_error" }));
});

app.post("/api/projects", authMiddleware, async (req, res) => {
  const parsed = CreateProjectSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "invalid_body", details: parsed.error.issues });

  try {
    const deployDocker = parsed.data.deployDocker !== false;
    const deployKubernetes = parsed.data.deployKubernetes !== false;
    const project = await store.createProject({
      userId: req.user.id,
      name: parsed.data.name,
      repo: parsed.data.repo,
      branch: parsed.data.branch,
      deployDocker,
      deployKubernetes
    });
    res.status(201).json({ project });
  } catch (e) {
    const msg = String(e?.message || "");
    if (msg.includes("E11000")) return res.status(409).json({ error: "project_exists" });
    res.status(500).json({ error: "server_error" });
  }
});

app.delete("/api/projects/:projectId", authMiddleware, async (req, res) => {
  try {
    const ok = await store.deleteProjectForUser(req.params.projectId, req.user.id);
    if (!ok) return res.status(404).json({ error: "project_not_found" });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: "server_error" });
  }
});

app.get("/api/analytics/summary", authMiddleware, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user.id);
    const runs = await RunModel.find({ userId }).lean();
    const finished = runs.filter((r) => r.finishedAt != null);
    const successCount = finished.filter((r) => r.status === "success").length;
    const failedCount = finished.filter((r) => r.status === "failed").length;
    const runningCount = runs.filter((r) => r.status === "running").length;
    const avgDurationSec =
      finished.length === 0
        ? null
        : Math.round(
            finished.reduce((acc, r) => acc + (r.finishedAt - r.startedAt), 0) / finished.length / 1000
          );
    const projectKeys = new Set(
      runs.map((r) => (r.projectName && r.projectName.trim()) || r.repo || "").filter(Boolean)
    );
    res.json({
      totalRuns: runs.length,
      finishedRuns: finished.length,
      successCount,
      failedCount,
      runningCount,
      successRatePct: finished.length ? Math.round((successCount / finished.length) * 100) : null,
      avgDurationSec,
      activeProjects: projectKeys.size
    });
  } catch {
    res.status(500).json({ error: "server_error" });
  }
});

function finishCreateRun(req, res, run, simulatePipeline) {
  broadcastRun(run.runId);
  if (simulatePipeline) {
    const stop = startSimulator({ store, io, runId: run.runId });
    simulators.set(run.runId, stop);
  }
  res.status(201).json({ run });
}

app.post("/api/runs", authMiddleware, (req, res) => {
  const simulatePipeline = req.body?.simulate !== false;
  const body = { ...req.body };
  delete body.simulate;
  const parsed = CreateRunSchema.safeParse(body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "invalid_body", details: parsed.error.issues });

  Promise.resolve()
    .then(async () => {
      if (parsed.data.projectId) {
        const project = await store.getProjectForUser(parsed.data.projectId, req.user.id);
        if (!project) return { ok: false, status: 404, body: { error: "project_not_found" } };

        const projectName = parsed.data.projectName?.trim() || project.name || "";
        const run = await store.createRun({
          userId: req.user.id,
          projectId: project.projectId,
          projectName,
          repo: project.repo,
          branch: project.branch,
          commitSha: parsed.data.commitSha,
          deployDocker: parsed.data.deployDocker ?? project.deployDocker,
          deployKubernetes: parsed.data.deployKubernetes ?? project.deployKubernetes,
          simulated: simulatePipeline
        });
        return { ok: true, run };
      }

      const deployDocker = parsed.data.deployDocker !== false;
      const deployKubernetes = parsed.data.deployKubernetes !== false;
      const projectName = parsed.data.projectName?.trim() || "";
      const run = await store.createRun({
        userId: req.user.id,
        projectName,
        repo: parsed.data.repo,
        branch: parsed.data.branch,
        commitSha: parsed.data.commitSha,
        deployDocker,
        deployKubernetes,
        simulated: simulatePipeline
      });
      return { ok: true, run };
    })
    .then((out) => {
      if (!out.ok) return res.status(out.status).json(out.body);
      finishCreateRun(req, res, out.run, simulatePipeline);
    })
    .catch(() => res.status(500).json({ error: "server_error" }));
});

app.post("/api/ci/runs", authOrCiMiddleware, (req, res) => {
  if (!req.ciAuth) return res.status(403).json({ error: "ci_key_required" });
  if (!CI_USER_ID) return res.status(503).json({ error: "ci_user_not_configured" });

  const parsed = CreateRunSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "invalid_body", details: parsed.error.issues });

  const deployDocker = parsed.data.deployDocker !== false;
  const deployKubernetes = parsed.data.deployKubernetes !== false;
  const projectName = parsed.data.projectName?.trim() || "";
  const repo = parsed.data.repo;
  const branch = parsed.data.branch || "main";
  if (!repo) return res.status(400).json({ error: "repo_required" });

  store
    .createRun({
      userId: CI_USER_ID,
      projectName,
      repo,
      branch,
      commitSha: parsed.data.commitSha,
      deployDocker,
      deployKubernetes,
      simulated: false
    })
    .then((run) => finishCreateRun(req, res, run, false))
    .catch(() => res.status(500).json({ error: "server_error" }));
});

app.post("/api/events", authOrCiMiddleware, (req, res) => {
  const runId = req.body?.runId;
  if (!runId) return res.status(400).json({ error: "missing_runId" });

  getRunForRequest(store, runId, req).then((owned) => {
    if (!owned) return res.status(404).json({ error: "run_not_found" });

    const parsed = EventSchema.safeParse(req.body?.event);
    if (!parsed.success) return res.status(400).json({ error: "invalid_event", details: parsed.error.issues });

    store
      .applyEvent(runId, parsed.data)
      .then((applied) => {
        if (!applied.ok) return res.status(404).json({ error: applied.error });

        const stop = simulators.get(runId);
        if (stop) {
          stop();
          simulators.delete(runId);
        }

        broadcastEvent(runId, parsed.data);
        res.json({ ok: true });
      })
      .catch(() => res.status(500).json({ error: "server_error" }));
  });
});

connectDb()
  .then(() => {
    server.listen(PORT, () => {
      // Note: avoid logging secrets
      console.log(`DeployVision backend listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err?.message || err);
    process.exitCode = 1;
  });
