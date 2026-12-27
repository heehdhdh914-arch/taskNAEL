import { Router } from "express";
import mongoose from "mongoose";
import { Booking } from "../models/Booking";
import { User } from "../models/User";
import { currentFilter, AuthRequest } from "../middleware/auth";
import { asyncHandler, HttpError, slotStart, validDate } from "../utils/http";

const router = Router();
router.get(
  "/me",
  asyncHandler(async (req: AuthRequest, res) => {
    const { page = "1", limit = "20", status = "all" } = req.query;
    if (
      typeof page !== "string" ||
      !/^[1-9]\d{0,5}$/.test(page) ||
      typeof limit !== "string" ||
      !/^([1-9]\d?|100)$/.test(limit) ||
      !["all", "upcoming", "past"].some((value) => value === status)
    )
      throw new HttpError(400, "Invalid pagination or status.");
    const now = new Date();
    const filter = {
      userId: req.userId,
      ...(status === "all"
        ? {}
        : { startAt: status === "past" ? { $lte: now } : { $gt: now } }),
    };
    const [total, rows] = await Promise.all([
      Booking.countDocuments(filter),
      Booking.find(filter)
        .sort({ startAt: status === "upcoming" ? 1 : -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit))
        .lean(),
    ]);
    res.json({
      page: Number(page),
      limit: Number(limit),
      total,
      timezone: "UTC",
      bookings: rows.map(({ _id, date, hour, startAt, createdAt }) => ({
        id: _id,
        date,
        hour,
        startAt,
        createdAt,
      })),
    });
  }),
);
router.post(
  "/",
  asyncHandler(async (req: AuthRequest, res) => {
    const { date, hour } = req.body as { date?: unknown; hour?: unknown };
    if (
      !validDate(date) ||
      typeof hour !== "number" ||
      !Number.isInteger(hour) ||
      hour < 10 ||
      hour > 23
    ) {
      throw new HttpError(
        400,
        "Provide a valid date and an integer hour from 10 through 23.",
      );
    }
    const startAt = slotStart(date, hour);
    if (startAt <= new Date())
      throw new HttpError(
        400,
        "A past or already started slot cannot be booked.",
      );
    try {
      const booking = await mongoose.connection.transaction(async (session) => {
        // Serialize booking creation and account deletion on the same user document.
        if (
          !(
            await User.updateOne(
              currentFilter(req),
              { $inc: { bookingRevision: 1 } },
              { session },
            )
          ).matchedCount
        )
          throw new HttpError(401, "Session expired.");
        const upcomingCount = await Booking.countDocuments({
          userId: req.userId,
          startAt: { $gt: new Date() },
        }).session(session);
        if (upcomingCount >= 2)
          throw new HttpError(409, "You already have two upcoming bookings.");
        return new Booking({ userId: req.userId, date, hour, startAt }).save({
          session,
        });
      });
      return res
        .status(201)
        .json({ booking: { id: booking.id, date, hour, startAt } });
    } catch (error) {
      if (
        error instanceof mongoose.mongo.MongoServerError &&
        error.code === 11000
      )
        throw new HttpError(409, "This slot has already been booked.");
      throw error;
    }
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req: AuthRequest, res) => {
    if (!mongoose.isValidObjectId(req.params.id))
      throw new HttpError(400, "Booking id is invalid.");
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new HttpError(404, "Booking was not found.");
    if (booking.userId.toString() !== req.userId)
      throw new HttpError(403, "You cannot cancel another user’s booking.");
    if (booking.startAt.getTime() - Date.now() < 2 * 60 * 60 * 1000)
      throw new HttpError(
        400,
        "Cancellation is allowed until two hours before the slot starts.",
      );
    await booking.deleteOne();
    return res.json({ message: "Booking cancelled." });
  }),
);
export default router;
