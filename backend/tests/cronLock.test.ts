import { redis } from "../utils/redis";
import { runCronJobWithLock } from "../utils/cron";

jest.mock("../utils/redis", () => ({
  redis: {
    set: jest.fn(),
    eval: jest.fn().mockResolvedValue(1),
  },
}));

const mockedSet = redis.set as jest.Mock;
const mockedEval = redis.eval as jest.Mock;

describe("cron distributed lock", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not run the job when another instance holds the lock", async () => {
    mockedSet.mockResolvedValueOnce(null);
    const job = jest.fn().mockResolvedValue(undefined);

    await expect(runCronJobWithLock("*/5 * * * *", job)).resolves.toBe(false);
    expect(job).not.toHaveBeenCalled();
    expect(mockedEval).not.toHaveBeenCalled();
  });

  it("runs once and releases the lock when acquired", async () => {
    mockedSet.mockResolvedValueOnce("OK");
    const job = jest.fn().mockResolvedValue(undefined);

    await expect(runCronJobWithLock("*/5 * * * *", job)).resolves.toBe(true);
    expect(job).toHaveBeenCalledTimes(1);
    expect(mockedEval).toHaveBeenCalledTimes(1);
  });

  it("skips the job if Redis is unavailable", async () => {
    mockedSet.mockRejectedValueOnce(new Error("redis down"));
    const job = jest.fn().mockResolvedValue(undefined);

    await expect(runCronJobWithLock("*/5 * * * *", job)).resolves.toBe(false);
    expect(job).not.toHaveBeenCalled();
  });
});
