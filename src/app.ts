import express, { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env";
import authRoutes from "./routes/auth";
import slotRoutes from "./routes/slots";
import bookingRoutes from "./routes/bookings";
import statsRoutes from "./routes/stats";
import adminRoutes from "./routes/admin";
import { requireAuth } from "./middleware/auth";
import { HttpError } from "./utils/http";

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(
    cors({
      origin:
        env.clientOrigin === "*"
          ? true
          : env.clientOrigin
              .split(",")
              .map((origin) => origin.trim().replace(/\/$/, "")),
    }),
  );
  app.use(express.json({ limit: "16kb" }));
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use(["/admin", "/auth", "/bookings", "/slots"], (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use("/admin", requireAuth, adminRoutes);
  app.use("/auth", authRoutes);
  app.use("/slots", requireAuth, slotRoutes);
  app.use("/bookings", requireAuth, bookingRoutes);
  app.use("/stats", requireAuth, statsRoutes);
  app.use((_req, res) =>
    res.status(404).json({ message: "Route was not found." }),
  );
  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (
      error.type === "entity.parse.failed" ||
      error.type === "entity.too.large"
    )
      return void res
        .status(error.status)
        .json({ message: "Invalid or oversized JSON body." });
    if (error instanceof HttpError)
      return void res.status(error.status).json({ message: error.message });
    if (error instanceof mongoose.Error.ValidationError)
      return void res.status(400).json({ message: error.message });
    if (error instanceof mongoose.Error.CastError)
      return void res.status(400).json({ message: "Invalid request value." });
    console.error(error);
    return void res
      .status(500)
      .json({ message: "An unexpected server error occurred." });
  };
  app.use(errors);
  return app;
}
