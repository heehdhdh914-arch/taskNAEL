import { Router } from "express";
import type { AuthRequest } from "../middleware/auth";
import { Booking } from "../models/Booking";
import { User } from "../models/User";
import { asyncHandler, HttpError, validDate } from "../utils/http";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req: AuthRequest, res) => {
    if (!(await User.exists({ _id: req.userId, role: "admin" })))
      throw new HttpError(403, "Admin access required.");

    const { date, page = "1", limit = "25" } = req.query;
    if (date !== undefined && !validDate(date))
      throw new HttpError(400, "Use YYYY-MM-DD for date.");
    if (
      typeof page !== "string" ||
      !/^[1-9]\d{0,5}$/.test(page) ||
      typeof limit !== "string" ||
      !/^([1-9]\d?|100)$/.test(limit)
    )
      throw new HttpError(400, "Invalid page or limit (1–100).");

    const filter = date ? { date } : {};
    const [total, rows] = await Promise.all([
      Booking.countDocuments(filter),
      Booking.find(filter)
        .sort(date ? { hour: 1 } : { startAt: -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit))
        .populate<{
          userId: { _id: unknown; name: string; email: string } | null;
        }>("userId", "name email")
        .lean(),
    ]);
    const bookings = rows.map(
      ({ _id, userId, date, hour, startAt, createdAt }) => ({
        id: _id,
        date,
        hour,
        startAt,
        createdAt,
        user: userId && {
          id: userId._id,
          name: userId.name,
          email: userId.email,
        },
      }),
    );
    res.json({
      timezone: "UTC",
      page: Number(page),
      limit: Number(limit),
      total,
      bookings,
    });
  }),
);

export default router;
