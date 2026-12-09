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

let io: SocketIOServer | null = null;

export const getIO = () => io;

export const userRoom = (userId: string) => `user_${userId}`;
export const ADMINS_ROOM = "admins";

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
  subscriber.subscribe(EMIT_CHANNEL).catch((error) => {
    console.error("Socket emit subscribe failed:", error?.message ?? error);
  });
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

    // Listen for 'notification' event from the frontend
    socket.on("notification", (data) => {
      // Broadcast the notification data to all connected clients (admin dashboard)
      emitToRooms([], "newNotification", data);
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
