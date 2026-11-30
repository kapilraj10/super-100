import mongoose, {Document,Model,Schema} from "mongoose";


export interface IOrder extends Document{
    courseId: string;
    subject?: string;
    userId?:string;
    paymentIntentId?: string;
    payment_info: object;
}

const orderSchema = new Schema<IOrder>({
    courseId: {
     type: String,
     required: true
    },
    subject: { type: String },
    userId:{
        type: String,
        required: true
    },
    paymentIntentId: {
        type: String,
        unique: true,
        sparse: true,
    },
    payment_info:{
        type: Object,
        // required: true
    },
},{timestamps: true});

const OrderModel: Model<IOrder> = mongoose.model('Order',orderSchema);

export default OrderModel;