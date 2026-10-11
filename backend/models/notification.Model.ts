import mongoose, {Document,Model,Schema}  from "mongoose";
import { sendPushToUser } from "../utils/push";

export interface INotification extends Document{
   title: string;
   message: string;
   status: string;
   userId?: string;
}

const notificationSchema = new Schema<INotification>({
    title:{
        type: String,
        required: true
    },
    message:{
        type:String,
        required: true,
    },
    status:{
        type: String,
        required: true,
        default: "unread"
    },
    // when set, the notification belongs to a specific user;
    // notifications without a userId are internal/admin records
    userId:{
        type: String,
        default: null,
        index: true,
    }
},{timestamps: true});


// every newly created user notification is also pushed to the user's phone
notificationSchema.pre("save", function (next) {
    this.$locals.wasNew = this.isNew;
    next();
});

notificationSchema.post("save", function (doc) {
    if (doc.$locals.wasNew && doc.userId) {
        void sendPushToUser(String(doc.userId), doc.title, doc.message, {
            type: "notification",
            notificationId: String(doc._id),
        });
    }
});

const NotificationModel: Model<INotification> = mongoose.model('Notification',notificationSchema);

export default NotificationModel;
