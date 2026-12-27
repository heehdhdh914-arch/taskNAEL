import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

import { User } from "../models/User";
import type { HydratedDocument } from "mongoose";
import type { UserDocument } from "../models/User";

export interface AuthRequest extends Request {
  userId?: string;
  account?: HydratedDocument<UserDocument>;
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token)
    return res
      .status(401)
      .json({ message: "Authentication token is required." });
  let version: number;
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      !/^[a-f0-9]{24}$/i.test(payload.sub)
    )
      throw new Error("Invalid token payload");
    req.userId = payload.sub;
    version = payload.version ?? 0;
  } catch {
    return res.status(401).json({ message: "Token is invalid or expired." });
  }

  try {
    const account = await User.findById(req.userId);
    if (!account || account.sessionVersion !== version)
      return res.status(401).json({ message: "Session expired." });
    req.account = account;
    next();
  } catch (error) {
    next(error);
  }
}

export function currentAccount(req: AuthRequest) {
  if (!req.account) throw new Error("Authentication middleware missing");
  return req.account;
}

export function currentFilter(req: AuthRequest) {
  const account = currentAccount(req);
  return {
    _id: account._id,
    sessionVersion: account.sessionVersion || { $in: [0, null] },
  };
}
