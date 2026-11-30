import { Request } from "express";
import { IUser } from "../models/user.model";

declare global {
    namespace Express{
        interface Request{
            user?: IUser
            // current request's session id, populated by authenticated/optionalAuth middleware
            sessionId?: string
            verifiedClientIp?: string
        }
    }
}