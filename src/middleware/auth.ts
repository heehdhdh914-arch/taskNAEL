import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export interface AuthRequest extends Request {
  userId?: string;
}

export function requireAuth(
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
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      !/^[a-f0-9]{24}$/i.test(payload.sub)
    )
      throw new Error("Invalid token payload");
    req.userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ message: "Token is invalid or expired." });
  }
}
