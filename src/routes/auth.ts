import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { env } from '../config/env';
import { asyncHandler, HttpError } from '../utils/http';

const router = Router();

router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password } = req.body as { name?: unknown; email?: unknown; password?: unknown };
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 ||
      typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new HttpError(400, 'Provide a name (2–80 characters), valid email, and password (8–128 characters).');
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail })) throw new HttpError(409, 'An account with this email already exists.');
  let user;
  try {
    user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash: await bcrypt.hash(password, 12) });
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) throw new HttpError(409, 'An account with this email already exists.');
    throw error;
  }
  return res.status(201).json({ id: user.id, name: user.name, email: user.email });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body as { email?: unknown; password?: unknown };
  if (typeof email !== 'string' || typeof password !== 'string') throw new HttpError(400, 'Email and password are required.');
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'Email or password is incorrect.');
  const token = jwt.sign({}, env.jwtSecret, { subject: user.id, expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
  return res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
}));

export default router;
