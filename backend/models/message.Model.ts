import mongoose, { Document, Model, Schema } from "mongoose";

export interface IMessage extends Document {
  conversationId: any;
  sender: any;
  text: string;
  image: {
    public_id: string;
    url: string;
  } | null;
  read: boolean;
}

const messageSchema = new Schema<IMessage>(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    text: {
      type: String,
      default: "",
    },
    image: {
      public_id: String,
      url: String,
    },
    read: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

const MessageModel: Model<IMessage> = mongoose.model("Message", messageSchema);

export default MessageModel;