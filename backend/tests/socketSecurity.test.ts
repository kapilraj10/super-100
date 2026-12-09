import {
  ADMINS_ROOM,
  handleAdminNotification,
  handleUserNotification,
  validateNotificationPayload,
  type NotificationSocketState,
} from "../socketServer";

jest.mock("../utils/redis", () => ({
  redis: {
    on: jest.fn(),
    duplicate: jest.fn(),
    publish: jest.fn().mockResolvedValue(1),
    subscribe: jest.fn().mockResolvedValue(1),
    eval: jest.fn().mockResolvedValue(1),
  },
}));

const collect = () => {
  const calls: Array<{ rooms: string[]; event: string; payload: any }> = [];
  const emit = (rooms: string[], event: string, payload: unknown) => {
    calls.push({ rooms, event, payload });
  };
  return { calls, emit };
};

describe("socket notification security", () => {
  it("rejects anonymous notifications", () => {
    const state: NotificationSocketState = {};
    const { calls, emit } = collect();
    expect(
      handleUserNotification(
        state,
        { title: "Hi", message: "Hello", userId: "someone" },
        emit
      )
    ).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("rejects invalid payloads", () => {
    const state: NotificationSocketState = { userId: "user-1" };
    const { calls, emit } = collect();
    expect(handleUserNotification(state, { title: "", message: "x" }, emit)).toBe(
      false
    );
    expect(handleUserNotification(state, null, emit)).toBe(false);
    expect(
      handleUserNotification(
        state,
        { title: "x", message: "y".repeat(2_000) },
        emit
      )
    ).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("delivers a user alert only to admins and ignores a spoofed userId", () => {
    const state: NotificationSocketState = { userId: "real-user" };
    const { calls, emit } = collect();
    expect(
      handleUserNotification(
        state,
        { title: "New question", message: "Please help", userId: "admin-1" },
        emit
      )
    ).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].rooms).toEqual([ADMINS_ROOM]);
    expect(calls[0].event).toBe("newNotification");
    expect(calls[0].payload.userId).toBe("real-user");
  });

  it("throttles repeated notification events per socket", () => {
    const state: NotificationSocketState = { userId: "spammer" };
    const { calls, emit } = collect();
    let accepted = 0;
    for (let index = 0; index < 25; index += 1) {
      if (handleUserNotification(state, { title: "t", message: "m" }, emit)) {
        accepted += 1;
      }
    }
    expect(accepted).toBe(10);
    expect(calls).toHaveLength(10);
  });

  it("only lets admins broadcast admin notifications", () => {
    const user = collect();
    expect(
      handleAdminNotification(
        { userId: "user-1", role: "student" },
        { title: "t", message: "m" },
        user.emit
      )
    ).toBe(false);
    expect(user.calls).toHaveLength(0);

    const admin = collect();
    expect(
      handleAdminNotification(
        { userId: "admin-1", role: "admin" },
        { title: "Maintenance", message: "Tonight" },
        admin.emit
      )
    ).toBe(true);
    expect(admin.calls).toHaveLength(1);
    expect(admin.calls[0].rooms).toEqual([]);
    expect(admin.calls[0].payload.userId).toBe("admin-1");
  });

  it("normalizes and bounds notification payload fields", () => {
    expect(validateNotificationPayload({ title: "  a  ", message: " b " })).toEqual(
      { title: "a", message: "b" }
    );
    expect(validateNotificationPayload({ title: "x".repeat(201), message: "y" })).toBeNull();
  });
});
