import mongoose from "mongoose";

const ProjectSchema = new mongoose.Schema(
  {
    projectId: { type: String, required: true, unique: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true },
    repo: { type: String, required: true },
    branch: { type: String, required: true, default: "main" },
    deployDocker: { type: Boolean, default: true },
    deployKubernetes: { type: Boolean, default: true }
  },
  { timestamps: true }
);

ProjectSchema.index({ userId: 1, name: 1 }, { unique: true });

export const ProjectModel = mongoose.models.Project || mongoose.model("Project", ProjectSchema);

