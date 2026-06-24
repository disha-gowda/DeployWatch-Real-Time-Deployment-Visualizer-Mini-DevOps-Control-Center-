import { z } from "zod";

export const RegisterSchema = z.object({
  username: z.string().min(2).max(32).trim(),
  email: z.string().email().trim(),
  password: z.string().min(8).max(128)
});

export const LoginSchema = z.object({
  email: z.string().email().trim(),
  password: z.string().min(1).max(128)
});

export const CreateProjectSchema = z.object({
  name: z.string().min(1).max(120).trim(),
  repo: z.string().min(1).max(500),
  branch: z.string().min(1).max(120).default("main"),
  deployDocker: z.boolean().optional(),
  deployKubernetes: z.boolean().optional()
});

export const CreateRunSchema = z.object({
  projectId: z.string().min(1).max(80).optional(),
  projectName: z.string().min(1).max(120).optional(),
  repo: z.string().min(1).max(500).optional(),
  branch: z.string().min(1).max(120).default("main").optional(),
  commitSha: z.string().min(7).max(40).optional(),
  deployDocker: z.boolean().optional(),
  deployKubernetes: z.boolean().optional(),
  simulate: z.boolean().optional()
})
  .refine((v) => Boolean(v.projectId) || (Boolean(v.repo) && Boolean(v.branch)), {
    message: "Either projectId or (repo + branch) is required"
  });

export function normalizeRepoUrl(input) {
  const s = String(input).trim();
  try {
    const u = new URL(s);
    if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
  } catch {
    /* treat as ssh or short name */
  }
  return s;
}

const StageStatus = z.enum(["queued", "running", "success", "failed"]);

export const EventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("stage_update"),
    stageKey: z.enum(["commit", "build", "test", "dockerize", "deploy", "monitor"]),
    status: StageStatus
  }),
  z.object({
    type: z.literal("progress"),
    progress: z.number().min(0).max(100)
  }),
  z.object({
    type: z.literal("run_status"),
    status: z.enum(["running", "success", "failed"])
  }),
  z.object({
    type: z.literal("failed_tests"),
    failedTests: z.array(
      z.object({
        name: z.string().min(1),
        suite: z.string().min(1).optional(),
        message: z.string().min(1),
        stack: z.string().min(1).optional()
      })
    )
  }),
  z.object({
    type: z.literal("k8s_pods"),
    namespace: z.string().min(1).optional(),
    pods: z.array(
      z.object({
        name: z.string().min(1),
        status: z.enum(["Running", "Pending", "CrashLoopBackOff", "Failed", "Succeeded", "Unknown"]),
        cpuPct: z.number().min(0).max(100),
        memPct: z.number().min(0).max(100),
        restarts: z.number().int().min(0)
      })
    )
  }),
  z.object({
    type: z.literal("metrics"),
    cpuPct: z.number().min(0).max(100),
    memPct: z.number().min(0).max(100),
    netKbps: z.number().min(0)
  }),
  z.object({
    type: z.literal("log"),
    line: z.string().min(1).max(1000)
  }),
  z.object({
    type: z.literal("deployment_failure"),
    stageKey: z.enum(["commit", "build", "test", "dockerize", "deploy", "monitor"]),
    message: z.string().min(1).max(2000),
    suggestedFix: z.string().min(1).max(2000)
  })
]);

