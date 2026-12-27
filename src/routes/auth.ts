import {
  googleIdentity,
  session,
  validPassword,
  validEmail,
} from "../utils/identity";
import settings from "./settings";
import { Router } from "express";
import bcrypt from "bcryptjs";

import mongoose from "mongoose";
import { User } from "../models/User";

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
      !validEmail(email) ||
      !validPassword(password)
    ) {
      throw new HttpError(
        400,
        "Provide a name (2–80 characters), valid email, and password (minimum 8 characters, maximum 72 bytes).",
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

router.post(
  "/google",
  asyncHandler(async (req, res) => {
    const payload = await googleIdentity(req.body.credential);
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

router.use(settings);
export default router;
