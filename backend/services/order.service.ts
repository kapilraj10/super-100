import { NextFunction, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import OrderModel from "../models/order.Model";


// create new order
export const newOrder = CatchAsyncError(async(data:any,res:Response) => {
    let order;
    if (data.paymentIntentId) {
      try {
        order = await OrderModel.findOneAndUpdate(
          { paymentIntentId: data.paymentIntentId },
          { $setOnInsert: data },
          { new: true, upsert: true }
        );
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        order = await OrderModel.findOne({ paymentIntentId: data.paymentIntentId });
        if (!order) throw error;
      }
    } else {
      order = await OrderModel.create(data);
    }

    res.status(201).json({
        succcess:true,
        order,
    })

});

// Get All Orders
export const getAllOrdersService = async (res: Response) => {
    const orders = await OrderModel.find().sort({ createdAt: -1 });
  
    res.status(201).json({
      success: true,
      orders,
    });
  };
  