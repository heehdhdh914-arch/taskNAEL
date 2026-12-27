import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { HttpError } from "./http";

export function validPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 8 &&
    Buffer.byteLength(value) <= 72
  );
}

export function validEmail(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)
  );
}

type Account = {
  id: string;
  name: string;
  email: string;
  role: string;
  sessionVersion: number;
  googleSub?: string | null;
  avatarUrl?: string | null;
};

export function profile({
  id,
  name,
  email,
  role,
  googleSub,
  avatarUrl,
}: Account) {
  return {
    id,
    name,
    email,
    role,
    provider: googleSub ? "google" : "password",
    avatarUrl: avatarUrl ?? null,
  };
}

export function session(user: Account) {
  const token = jwt.sign({ version: user.sessionVersion }, env.jwtSecret, {
    subject: user.id,
    expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });
  return { token, user: profile(user) };
}

const google = new OAuth2Client();
export async function googleIdentity(credential: unknown) {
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

  return { ...payload, email: payload.email };
}
