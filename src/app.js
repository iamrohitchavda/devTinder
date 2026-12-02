import "./config/env.js";
import { allowedOrigins } from "./config/cors.js";
import express from "express";
import connectDB from "./config/db.js";
import cookieParser from "cookie-parser";
import setupAPI from "./routes/index.js";
import cors from "cors";
import http from "http";
import { initalizeSocket } from "./utils/socket.js";
import errorHandler from "./middlewares/errorHandler.js";
import { AppError } from "./utils/appError.js";

import "./utils/cronJob.js";

const app = express();

console.log(`starting in ${process.env.NODE_ENV} mode`);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

setupAPI(app);

app.use((req, res, next) => next(new AppError("Route not found", 404)));

app.use(errorHandler);

// Express and Socket.IO share one HTTP server.
const server = http.createServer(app);
initalizeSocket(server);

// Start accepting connections only after MongoDB is ready.

connectDB()
  .then(() => {
    console.log("Database connected successfully");
    server.listen(process.env.PORT, () => {
      console.log(`Server is running on port ${process.env.PORT}`);
    });
  })
  .catch((err) => {
    console.error("Database connection error:", err);
  });
