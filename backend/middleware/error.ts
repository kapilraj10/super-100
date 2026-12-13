import { NextFunction, Request, Response } from "express";
import ErrorHandler from "../utils/ErrorHandler";

export const ErrorMiddleware = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (res.headersSent) return next(err);
  err.statusCode = err.statusCode || 500;
  err.message = err.message || "Internal server error";

  // express.json() body issues — keep them as 4xx, not 500
  if (err.type === "entity.too.large") {
    err = new ErrorHandler("Request body is too large", 413);
  }

  if (err.type === "entity.parse.failed") {
    err = new ErrorHandler("Invalid JSON body", 400);
  }

  // wrong mongodb id error
  if (err.name === "CastError") {
    const message = `Resource not found. Invalid: ${err.path}`;
    err = new ErrorHandler(message, 404);
  }

  // Duplicate key error
  if (err.code === 11000) {
    const message = `Duplicate ${Object.keys(err.keyValue)} entered`;
    err = new ErrorHandler(message, 400);
  }

  // wrong jwt error — an invalid token means unauthenticated, not a bad request
  if (err.name === "JsonWebTokenError") {
    const message = `Json web token is invalid, try again`;
    err = new ErrorHandler(message, 401);
  }

  // JWT expired error — unauthenticated until refreshed
  if (err.name === "TokenExpiredError") {
    const message = `Json web token is expired, try again`;
    err = new ErrorHandler(message, 401);
  }

  // multer upload errors (e.g. video file over the size limit)
  if (err.name === "MulterError") {
    const message =
      err.code === "LIMIT_FILE_SIZE" ? "File is too large" : err.message;
    err = new ErrorHandler(message, err.code === "LIMIT_FILE_SIZE" ? 413 : 400);
  }

  // Mongoose validation error
  if (err.name === "ValidationError") {
    const message = Object.values(err.errors).map((value: any) => value.message).join(', ');
    err = new ErrorHandler(message, 400);
  }

  if (err.statusCode >= 500) {
    console.error("Backend request failed", { method: req.method, statusCode: err.statusCode });
  }
  res.status(err.statusCode).json({
    success: false,
    message: err.message,
  });
};

