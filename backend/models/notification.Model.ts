import mongoose, {Document,Model,Schema}  from "mongoose";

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


const NotificationModel: Model<INotification> = mongoose.model('Notification',notificationSchema);

export default NotificationModel;
