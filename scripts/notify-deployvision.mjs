#!/usr/bin/env node
/**
 * Post a pipeline event to DeployVision from CI.
 *
 * Env:
 *   DEPLOYVISION_URL     — e.g. http://localhost:4000
 *   DEPLOYVISION_API_KEY — matches backend CI_API_KEY
 *   DEPLOYVISION_RUN_ID  — run id from POST /api/ci/runs
 *   DEPLOYVISION_EVENT   — JSON string, e.g. '{"type":"stage_update","stageKey":"build","status":"success"}'
 */
const base = process.env.DEPLOYVISION_URL || "http://localhost:4000";
const apiKey = process.env.DEPLOYVISION_API_KEY || "";
const runId = process.env.DEPLOYVISION_RUN_ID || "";
const eventRaw = process.env.DEPLOYVISION_EVENT || "";

if (!apiKey || !runId || !eventRaw) {
  console.error("Set DEPLOYVISION_API_KEY, DEPLOYVISION_RUN_ID, and DEPLOYVISION_EVENT");
  process.exit(1);
}

let event;
try {
  event = JSON.parse(eventRaw);
} catch {
  console.error("DEPLOYVISION_EVENT must be valid JSON");
  process.exit(1);
}

const res = await fetch(`${base.replace(/\/$/, "")}/api/events`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-deployvision-key": apiKey
  },
  body: JSON.stringify({ runId, event })
});

if (!res.ok) {
  const body = await res.text();
  console.error(`DeployVision notify failed (${res.status}): ${body}`);
  process.exit(1);
}

console.log("DeployVision event posted:", event.type);
