import { NextFunction, Request, Response } from "express";
import { uploadMedia } from "../utils/media";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import ConversationModel from "../models/conversation.Model";
import MessageModel from "../models/message.Model";
import userModel from "../models/user.model";
import { ADMINS_ROOM, emitToRooms, userRoom } from "../socketServer";
import { sendPushToUser } from "../utils/push";

// upload a base64 image to media storage (reuses the pattern from payment.controller)
async function uploadChatImage(image: string): Promise<{
  public_id: string;
  url: string;
}> {
  const myCloud = await uploadMedia(image, { folder: "chat" });
  return { public_id: myCloud.public_id, url: myCloud.secure_url };
}

function isValidObjectId(id: any): boolean {
  return id && String(id).match(/^[0-9a-fA-F]{24}$/) !== null;
}

// get or create a conversation between the current user and someone else.
// body: { recipientId }     -> chat with that user
// body: { mentor: true }    -> chat with the first admin (mentor)
export const getOrCreateConversation = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = String((req.user as any)?._id);
      const { recipientId, mentor } = req.body as {
        recipientId?: string;
        mentor?: boolean;
      };

      let otherUserId: string | null = null;
      if (mentor) {
        const mentorUser = await userModel.findOne({ role: "admin" }).lean();
        if (!mentorUser) {
          return next(new ErrorHandler("Mentor is not available yet", 404));
        }
        otherUserId = String(mentorUser._id);
      } else if (recipientId && isValidObjectId(recipientId)) {
        otherUserId = recipientId;
      } else {
        return next(new ErrorHandler("Please provide a recipient", 400));
      }

      if (String(otherUserId) === userId) {
        return next(new ErrorHandler("You cannot chat with yourself", 400));
      }

      // find existing conversation (order of participants does not matter)
      let conversation = await ConversationModel.findOne({
        participants: { $all: [userId, otherUserId] },
      }).populate({ path: "participants", model: "User", select: "name email avatar role" });

      if (!conversation) {
        conversation = await ConversationModel.create({
          participants: [userId, otherUserId],
          lastMessage: null,
        });
        conversation = await (
          conversation as any
        ).populate({ path: "participants", model: "User", select: "name email avatar role" });
      }

      res.status(200).json({ success: true, conversation });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// list conversations. admins see everything, normal users only their own.
export const getConversations = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user as any;
      const userId = String(user?._id);

      let conversations;
      if (user?.role === "admin") {
        conversations = await ConversationModel.find({})
          .populate({ path: "participants", model: "User", select: "name email avatar role" })
          .sort({ updatedAt: -1 });
      } else {
        conversations = await ConversationModel.find({
          participants: { $in: [userId] },
        })
          .populate({ path: "participants", model: "User", select: "name email avatar role" })
          .sort({ updatedAt: -1 });
      }

      res.status(200).json({ success: true, conversations });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const getConversationMessages = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user as any;
      const userId = String(user?._id);
      const { conversationId } = req.params;

      if (!isValidObjectId(conversationId)) {
        return next(new ErrorHandler("Invalid conversation id", 400));
      }

      const conversation = await ConversationModel.findById(conversationId);
      if (!conversation) {
        return next(new ErrorHandler("Conversation not found", 404));
      }

      const isParticipant = conversation.participants.some(
        (p: any) => String(p) === userId
      );
      if (!isParticipant && user?.role !== "admin") {
        return next(
          new ErrorHandler("You cannot access this conversation", 403)
        );
      }

      const messages = await MessageModel.find({ conversationId })
        .populate({ path: "sender", model: "User", select: "name email avatar role" })
        .sort({ createdAt: 1 });

      // mark incoming messages as read
      await MessageModel.updateMany(
        {
          conversationId,
          sender: { $ne: userId },
          read: false,
        },
        { $set: { read: true } }
      );

      res.status(200).json({ success: true, messages });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// send a message with optional photo. body: { conversationId, text, image }
export const sendMessage = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user as any;
      const userId = String(user?._id);
      const { conversationId, text, image } = req.body as {
        conversationId?: string;
        text?: string;
        image?: string;
      };

      if (!isValidObjectId(conversationId)) {
        return next(new ErrorHandler("Invalid conversation id", 400));
      }
      if (!text && !image) {
        return next(new ErrorHandler("Message cannot be empty", 400));
      }

      const conversation = await ConversationModel.findById(conversationId);
      if (!conversation) {
        return next(new ErrorHandler("Conversation not found", 404));
      }

      const isParticipant = conversation.participants.some(
        (p: any) => String(p) === userId
      );
      if (!isParticipant && user?.role !== "admin") {
        return next(
          new ErrorHandler("You cannot send to this conversation", 403)
        );
      }

      let uploadedImage: { public_id: string; url: string } | null = null;
      if (image) {
        // upload if it's a base64 data URL, otherwise reuse an https url as-is
        if (typeof image === "string" && image.startsWith("data:")) {
          uploadedImage = await uploadChatImage(image);
        } else if (typeof image === "string" && image.startsWith("http")) {
          uploadedImage = { public_id: "", url: image };
        }
      }

      const newMessage = await MessageModel.create({
        conversationId,
        sender: userId,
        text: text || "",
        image: uploadedImage,
        read: false,
      });

      conversation.lastMessage = {
        text: text || "Photo",
        image: uploadedImage?.url,
        senderId: userId as any,
        createdAt: new Date(),
      };
      await conversation.save();

      const populatedMessage = await (
        newMessage as any
      ).populate({ path: "sender", model: "User", select: "name email avatar role" });

      // realtime to both participants, plus every admin (any admin can
      // answer from the dashboard)
      const participantIds = (conversation.participants ?? []).map((p: any) => String(p));
      emitToRooms(
        [...participantIds.map(userRoom), ADMINS_ROOM],
        "chatMessage",
        populatedMessage.toJSON ? populatedMessage.toJSON() : populatedMessage
      );

      // phone notification for everyone in the chat except the sender
      const senderName = user?.role === "admin" ? `${user?.name || "Mentor"} (Mentor)` : user?.name || "New message";
      const preview = text ? String(text).slice(0, 140) : "📷 Sent a photo";
      for (const pid of participantIds) {
        if (pid === userId) continue;
        void sendPushToUser(pid, senderName, preview, {
          type: "chat",
          conversationId: String(conversationId),
        });
      }

      res.status(200).json({ success: true, message: populatedMessage });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);