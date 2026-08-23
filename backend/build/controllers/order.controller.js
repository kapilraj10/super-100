"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initiateKhaltiPayment = exports.getAllOrders = exports.createOrder = void 0;
const catchAsyncErrors_1 = require("../middleware/catchAsyncErrors");
const ErrorHandler_1 = __importDefault(require("../utils/ErrorHandler"));
const user_model_1 = __importDefault(require("../models/user.model"));
const course_model_1 = __importDefault(require("../models/course.model"));
const path_1 = __importDefault(require("path"));
const ejs_1 = __importDefault(require("ejs"));
const sendMail_1 = __importDefault(require("../utils/sendMail"));
const notification_Model_1 = __importDefault(require("../models/notification.Model"));
const order_service_1 = require("../services/order.service");
const redis_1 = require("../utils/redis");
const axios_1 = __importDefault(require("axios"));
require("dotenv").config();
const khaltiBaseUrl = process.env.KHALTI_BASE_URL || "https://dev.khalti.com/api/v2";
const getKhaltiAuthHeaders = () => ({
    Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
    "Content-Type": "application/json",
});
const lookupKhaltiPayment = async (pidx) => {
    const response = await axios_1.default.post(`${khaltiBaseUrl}/epayment/lookup/`, { pidx }, {
        headers: getKhaltiAuthHeaders(),
    });
    return response.data;
};
// create order
exports.createOrder = (0, catchAsyncErrors_1.CatchAsyncError)(async (req, res, next) => {
    try {
        const { courseId, payment_info } = req.body;
        const user = await user_model_1.default.findById(req.user?._id);
        if (!user) {
            return next(new ErrorHandler_1.default("User not found", 404));
        }
        const courseExistInUser = user?.courses.some((course) => course._id.toString() === courseId);
        if (courseExistInUser) {
            return next(new ErrorHandler_1.default("You have already purchased this course", 400));
        }
        const course = await course_model_1.default.findById(courseId);
        if (!course) {
            return next(new ErrorHandler_1.default("Course not found", 404));
        }
        let verifiedPaymentInfo = payment_info;
        const khaltiPaymentInfo = payment_info;
        if (Number(course.price) > 0) {
            if (!khaltiPaymentInfo?.provider) {
                return next(new ErrorHandler_1.default("Payment information is required", 400));
            }
            if (khaltiPaymentInfo.provider !== "khalti" ||
                !khaltiPaymentInfo.pidx ||
                typeof khaltiPaymentInfo.pidx !== "string") {
                return next(new ErrorHandler_1.default("Invalid Khalti payment data", 400));
            }
            const khaltiPayment = await lookupKhaltiPayment(khaltiPaymentInfo.pidx);
            if (khaltiPayment?.status !== "Completed") {
                return next(new ErrorHandler_1.default("Payment not completed", 400));
            }
            const expectedAmount = Math.round(Number(course.price) * 100);
            const paidAmount = Number(khaltiPayment?.total_amount || khaltiPayment?.amount || 0);
            if (paidAmount !== expectedAmount) {
                return next(new ErrorHandler_1.default("Payment amount mismatch", 400));
            }
            verifiedPaymentInfo = {
                provider: "khalti",
                pidx: khaltiPaymentInfo.pidx,
                transaction_id: khaltiPaymentInfo.transaction_id,
                status: khaltiPayment?.status,
                verification: khaltiPayment,
            };
        }
        const data = {
            courseId: course._id,
            userId: user._id,
            payment_info: verifiedPaymentInfo,
        };
        const mailData = {
            order: {
                _id: course._id.toString().slice(0, 6),
                name: course.name,
                price: course.price,
                date: new Date().toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                }),
            },
        };
        const html = await ejs_1.default.renderFile(path_1.default.join(__dirname, "../mails/order-confirmation.ejs"), { order: mailData });
        try {
            if (user) {
                await (0, sendMail_1.default)({
                    email: user.email,
                    subject: "Order Confirmation",
                    template: "order-confirmation.ejs",
                    data: mailData,
                });
            }
        }
        catch (error) {
            return next(new ErrorHandler_1.default(error.message, 500));
        }
        user.courses.push(course._id);
        await redis_1.redis.set(req.user?._id, JSON.stringify(user));
        await user.save();
        await notification_Model_1.default.create({
            user: user?._id,
            title: "New Order",
            message: `You have a new order from ${course?.name}`,
        });
        course.purchased = course.purchased + 1;
        await course.save();
        (0, order_service_1.newOrder)(data, res, next);
    }
    catch (error) {
        return next(new ErrorHandler_1.default(error.message, 500));
    }
});
// get All orders --- only for admin
exports.getAllOrders = (0, catchAsyncErrors_1.CatchAsyncError)(async (req, res, next) => {
    try {
        (0, order_service_1.getAllOrdersService)(res);
    }
    catch (error) {
        return next(new ErrorHandler_1.default(error.message, 500));
    }
});
// initiate khalti payment
exports.initiateKhaltiPayment = (0, catchAsyncErrors_1.CatchAsyncError)(async (req, res, next) => {
    try {
        const { courseId } = req.body;
        if (!courseId) {
            return next(new ErrorHandler_1.default("courseId is required", 400));
        }
        if (!process.env.KHALTI_SECRET_KEY) {
            return next(new ErrorHandler_1.default("Khalti secret key is not configured", 500));
        }
        const course = await course_model_1.default.findById(courseId);
        const user = await user_model_1.default.findById(req.user?._id);
        if (!course) {
            return next(new ErrorHandler_1.default("Course not found", 404));
        }
        if (!user) {
            return next(new ErrorHandler_1.default("User not found", 404));
        }
        const amount = Math.round(Number(course.price) * 100);
        if (amount <= 0) {
            return next(new ErrorHandler_1.default("This course does not require payment", 400));
        }
        const purchaseOrderId = `${course._id}-${user._id}-${Date.now()}`;
        const response = await axios_1.default.post(`${khaltiBaseUrl}/epayment/initiate/`, {
            return_url: process.env.KHALTI_RETURN_URL ||
                `${process.env.ORIGIN || "http://localhost:3000"}/payment/khalti`,
            website_url: process.env.KHALTI_WEBSITE_URL ||
                process.env.ORIGIN ||
                "http://localhost:3000",
            amount,
            purchase_order_id: purchaseOrderId,
            purchase_order_name: course.name,
            customer_info: {
                name: user.name,
                email: user.email,
                phone: "9800000001",
            },
            merchant_name: "LMS",
            merchant_extra: JSON.stringify({
                userId: user._id,
                courseId: course._id,
            }),
        }, {
            headers: getKhaltiAuthHeaders(),
        });
        res.status(201).json({
            success: true,
            ...response.data,
        });
    }
    catch (error) {
        return next(new ErrorHandler_1.default(error.message, 500));
    }
});
