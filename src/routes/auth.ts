import { OAuth2Client } from "google-auth-library";
import { requireAuth, type AuthRequest } from "../middleware/auth";
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { User } from "../models/User";
import { env } from "../config/env";
import { asyncHandler, HttpError } from "../utils/http";

const router = Router();

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body as {
      name?: unknown;
      email?: unknown;
      password?: unknown;
    };
    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 80 ||
      typeof email !== "string" ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < 8 ||
      password.length > 128
    ) {
      throw new HttpError(
        400,
        "Provide a name (2–80 characters), valid email, and password (8–128 characters).",
      );
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.exists({ email: normalizedEmail }))
      throw new HttpError(409, "An account with this email already exists.");
    let user;
    try {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: await bcrypt.hash(password, 12),
      });
    } catch (error) {
      if (
        error instanceof mongoose.mongo.MongoServerError &&
        error.code === 11000
      )
        throw new HttpError(409, "An account with this email already exists.");
      throw error;
    }
    return res
      .status(201)
      .json({ id: user.id, name: user.name, email: user.email });
  }),
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as {
      email?: unknown;
      password?: unknown;
    };
    if (typeof email !== "string" || typeof password !== "string")
      throw new HttpError(400, "Email and password are required.");
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+passwordHash");
    if (
      !user?.passwordHash ||
      !(await bcrypt.compare(password, user.passwordHash))
    )
      throw new HttpError(401, "Email or password is incorrect.");
    return res.json(session(user));
  }),
);

type Account = { id: string; name: string; email: string; role: string };

function profile({ id, name, email, role }: Account) {
  return { id, name, email, role };
}

function session(user: Account) {
  const token = jwt.sign({}, env.jwtSecret, {
    subject: user.id,
    expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });
  return { token, user: profile(user) };
}

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await User.findById(req.userId);
    if (!user) throw new HttpError(401, "Account unavailable.");
    res.json({ user: profile(user) });
  }),
);

const google = new OAuth2Client();

router.post(
  "/google",
  asyncHandler(async (req, res) => {
    const { credential } = req.body;
    if (!env.googleClientId)
      throw new HttpError(503, "Google login is not configured.");
    if (typeof credential !== "string" || !credential.trim())
      throw new HttpError(400, "Google credential required.");
    const ticket = await google
      .verifyIdToken({ idToken: credential, audience: env.googleClientId })
      .catch(() => {
        throw new HttpError(401, "Invalid Google credential.");
      });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || payload.email_verified !== true)
      throw new HttpError(401, "Verified Google email required.");

    const googleSub = payload.sub;
    let user = await User.findOne({ googleSub });
    if (!user) {
      // Never attach a Google identity to an existing account by email alone.
      const email = payload.email.trim().toLowerCase();
      const name = payload.name?.trim().slice(0, 80);
      try {
        user = await User.create({
          googleSub,
          email,
          name: name && name.length >= 2 ? name : "Google User",
        });
      } catch (error) {
        if (!(
          error instanceof mongoose.mongo.MongoServerError &&
          error.code === 11000
        ))
          throw error;
        user = await User.findOne({ googleSub });
        if (!user)
          throw new HttpError(
            409,
            "Email already registered. Use your original login method.",
          );
      }
    }
    res.json(session(user));
  }),
);

export default router;
