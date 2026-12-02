import cron from "node-cron";
import ConnectionRequest from "../models/connectionRequest.js";
import { startOfDay, subDays } from "date-fns";
import { sendEmail } from "./sendEmail.js";

// Run once a day at 08:00 in the server's timezone.
cron.schedule("0 8 * * *", async () => {
  try {
    const today = startOfDay(new Date());
    const requests = await ConnectionRequest.find({
      status: "interested",
      createdAt: { $gte: subDays(today, 1), $lt: today },
    }).populate("toUserId", "email");

    const counts = new Map();
    for (const request of requests) {
      const email = request.toUserId?.email;
      if (email) counts.set(email, (counts.get(email) || 0) + 1);
    }
    for (const [email, count] of counts) {
      try {
        await sendEmail(email, "New Connection Requests", `You got ${count} new connection requests`);
      } catch (error) {
        console.error("Reminder email failed:", error.message);
      }
    }
  } catch (error) {
    console.error("Connection reminders failed:", error);
  }
});
