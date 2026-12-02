require("dotenv").config();
import mongoose, { Document, Model, Schema } from "mongoose";
import bcrypt from "bcryptjs";
import { signAccessToken, signRefreshToken } from "../utils/token";

const emailRegexPattern: RegExp = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const PLAYBACK_QUALITIES = [
  "auto",
  "144p",
  "240p",
  "360p",
  "480p",
  "720p",
  "1080p",
] as const;

export interface PlaybackPreferences {
  playbackRate: (typeof PLAYBACK_RATES)[number];
  preferredQuality: (typeof PLAYBACK_QUALITIES)[number];
  syncAcrossDevices: boolean;
}

export const DEFAULT_PLAYBACK_PREFERENCES: PlaybackPreferences = {
  playbackRate: 1,
  preferredQuality: "auto",
  syncAcrossDevices: true,
};

const playbackPreferencesSchema = new Schema<PlaybackPreferences>(
  {
    playbackRate: { type: Number, enum: PLAYBACK_RATES, required: true },
    preferredQuality: {
      type: String,
      enum: PLAYBACK_QUALITIES,
      required: true,
    },
    syncAcrossDevices: { type: Boolean, required: true },
  },
  { _id: false }
);

export interface IUser extends Document {
  name: string;
  email: string;
  phone?: string;
  password: string;
  avatar: {
    public_id: string;
    url: string;
  };
  // "admin" = SUPER_ADMIN, "subject_admin" = teacher limited to the subjects
  // in AdminSubject, "user" = STUDENT
  role: string;
  isVerified: boolean;
  // batch access. expiresAt missing/null = lifetime (all pre-existing rows)
  courses: Array<{
    courseId: string;
    grantedAt?: Date;
    expiresAt?: Date | null;
    entitlementSource?: "payment" | "subject_bundle" | "other";
    coursePaymentIntentIds?: string[];
    unattributedSource?: boolean;
  }>;
  // individually purchased subjects of a course (full-course owners are in `courses`)
  subjects: Array<{
    courseId: string;
    subject: string;
    entitlementSource?: "payment" | "other";
    paymentIntentIds?: string[];
    unattributedSource?: boolean;
  }>;
  examType?: string;
  targetYear?: string;
  playbackPreferences?: PlaybackPreferences;
  pushTokens?: string[];
  comparePassword: (password: string) => Promise<boolean>;
  SignAccessToken: (sessionId: string, familyId?: string) => string;
  SignRefreshToken: (sessionId: string, familyId?: string, jti?: string) => string;
}

const userSchema: Schema<IUser> = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Please enter your name"],
    },
    email: {
      type: String,
      required: [true, "Please enter your email"],
      validate: {
        validator: function (value: string) {
          return emailRegexPattern.test(value);
        },
        message: "please enter a valid email",
      },
      unique: true,
    },
    // required at registration (see normalizePhone); optional in the schema
    // so accounts created before it was collected still load and save
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    password: {
      type: String,
      minlength: [6, "Password must be at least 6 characters"],
      select: false,
    },
    avatar: {
      public_id: String,
      url: String,
    },
    role: {
      type: String,
      default: "user",
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    courses: [
      {
        courseId: String,
        grantedAt: { type: Date },
        expiresAt: { type: Date, default: null },
        entitlementSource: {
          type: String,
          enum: ["payment", "subject_bundle", "other"],
        },
        coursePaymentIntentIds: { type: [String], default: undefined },
        unattributedSource: { type: Boolean, default: false },
      },
    ],
    subjects: [
      {
        _id: false,
        courseId: String,
        subject: String,
        entitlementSource: { type: String, enum: ["payment", "other"] },
        paymentIntentIds: { type: [String], default: undefined },
        unattributedSource: { type: Boolean, default: false },
      },
    ],
    examType: {
      type: String,
      default: "",
    },
    targetYear: {
      type: String,
      default: "",
    },
    playbackPreferences: { type: playbackPreferencesSchema, default: undefined },
    // Expo push tokens of the devices this user is signed in on
    pushTokens: {
      type: [String],
      default: [],
      select: false,
    },
  },
  { timestamps: true }
);

// Hash Password before saving
userSchema.pre<IUser>("save", async function (next) {
  if (!this.isModified("password")) {
    return next();
  }
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// sign access token
userSchema.methods.SignAccessToken = function (sessionId: string, familyId?: string) {
  return signAccessToken(String(this._id), sessionId, familyId);
};

// sign refresh token
userSchema.methods.SignRefreshToken = function (
  sessionId: string,
  familyId?: string,
  jti?: string
) {
  return signRefreshToken(String(this._id), sessionId, familyId, jti);
};

// compare password
userSchema.methods.comparePassword = async function (
  enteredPassword: string
): Promise<boolean> {
  return await bcrypt.compare(enteredPassword, this.password);
};

const userModel: Model<IUser> = mongoose.model("User", userSchema);

export default userModel;
