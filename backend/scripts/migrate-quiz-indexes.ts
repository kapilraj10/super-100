import mongoose from "mongoose";
import Attempt from "../models/attempt.model";
import Course from "../models/course.model";

async function main() {
  if (!process.env.DB_URL) throw new Error("DB_URL is required");
  await mongoose.connect(process.env.DB_URL, { autoIndex: false, serverSelectionTimeoutMS: 10_000 });
  try {
    await Attempt.createIndexes();
    await Course.createIndexes();
    console.log("Quiz attempt and course indexes are present");
  } finally {
    await mongoose.disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error("Quiz index migration failed", error);
  process.exitCode = 1;
});
