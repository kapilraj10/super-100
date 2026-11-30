import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { adminSensitiveLimiter, chatWriteLimiter } from "../utils/rateLimit";
import {
  getOrCreateConversation,
  getConversations,
  getConversationMessages,
  getChatMentor,
  getChatMentors,
  sendMessage,
  deleteConversation,
  deleteMessage,
} from "../controllers/chat.controller";

const chatRouter = express.Router();

chatRouter.get("/chat-mentor", isAutheticated, getChatMentor);
chatRouter.get("/chat-mentors", isAutheticated, getChatMentors);
chatRouter.post(
  "/conversation",
  isAutheticated,
  chatWriteLimiter,
  getOrCreateConversation
);
chatRouter.get("/conversations", isAutheticated, getConversations);
chatRouter.get(
  "/conversation/:conversationId/messages",
  isAutheticated,
  getConversationMessages
);
chatRouter.post(
  "/conversation/message",
  isAutheticated,
  chatWriteLimiter,
  sendMessage
);
chatRouter.delete(
  "/conversation/message/:messageId",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteMessage
);
chatRouter.delete(
  "/conversation/:conversationId",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteConversation
);

export default chatRouter;
