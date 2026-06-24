import mongoose from "mongoose";

const StageSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    status: { type: String, required: true }, // queued|running|success|failed
    startedAt: { type: Number, default: null },
    finishedAt: { type: Number, default: null }
  },
  { _id: false }
);

const FailedTestSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    suite: { type: String, default: null },
    message: { type: String, required: true },
    stack: { type: String, default: null }
  },
  { _id: false }
);

const PodSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    status: { type: String, required: true },
    cpuPct: { type: Number, required: true },
    memPct: { type: Number, required: true },
    restarts: { type: Number, required: true }
  },
  { _id: false }
);

const FailureSchema = new mongoose.Schema(
  {
    stageKey: { type: String, default: null },
    message: { type: String, default: null },
    suggestedFix: { type: String, default: null }
  },
  { _id: false }
);

const RunSchema = new mongoose.Schema(
  {
    runId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    projectId: { type: String, default: null, index: true },
    projectName: { type: String, default: "" },
    deployDocker: { type: Boolean, default: true },
    deployKubernetes: { type: Boolean, default: true },
    repo: { type: String, required: true },
    branch: { type: String, required: true },
    commitSha: { type: String, required: true },
    status: { type: String, required: true }, // running|success|failed
    progress: { type: Number, required: true },
    startedAt: { type: Number, required: true },
    finishedAt: { type: Number, default: null },
    stages: { type: [StageSchema], default: [] },
    failedTests: { type: [FailedTestSchema], default: [] },
    kubernetes: {
      namespace: { type: String, default: "default" },
      pods: { type: [PodSchema], default: [] }
    },
    metrics: {
      cpuPct: { type: Number, default: 0 },
      memPct: { type: Number, default: 0 },
      netKbps: { type: Number, default: 0 }
    },
    failure: { type: FailureSchema, default: null },
    simulated: { type: Boolean, default: false }
  },
  { timestamps: true }
);

RunSchema.index({ userId: 1, startedAt: -1 });
RunSchema.index({ status: 1, startedAt: -1 });

export const RunModel = mongoose.models.Run || mongoose.model("Run", RunSchema);

