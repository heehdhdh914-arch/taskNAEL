import { Router } from "express";
import { Booking } from "../models/Booking";
import { asyncHandler } from "../utils/http";

const router = Router();
router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const result = await Booking.aggregate<{ hour: number; bookings: number }>([
      { $match: { startAt: { $gte: since, $lt: new Date() } } },
      { $group: { _id: "$hour", bookings: { $sum: 1 } } },
      { $sort: { bookings: -1, _id: 1 } },
      { $limit: 1 },
      { $project: { _id: 0, hour: "$_id", bookings: 1 } },
    ]);
    return res.json({
      periodStart: since.toISOString(),
      periodEnd: new Date().toISOString(),
      busiestHour: result[0] ?? null,
    });
  }),
);
export default router;
