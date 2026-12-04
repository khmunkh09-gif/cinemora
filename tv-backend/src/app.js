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
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
  };

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors(corsOptions));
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

// Vercel serverless default export - lazy initialization
let vercelApp: ReturnType<typeof createApp> | null = null;

export default async function handler(request, response) {
  if (!vercelApp) {
    const { getConfig } = await import("./config/env.js");
    const config = getConfig();
    vercelApp = createApp({ allowedOrigins: config.allowedOrigins });
  }
  return vercelApp(request, response);
}
