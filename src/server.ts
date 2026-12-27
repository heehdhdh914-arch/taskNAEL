import mongoose from "mongoose";
import { createApp } from "./app";
import { env } from "./config/env";
import { User } from "./models/User";
import { Booking } from "./models/Booking";

async function main() {
  await mongoose.connect(env.mongoUri);
  await Promise.all([User.init(), Booking.init()]);
  createApp().listen(env.port, () => console.log(`API listening on port ${env.port}`));
}

main().catch((error) => {
  console.error("Failed to start API:", error);
  process.exit(1);
});
