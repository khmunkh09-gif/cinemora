export function getConfig() {
  const required = ["MONGODB_URI", "CLERK_SECRET_KEY"];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  const port = Number(process.env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  const allowedOrigins = (process.env.API_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return {
    allowedOrigins,
    clerkSecretKey: process.env.CLERK_SECRET_KEY,
    mongoUri: process.env.MONGODB_URI,
    port,
  };
}
