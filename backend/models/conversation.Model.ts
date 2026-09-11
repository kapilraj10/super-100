import mongoose, { Document, Model, Schema } from "mongoose";

export interface IConversation extends Document {
  participants: any[];
  lastMessage: {
    text: string;
    image?: string;
    senderId: any;
    createdAt: Date;
  } | null;
}

const conversationSchema = new Schema<IConversation>(
  {
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
    lastMessage: {
      text: String,
      image: String,
      senderId: { type: Schema.Types.ObjectId, ref: "User" },
      createdAt: Date,
    },
  },
  { timestamps: true }
);

const ConversationModel: Model<IConversation> = mongoose.model(
  "Conversation",
  conversationSchema
);

export default ConversationModel;