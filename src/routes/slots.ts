import { Router } from "express";
import { Booking } from "../models/Booking";
import { AuthRequest } from "../middleware/auth";
import { asyncHandler, HttpError, slotStart, validDate } from "../utils/http";

const router = Router();
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const date = req.query.date;
    if (!validDate(date))
      throw new HttpError(
        400,
        "date must be a valid calendar date in YYYY-MM-DD format.",
      );
    const bookings = await Booking.find({ date }).select("hour userId").lean();
    const byHour = new Map(bookings.map((b) => [b.hour, b]));
    const slots = Array.from({ length: 14 }, (_, i) => {
      const hour = i + 10;
      const booking = byHour.get(hour);
      const mine =
        booking && String(booking.userId) === (req as AuthRequest).userId;
      return {
        date,
        hour,
        startAt: slotStart(date, hour),
        status: mine ? "mine" : booking ? "booked" : "available",
        bookingId: mine ? booking._id : undefined,
      };
    });
    return res.json({ date, timezone: "UTC", slots });
  }),
);
export default router;
