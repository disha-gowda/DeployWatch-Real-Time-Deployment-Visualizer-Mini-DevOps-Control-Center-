const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function sample(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

const SIMULATE_FAILURES = process.env.SIMULATE_FAILURES === "true";

function isoTime() {
  return new Date().toISOString();
}

export function startSimulator({ store, io, runId, tickMs = 900 }) {
  let stopped = false;

  async function emitEvent(event) {
    await store.applyEvent(runId, event);
    io.to(runId).emit("event", { runId, event, at: Date.now() });
    const run = await store.getRun(runId);
    io.to(runId).emit("run", run);
  }

  async function log(line) {
    await emitEvent({ type: "log", line: `[${isoTime()}] ${line}` });
  }

  async function stage(stageKey, label, durationSteps = 3) {
    await emitEvent({ type: "stage_update", stageKey, status: "running" });
    await log(`${label} started`);

    for (let i = 0; i < durationSteps; i++) {
      if (stopped) return;
      const current = await store.getRun(runId);
      const nextProgress = clamp((current?.progress || 0) + rand(4, 10), 0, 99);
      await emitEvent({ type: "progress", progress: nextProgress });

      await emitEvent({
        type: "metrics",
        cpuPct: clamp(rand(15, 95), 0, 100),
        memPct: clamp(rand(10, 90), 0, 100),
        netKbps: Math.round(rand(50, 2500))
      });

      const pods = [
        { name: "auth-service", status: "Running", cpuPct: clamp(rand(5, 70), 0, 100), memPct: clamp(rand(5, 80), 0, 100), restarts: 0 },
        {
          name: "payment-api",
          status: SIMULATE_FAILURES && Math.random() < 0.15 ? "CrashLoopBackOff" : "Running",
          cpuPct: clamp(rand(10, 98), 0, 100),
          memPct: clamp(rand(10, 98), 0, 100),
          restarts: SIMULATE_FAILURES && Math.random() < 0.25 ? 1 : 0
        },
        { name: "web-frontend", status: "Running", cpuPct: clamp(rand(5, 60), 0, 100), memPct: clamp(rand(5, 70), 0, 100), restarts: 0 }
      ];

      await emitEvent({ type: "k8s_pods", namespace: "default", pods });

      await log(
        sample([
          "Pulling dependencies...",
          "Installing packages...",
          "Running checks...",
          "Executing step...",
          "Streaming logs...",
          "Waiting for readiness probes..."
        ])
      );

      await sleep(tickMs);
    }

    if (stopped) return;
    await emitEvent({ type: "stage_update", stageKey, status: "success" });
    await log(`${label} finished`);
  }

  async function run() {
    await log("Pipeline run created");

    await stage("build", "Build", 3);
    if (stopped) return;

    const failTests = SIMULATE_FAILURES && Math.random() < 0.2;
    await emitEvent({ type: "stage_update", stageKey: "test", status: "running" });
    await log("Tests started");
    await sleep(tickMs * 2);

    if (failTests) {
      await emitEvent({ type: "stage_update", stageKey: "test", status: "failed" });
      await emitEvent({
        type: "failed_tests",
        failedTests: [
          { suite: "auth", name: "should refresh token", message: "Expected 200, got 500", stack: "AuthService.refreshToken -> HttpError(500)" },
          { suite: "payments", name: "should create charge", message: "Redis timeout", stack: "PaymentWorker.enqueue -> TimeoutError" }
        ]
      });
      await emitEvent({
        type: "deployment_failure",
        stageKey: "test",
        message: "CI tests failed (2 cases)",
        suggestedFix: "Inspect failing suites below, fix code or test data, then redeploy. Check for flaky timeouts and missing env vars in the pipeline."
      });
      await log("Tests failed: 2 failing tests");
      const cur = await store.getRun(runId);
      await emitEvent({ type: "progress", progress: clamp(cur?.progress || 0, 0, 95) });
      await emitEvent({ type: "run_status", status: "failed" });
      await log("Pipeline failed");
      return;
    }

    await emitEvent({ type: "stage_update", stageKey: "test", status: "success" });
    await log("All tests passed");

    await stage("dockerize", "Dockerize", 2);
    if (stopped) return;

    const deployFailureScenarios = [
      {
        message: "Port 8080 already in use on the node",
        suggestedFix: "Change Service targetPort or hostPort in your Deployment, or pick a free node port."
      },
      {
        message: "ImagePullBackOff: registry authentication failed",
        suggestedFix: "Add imagePullSecrets to the namespace or verify your registry credentials and image tag."
      },
      {
        message: "CrashLoopBackOff: container exited with code 1",
        suggestedFix: "Check application logs and readiness probes; validate CMD/ENTRYPOINT and required environment variables."
      },
      {
        message: "Exceeded resource quota for namespace",
        suggestedFix: "Reduce CPU/memory requests, scale down replicas, or ask the cluster admin to raise the namespace quota."
      }
    ];

    const failDeploy = SIMULATE_FAILURES && Math.random() < 0.12;
    if (failDeploy) {
      await emitEvent({ type: "stage_update", stageKey: "deploy", status: "running" });
      await log("Rolling out Deployment to cluster…");
      await sleep(tickMs * 2);
      if (stopped) return;
      const hint = sample(deployFailureScenarios);
      await emitEvent({ type: "stage_update", stageKey: "deploy", status: "failed" });
      await emitEvent({
        type: "deployment_failure",
        stageKey: "deploy",
        message: hint.message,
        suggestedFix: hint.suggestedFix
      });
      const cur = await store.getRun(runId);
      await emitEvent({ type: "progress", progress: clamp(cur?.progress || 0, 0, 95) });
      await emitEvent({ type: "run_status", status: "failed" });
      await log("Deployment failed");
      return;
    }

    await stage("deploy", "Deploy", 3);
    if (stopped) return;
    await stage("monitor", "Monitor", 2);

    if (stopped) return;
    await emitEvent({ type: "progress", progress: 100 });
    await emitEvent({ type: "run_status", status: "success" });
    await log("Pipeline succeeded");
  }

  run().catch(() => {});

  return () => {
    stopped = true;
  };
}
