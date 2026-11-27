import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import cardRoutes from "./modules/cards/card.routes.js";
import disbursementRoutes from "./modules/disbursements/disbursement.routes.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { connectDatabase } from "./config/database.js";

const app = express();
const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : false }));
app.use(express.json({ limit: "1mb" }));
app.use(async (_req, _res, next) => {
  try {
    await connectDatabase(process.env.MONGODB_URI);
    return next();
  } catch {
    return next({
      statusCode: 503,
      message:
        "قاعدة البيانات غير متاحة حالياً. تحقق من MONGODB_URI واتصال MongoDB.",
    });
  }
});

app.get("/api/health", (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  return res.status(connected ? 200 : 503).json({
    status: connected ? "ok" : "database_unavailable",
    database: connected ? "connected" : "disconnected",
  });
});

app.use("/api/cards", cardRoutes);
app.use("/api/disbursements", disbursementRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
