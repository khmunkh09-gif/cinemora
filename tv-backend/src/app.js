import { clerkMiddleware, requireAuth } from "@clerk/express";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import libraryRoutes from "./routes/libraryRoutes.js";
import customMediaRoutes from "./routes/customMediaRoutes.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

export function createApp({ allowedOrigins }) {
  const app = express();
  const corsOptions = {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const error = new Error("Origin is not allowed by CORS.");
      error.status = 403;
      return callback(error);
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
    credentials: true,
  };

  app.disable("x-powered-by");
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );
  app.use(cors(corsOptions));
  app.options("/{*splat}", cors(corsOptions));
  app.use(express.json({ limit: "32kb" }));

  app.get("/health", (_request, response) => {
    const connected = mongoose.connection.readyState === 1;
    response.status(connected ? 200 : 503).json({
      status: connected ? "ok" : "unavailable",
      database: connected ? "connected" : "disconnected",
    });
  });

  app.use(clerkMiddleware());
  app.use("/api/v1/library", requireAuth(), libraryRoutes);
  app.use("/api/v1/custom-media", requireAuth(), customMediaRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
