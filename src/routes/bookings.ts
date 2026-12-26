import { Router } from 'express';
import mongoose from 'mongoose';
import { Booking } from '../models/Booking';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, HttpError, slotStart, validDate } from '../utils/http';

const router = Router();
router.post('/', asyncHandler(async (req: AuthRequest, res) => {
  const { date, hour } = req.body as { date?: unknown; hour?: unknown };
  if (!validDate(date) || !Number.isInteger(hour) || (hour as number) < 10 || (hour as number) > 23) {
    throw new HttpError(400, 'Provide a valid date and an integer hour from 10 through 23.');
  }
  const startAt = slotStart(date, hour as number);
  if (startAt <= new Date()) throw new HttpError(400, 'A past or already started slot cannot be booked.');
  const upcomingCount = await Booking.countDocuments({ userId: req.userId, startAt: { $gt: new Date() } });
  if (upcomingCount >= 2) throw new HttpError(409, 'You already have two upcoming bookings.');
  try {
    const booking = await Booking.create({ userId: req.userId, date, hour, startAt });
    return res.status(201).json({ booking: { id: booking.id, date, hour, startAt } });
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) throw new HttpError(409, 'This slot has already been booked.');
    throw error;
  }
}));

router.delete('/:id', asyncHandler(async (req: AuthRequest, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Booking id is invalid.');
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new HttpError(404, 'Booking was not found.');
  if (booking.userId.toString() !== req.userId) throw new HttpError(403, 'You cannot cancel another user’s booking.');
  if (booking.startAt.getTime() - Date.now() < 2 * 60 * 60 * 1000) throw new HttpError(400, 'Cancellation is allowed until two hours before the slot starts.');
  await booking.deleteOne();
  return res.json({ message: 'Booking cancelled.' });
}));
export default router;
