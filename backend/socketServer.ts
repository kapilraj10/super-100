import { Server as SocketIOServer } from "socket.io";
import http from "http";

const allowedOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://elearninglms.netlify.app",
  ...(process.env.ORIGIN
    ? process.env.ORIGIN.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : []),
];

let io: SocketIOServer | null = null;

export const getIO = () => io;

export const initSocketServer = (server: http.Server) => {
  io = new SocketIOServer(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }

        callback(new Error(`Origin ${origin} not allowed by socket CORS`));
      },
      credentials: true,
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    console.log("A user connected");

    // Listen for 'notification' event from the frontend
    socket.on("notification", (data) => {
      // Broadcast the notification data to all connected clients (admin dashboard)
      io?.emit("newNotification", data);
    });

    // Join a private room so chat messages can be delivered to this user
    socket.on("joinChatRoom", (userId: string) => {
      if (!userId) return;
      socket.join(`user_${userId}`);
      console.log(`User ${userId} joined chat room`);
    });

    socket.on("leaveChatRoom", (userId: string) => {
      if (!userId) return;
      socket.leave(`user_${userId}`);
    });

    socket.on("disconnect", () => {
      console.log("A user disconnected");
    });
  });
};