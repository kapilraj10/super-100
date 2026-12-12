/* Collect safe aggregate telemetry from the isolated MongoDB. */
const mongoose = require("mongoose");
const port = Number(process.env.QUIZ_LOAD_MONGO_PORT || 27187);

async function main() {
  await mongoose.connect(`mongodb://127.0.0.1:${port}/admin`);
  let prior;
  while (true) {
    const status = await mongoose.connection.db.admin().serverStatus();
    const busy = status.opLatencies.reads.ops + status.opLatencies.writes.ops;
    console.log(JSON.stringify({
      at: new Date().toISOString(),
      active: status.connections.active, connections: status.connections.current,
      rssMiB: status.mem.resident, readWriteOps: prior === undefined ? undefined : busy - prior,
    }));
    prior = busy;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
