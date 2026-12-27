import { Router } from "express";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import {
  requireAuth,
  currentAccount,
  currentFilter,
  type AuthRequest,
} from "../middleware/auth";
import { User } from "../models/User";
import { Booking } from "../models/Booking";
import { HttpError, asyncHandler } from "../utils/http";
import {
  profile,
  validPassword,
  googleIdentity,
} from "../utils/identity";

const router = Router();
const revoke = {
  $inc: { sessionVersion: 1 },
};
const expired = () => new HttpError(401, "Session expired.");

async function verifyPassword(req: AuthRequest) {
  if (currentAccount(req).googleSub)
    throw new HttpError(403, "Manage credentials through Google.");
  const user = await User.findOne(currentFilter(req)).select("+passwordHash");
  if (
    typeof req.body.currentPassword !== "string" ||
    !user?.passwordHash ||
    !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))
  )
    throw new HttpError(403, "Incorrect password.");
}
function checkPassword(password: unknown): asserts password is string {
  if (!validPassword(password))
    throw new HttpError(
      400,
      "Password requires at least 8 characters and at most 72 bytes.",
    );
}

router.use(requireAuth);
router.get(
  "/me",
  asyncHandler(async (req, res) => {
    res.json({ user: profile(currentAccount(req)) });
  }),
);

router.patch(
  "/me",
  asyncHandler(async (req, res) => {
    const { name, avatarUrl } = req.body;
    const changes: { name?: string; avatarUrl?: string | null } = {};
    if (name !== undefined) {
      if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.trim().length > 80
      )
        throw new HttpError(400, "Invalid name.");
      changes.name = name.trim();
    }
    if (avatarUrl !== undefined) {
      if (avatarUrl !== null) {
        if (
          typeof avatarUrl !== "string" ||
          avatarUrl.length > 2048 ||
          !URL.canParse(avatarUrl)
        )
          throw new HttpError(400, "Invalid avatar.");
        const url = new URL(avatarUrl);
        if (url.protocol !== "https:" || url.username || url.password)
          throw new HttpError(400, "HTTPS image required.");
      }
      changes.avatarUrl = avatarUrl;
    }
    if (!Object.keys(changes).length)
      throw new HttpError(400, "Provide name or avatarUrl.");
    const user = await User.findOneAndUpdate(
      currentFilter(req),
      { $set: changes },
      { returnDocument: "after", runValidators: true },
    );
    if (!user) throw expired();
    res.json({ user: profile(user) });
  }),
);

router.post(
  "/change-password",
  asyncHandler(async (req, res) => {
    const { newPassword, currentPassword } = req.body;
    checkPassword(newPassword);
    await verifyPassword(req);
    if (currentPassword === newPassword)
      throw new HttpError(400, "Choose a different password.");
    const passwordHash = await bcrypt.hash(newPassword, 12);
    if (
      !(
        await User.updateOne(currentFilter(req), {
          ...revoke,
          $set: { passwordHash },
        })
      ).matchedCount
    )
      throw expired();
    res.sendStatus(204);
  }),
);

router.post(
  "/logout-all",
  asyncHandler(async (req, res) => {
    await User.updateOne(currentFilter(req), revoke);
    res.sendStatus(204);
  }),
);

router.delete(
  "/me",
  asyncHandler(async (req, res) => {
    const user = currentAccount(req);
    if (user.role === "admin")
      throw new HttpError(403, "Admin deletion disabled.");
    if (user.googleSub) {
      const identity = await googleIdentity(req.body.credential);
      if (
        identity.sub !== user.googleSub ||
        !identity.iat ||
        Date.now() / 1000 - identity.iat > 300
      )
        throw new HttpError(403, "Confirm with the same Google account.");
    } else await verifyPassword(req);
    await mongoose.connection.transaction(async (session) => {
      const deleted = await User.deleteOne(
        { ...currentFilter(req), role: { $ne: "admin" } },
        { session },
      );
      if (!deleted.deletedCount) throw expired();
      if (
        await Booking.exists({
          userId: user._id,
          startAt: { $gt: new Date(Date.now() - 3600000) },
        }).session(session)
      )
        throw new HttpError(
          409,
          "Upcoming or ongoing bookings prevent deletion.",
        );
    });
    res.sendStatus(204);
  }),
);
export default router;
