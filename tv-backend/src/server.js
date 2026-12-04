import "dotenv/config";
import { createApp } from "./app.js";
import { connectToDatabase } from "./config/database.js";
import { getConfig } from "./config/env.js";
import mongoose from "mongoose";

const config = getConfig();
await connectToDatabase(config.mongoUri);

const app = createApp({ allowedOrigins: config.allowedOrigins });
const server = app.listen(config.port, () => {
  console.info(`CINEMORA API listening on port ${config.port}.`);
});

async function shutdown(signal) {
  console.info(`Received ${signal}; shutting down.`);
  server.close(async (error) => {
    if (error) {
      console.error("Unable to close the HTTP server cleanly.", error);
      process.exitCode = 1;
    }
    await mongoose.disconnect();
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
