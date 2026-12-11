import type { CorsOptions } from "cors";
import { AppError } from "../errors/app.error.js";
import { env } from "./env.js";

export const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (origin && !env.frontendOrigins.has(origin)) {
      callback(new AppError(403, "This frontend origin is not allowed.", "origin_not_allowed"));
      return;
    }

    callback(null, true);
  },
  methods: ["GET", "POST", "PATCH", "DELETE"],
  allowedHeaders: ["Authorization", "Content-Type", "X-CiteDesk-Auth"],
  credentials: true,
};
