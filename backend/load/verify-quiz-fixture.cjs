/* Verify the stored attempts for a synthetic fixture without modifying data. */
const { readFileSync } = require("node:fs");
const mongoose = require("mongoose");

async function main() {
  const fixture = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const expected = Number(process.argv[3]);
  if (!/^super100_quiz_load_[a-f0-9]{32}$/.test(fixture.database) ||
    !Number.isInteger(fixture.mongoPort) || !Number.isInteger(expected) || expected < 1) {
    throw new Error("Pass a loopback load fixture and the expected number of completed journeys");
  }
  await mongoose.connect(`mongodb://127.0.0.1:${fixture.mongoPort}/${fixture.database}`);
  try {
    const attempts = mongoose.connection.collection("attempts");
    const recent = { quizId: fixture.quizId, startedAt: { $gte: new Date(fixture.createdAt) } };
    const [results] = await attempts.aggregate([
      { $match: recent },
      { $facet: {
        statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        malformed: [
          { $match: {
            status: "completed",
            $expr: { $or: [
              { $ne: [{ $size: "$answers" }, 40] },
              { $ne: [{ $size: { $setUnion: ["$answers.questionIndex", []] } }, 40] },
              { $ne: ["$score", "$correctCount"] },
            ] },
          } },
          { $count: "count" },
        ],
      } },
    ]).toArray();
    console.log(JSON.stringify(results));
    if (results.statuses.length !== 1 || results.statuses[0]._id !== "completed" ||
      results.statuses[0].count !== expected || results.malformed.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    await mongoose.disconnect();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
