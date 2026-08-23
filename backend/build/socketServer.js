"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.initSocketServer = void 0;
const socket_io_1 = require("socket.io");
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
const initSocketServer = (server) => {
    const io = new socket_io_1.Server(server, {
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
            io.emit("newNotification", data);
        });
        socket.on("disconnect", () => {
            console.log("A user disconnected");
        });
    });
};
exports.initSocketServer = initSocketServer;
