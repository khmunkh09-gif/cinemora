import "dotenv/config";
import { createApp } from "./app.js";
import { connectToDatabase } from "./config/database.js";
import { getConfig } from "./config/env.js";
import mongoose from "mongoose";

let cachedApp = null;
let cachedServer = null;

async function initializeApp() {
  if (cachedApp) return cachedApp;

  const config = getConfig();
  await connectToDatabase(config.mongoUri);

  cachedApp = createApp({ allowedOrigins: config.allowedOrigins });

  // Local development server
  if (process.env.NODE_ENV !== "production" || process.env.VERCEL !== "1") {
    cachedServer = cachedApp.listen(config.port, () => {
      console.info(`CINEMORA API listening on port ${config.port}.`);
    });

    async function shutdown(signal) {
      console.info(`Received ${signal}; shutting down.`);
      if (cachedServer) {
        cachedServer.close(async (error) => {
          if (error) {
            console.error("Unable to close the HTTP server cleanly.", error);
            process.exitCode = 1;
          }
          await mongoose.disconnect();
        });
      }
    }

    process.on("SIGINT", () => void shutdown("SIGINT"));
    process.on("SIGTERM", () => void shutdown("SIGTERM"));
  }

  return cachedApp;
}

// Vercel serverless default export
export default async function handler(request, response) {
  const app = await initializeApp();
  return app(request, response);
}

// For local development
if (process.env.NODE_ENV !== "production" || process.env.VERCEL !== "1") {
  initializeApp();
}
