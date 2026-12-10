import express from "express";
import apiRoutes from "./api.routes.js";

const app = express();
app.disable("x-powered-by");

app.get("/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "citedesk-backend",
  });
});

app.use("/api/v1", apiRoutes);

export default app;
