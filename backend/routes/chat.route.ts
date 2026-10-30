import express from "express";
import { isAutheticated } from "../middleware/auth";
import {
  getOrCreateConversation,
  getConversations,
  getConversationMessages,
  getChatMentor,
  sendMessage,
} from "../controllers/chat.controller";

const chatRouter = express.Router();

chatRouter.get("/chat-mentor", isAutheticated, getChatMentor);
chatRouter.post("/conversation", isAutheticated, getOrCreateConversation);
chatRouter.get("/conversations", isAutheticated, getConversations);
chatRouter.get(
  "/conversation/:conversationId/messages",
  isAutheticated,
  getConversationMessages
);
chatRouter.post("/conversation/message", isAutheticated, sendMessage);

export default chatRouter;