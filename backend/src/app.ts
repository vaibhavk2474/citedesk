import cors from "cors";
import express from "express";
import apiRoutes from "./api.routes.js";
import { corsOptions } from "./config/cors.config.js";
import { handleError, notFound } from "./middleware/error.middleware.js";

const app = express();
app.disable("x-powered-by");
app.use(cors(corsOptions));

app.get("/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "citedesk-backend",
  });
});

app.use("/api/v1", apiRoutes);
app.use(notFound);
app.use(handleError);

export default app;
