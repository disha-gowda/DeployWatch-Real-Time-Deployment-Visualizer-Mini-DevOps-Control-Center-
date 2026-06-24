import mongoose from "mongoose";

const LogLineSchema = new mongoose.Schema(
  {
    runId: { type: String, required: true, index: true },
    ts: { type: Number, required: true, index: true },
    line: { type: String, required: true }
  },
  { timestamps: true }
);

LogLineSchema.index({ runId: 1, ts: 1 });

export const LogLineModel =
  mongoose.models.LogLine || mongoose.model("LogLine", LogLineSchema);

