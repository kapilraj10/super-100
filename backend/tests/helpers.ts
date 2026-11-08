import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

// --- in-memory redis -------------------------------------------------------
export const redisStore = new Map<string, string>();
export const fakeRedis = {
  get: async (k: string) => redisStore.get(k) ?? null,
  set: async (k: string, v: string) => {
    redisStore.set(k, v);
    return "OK";
  },
  del: async (...keys: string[]) => {
    keys.forEach((k) => redisStore.delete(k));
    return keys.length;
  },
  getdel: async (k: string) => {
    const v = redisStore.get(k) ?? null;
    redisStore.delete(k);
    return v;
  },
  expire: async () => 1,
  // sets are stored JSON-encoded in the same map
  sadd: async (k: string, ...members: string[]) => {
    const set = new Set<string>(JSON.parse(redisStore.get(k) ?? "[]"));
    members.forEach((m) => set.add(m));
    redisStore.set(k, JSON.stringify([...set]));
    return members.length;
  },
  srem: async (k: string, ...members: string[]) => {
    const set = new Set<string>(JSON.parse(redisStore.get(k) ?? "[]"));
    members.forEach((m) => set.delete(m));
    redisStore.set(k, JSON.stringify([...set]));
    return members.length;
  },
  smembers: async (k: string) => JSON.parse(redisStore.get(k) ?? "[]") as string[],
  on: () => undefined,
};

let mongo: MongoMemoryServer;
export const startDb = async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
};
export const stopDb = async () => {
  await mongoose.disconnect();
  await mongo?.stop();
};

// log a user in exactly the way isAutheticated expects (JWT + redis session + cached user)
export const tokenFor = async (user: any) => {
  const { userSessionKey } = await import("../utils/session");
  const sessionId = `s-${String(user._id)}`;
  redisStore.set(userSessionKey(String(user._id), sessionId), JSON.stringify({ sessionId }));
  redisStore.set(String(user._id), JSON.stringify(user));
  return jwt.sign({ id: String(user._id), sessionId }, process.env.ACCESS_TOKEN as string, {
    expiresIn: "5m",
  });
};
