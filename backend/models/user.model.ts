require("dotenv").config();
import mongoose, { Document, Model, Schema } from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const emailRegexPattern: RegExp = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  courses: Array<{ courseId: string; grantedAt?: Date; expiresAt?: Date | null }>;
  // individually purchased subjects of a course (full-course owners are in `courses`)
  subjects: Array<{ courseId: string; subject: string }>;
  examType?: string;
  targetYear?: string;
  pushTokens?: string[];
  comparePassword: (password: string) => Promise<boolean>;
  SignAccessToken: (sessionId: string) => string;
  SignRefreshToken: (sessionId: string) => string;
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
      },
    ],
    subjects: [
      {
        _id: false,
        courseId: String,
        subject: String,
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
userSchema.methods.SignAccessToken = function (sessionId: string) {
  return jwt.sign({ id: this._id, sessionId }, process.env.ACCESS_TOKEN || "", {
    expiresIn: "5m",
  });
};

// sign refresh token
userSchema.methods.SignRefreshToken = function (sessionId: string) {
  return jwt.sign({ id: this._id, sessionId }, process.env.REFRESH_TOKEN || "", {
    expiresIn: "3d",
  });
};

// compare password
userSchema.methods.comparePassword = async function (
  enteredPassword: string
): Promise<boolean> {
  return await bcrypt.compare(enteredPassword, this.password);
};

const userModel: Model<IUser> = mongoose.model("User", userSchema);

export default userModel;
