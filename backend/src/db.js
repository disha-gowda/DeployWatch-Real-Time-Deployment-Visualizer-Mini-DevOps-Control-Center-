import mongoose from "mongoose";

export const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/deployvision";

export async function connectDb() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 5000
  });
  return mongoose.connection;
}

