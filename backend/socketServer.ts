import { Server as SocketIOServer, Socket } from "socket.io";
import http from "http";
import { redis } from "./utils/redis";
import { getCachedUser, getOwnedSession } from "./utils/session";
import { verifyAccessToken } from "./utils/token";
import { isAllowedSocketOrigin } from "./utils/originSecurity";

// the server runs one process per CPU core (see server.ts), and each worker
// only knows its own sockets. emits go through Redis pub/sub so a message
// sent on one worker reaches users connected to any other.
const EMIT_CHANNEL = "socket:emit";

const readBoundedInt = (name: string, fallback: number, min: number, max: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    console.warn(`${name} must be an integer between ${min} and ${max}; using ${fallback}`);
    return fallback;
  }
  return value;
};

const NOTIFICATION_WINDOW_MS = readBoundedInt(
  "SOCKET_NOTIFICATION_WINDOW_MS",
  60_000,
  1_000,
  60 * 60 * 1000
);
const NOTIFICATION_MAX = readBoundedInt("SOCKET_NOTIFICATION_MAX", 10, 1, 1_000);
const ADMIN_NOTIFICATION_MAX = readBoundedInt(
  "SOCKET_ADMIN_NOTIFICATION_MAX",
  30,
  1,
  1_000
);
const MAX_SOCKET_BUFFER_BYTES = readBoundedInt(
  "SOCKET_MAX_BUFFER_BYTES",
  256 * 1024,
  1_024,
  5 * 1024 * 1024
);
const MAX_NOTIFICATION_TITLE = 200;
const MAX_NOTIFICATION_MESSAGE = 1_000;

let io: SocketIOServer | null = null;

export const getIO = () => io;

export const userRoom = (userId: string) => `user_${userId}`;
export const ADMINS_ROOM = "admins";

export interface SocketEventBudget {
  count: number;
  resetAt: number;
}

export interface NotificationSocketState {
  userId?: string;
  role?: string;
  budgets?: Map<string, SocketEventBudget>;
}

export interface NotificationPayload {
  title: string;
  message: string;
  userId?: string;
  createdAt: string;
}

export const validateNotificationPayload = (
  value: unknown
): { title: string; message: string } | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (!title || !message) return null;
  if (title.length > MAX_NOTIFICATION_TITLE || message.length > MAX_NOTIFICATION_MESSAGE) {
    return null;
  }
  return { title, message };
};

// In-memory token bucket per socket. Each worker owns its own sockets, so no
// shared state is needed; the bucket is freed when the socket disconnects.
export const consumeSocketEventBudget = (
  state: NotificationSocketState,
  event: string,
  max: number,
  windowMs: number
): boolean => {
  const now = Date.now();
  const budgets = state.budgets ?? new Map<string, SocketEventBudget>();
  state.budgets = budgets;
  const current = budgets.get(event);
  if (!current || now >= current.resetAt) {
    budgets.set(event, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= max) return false;
  current.count += 1;
  return true;
};

// A signed-in user may raise an alert for the admin dashboard (new question,
// review, etc.). The client-supplied userId is ignored; the authenticated
// socket identity is used and the event is delivered only to admins instead of
// being broadcast to every connected user.
export const handleUserNotification = (
  state: NotificationSocketState,
  data: unknown,
  emit: (rooms: string[], event: string, payload: unknown) => void
): boolean => {
  if (!state.userId) return false;
  if (
    !consumeSocketEventBudget(
      state,
      "notification",
      NOTIFICATION_MAX,
      NOTIFICATION_WINDOW_MS
    )
  ) {
    return false;
  }
  const payload = validateNotificationPayload(data);
  if (!payload) return false;
  emit([ADMINS_ROOM], "newNotification", {
    ...payload,
    userId: state.userId,
    createdAt: new Date().toISOString(),
  } satisfies NotificationPayload);
  return true;
};

// Privileged broadcast, restricted to authenticated admin sockets. Normal
// application notifications should be published server-side with emitToRooms.
export const handleAdminNotification = (
  state: NotificationSocketState,
  data: unknown,
  emit: (rooms: string[], event: string, payload: unknown) => void
): boolean => {
  if (!state.userId || state.role !== "admin") return false;
  if (
    !consumeSocketEventBudget(
      state,
      "adminNotification",
      ADMIN_NOTIFICATION_MAX,
      NOTIFICATION_WINDOW_MS
    )
  ) {
    return false;
  }
  const payload = validateNotificationPayload(data);
  if (!payload) return false;
  emit([], "newNotification", {
    ...payload,
    userId: state.userId,
    createdAt: new Date().toISOString(),
  } satisfies NotificationPayload);
  return true;
};

// deliver `event` to the given rooms (or everyone when rooms is empty) on
// every worker
export const emitToRooms = (rooms: string[], event: string, payload: unknown) => {
  redis
    .publish(EMIT_CHANNEL, JSON.stringify({ rooms, event, payload }))
    .catch((error) => {
      // Redis down: at least reach the sockets on this worker
      console.error("Socket emit publish failed:", error?.message ?? error);
      emitLocally(rooms, event, payload);
    });
};

const emitLocally = (rooms: string[], event: string, payload: unknown) => {
  if (!io) return;
  if (rooms.length === 0) io.emit(event, payload);
  else io.to(rooms).emit(event, payload);
};

const readCookie = (header: string | undefined, name: string) => {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
};

// same checks as the isAutheticated middleware: a valid JWT *and* a live
// server-side session. mobile sends the token in the handshake, the web app
// sends its cookie.
const authenticateSocket = async (
  socket: Socket
): Promise<{ id: string; role?: string } | null> => {
  const token =
    (socket.handshake.auth as { token?: unknown })?.token ||
    readCookie(socket.handshake.headers.cookie, "access_token");
  if (typeof token !== "string" || !token) return null;

  try {
    const decoded = verifyAccessToken(token);
    if (!decoded?.id || !decoded?.sessionId) return null;
    const session = await getOwnedSession(decoded.id, decoded.sessionId);
    if (!session) return null;
    const cached = await getCachedUser(decoded.id);
    const role = cached?.role as string | undefined;
    return { id: String(decoded.id), role };
  } catch {
    return null;
  }
};

export const initSocketServer = (server: http.Server) => {
  io = new SocketIOServer(server, {
    // All in-repo web/mobile clients already connect with WebSocket only.
    // Forcing it avoids Engine.IO long-polling, which would require sticky
    // sessions once more than one worker/instance serves traffic.
    transports: ["websocket"],
    maxHttpBufferSize: MAX_SOCKET_BUFFER_BYTES,
    pingTimeout: 20_000,
    pingInterval: 25_000,
    cors: {
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, false);
          return;
        }

        if (isAllowedSocketOrigin(origin)) {
          callback(null, origin);
          return;
        }

        callback(new Error("Origin not allowed by socket CORS"));
      },
      credentials: true,
      methods: ["GET", "POST"],
    },
    allowRequest: (request, callback) => {
      const origin = request.headers.origin;
      callback(
        origin === undefined || isAllowedSocketOrigin(origin)
          ? null
          : "Origin not allowed",
        origin === undefined || isAllowedSocketOrigin(origin)
      );
    },
  });

  const subscriber = redis.duplicate();
  const subscribeToEmits = () => {
    subscriber.subscribe(EMIT_CHANNEL).catch((error) => {
      console.error("Socket emit subscribe failed:", error?.message ?? error);
    });
  };
  // ioredis resubscribes automatically after a reconnect once subscribe has
  // succeeded, but a failed initial subscribe needs an explicit retry.
  subscriber.on("ready", subscribeToEmits);
  void subscribeToEmits();
  subscriber.on("message", (channel, raw) => {
    if (channel !== EMIT_CHANNEL) return;
    try {
      const { rooms, event, payload } = JSON.parse(raw);
      emitLocally(rooms ?? [], event, payload);
    } catch (error: any) {
      console.error("Bad socket emit message:", error?.message ?? error);
    }
  });

  // anonymous sockets are still allowed (public notification broadcasts),
  // they just never get a chat room
  io.use(async (socket, next) => {
    const user = await authenticateSocket(socket);
    socket.data.userId = user?.id;
    socket.data.role = user?.role;
    next();
  });

  io.on("connection", (socket) => {
    const userId: string | undefined = socket.data.userId;
    if (userId) {
      socket.join(userRoom(userId));
      if (socket.data.role === "admin") socket.join(ADMINS_ROOM);
    }

    // Signed-in users may alert the admin dashboard (e.g. a new question).
    // Anonymous sockets are ignored and the event never fan-outs to everyone.
    socket.on("notification", (data) => {
      handleUserNotification(
        socket.data as NotificationSocketState,
        data,
        emitToRooms
      );
    });

    // Privileged broadcast; only authenticated admin sockets may use it.
    socket.on("adminNotification", (data) => {
      handleAdminNotification(
        socket.data as NotificationSocketState,
        data,
        emitToRooms
      );
    });

    socket.on("disconnect", () => {
      (socket.data as NotificationSocketState).budgets?.clear();
    });

    // kept for older clients. a socket only ever gets its own authenticated
    // room — never one named by the client, or anyone could read others' chats
    socket.on("joinChatRoom", (requestedId: string) => {
      if (userId && String(requestedId) === userId) socket.join(userRoom(userId));
    });

    socket.on("leaveChatRoom", () => {
      // rooms are tied to the authenticated user; nothing to leave
    });
  });
};
