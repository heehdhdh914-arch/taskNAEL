import { Router } from 'express';
import { Booking } from '../models/Booking';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, HttpError, validDate } from '../utils/http';

const router = Router();
router.get('/', asyncHandler(async (req, res) => {
  const date = req.query.date;
  if (!validDate(date)) throw new HttpError(400, 'date must be a valid calendar date in YYYY-MM-DD format.');
  const bookings = await Booking.find({ date }).select('hour userId').lean();
  const byHour = new Map(bookings.map(b => [b.hour, String(b.userId)]));
  const slots = Array.from({ length: 14 }, (_, i) => {
    const hour = i + 10;
    const ownerId = byHour.get(hour);
    return { date, hour, startAt: `${date}T${String(hour).padStart(2, '0')}:00:00.000Z`, status: ownerId ? (ownerId === (req as AuthRequest).userId ? 'mine' : 'booked') : 'available' };
  });
  return res.json({ date, timezone: 'UTC', slots });
}));
export default router;
