import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "./config/env";
import { User } from "./models/User";

const path = ".admin-credentials";
const email = "admin@tasknael.local";
try {
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
  await User.init();
  if (await User.exists({ email }))
    throw new Error("Email already in use. No changes made.");
  const password = randomBytes(24).toString("base64url");
  writeFileSync(path, JSON.stringify({ email, password }) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  await User.create({
    name: "Saha Yöneticisi",
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: "admin",
  });
  console.log("Created admin. Credentials saved to", path);
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Admin creation failed",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
