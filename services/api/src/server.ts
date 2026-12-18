import { createServer } from "node:http";
import express from "express";

import { WEB_DIR, type ServerOptions } from "./config.js";
import { forwardToAI } from "./http/ai-proxy.js";
import { handleError, notFound } from "./http/errors.js";
import { resumeRoutes } from "./resume/routes.js";
import { listVacancies } from "./vacancies/repository.js";
import { vacancyRoutes } from "./vacancies/routes.js";

export function createApp({ aiPort = 8000 }: Partial<ServerOptions> = {}) {
  const app = express();
  app.disable("x-powered-by");

  // Forward the original request stream before any JSON parsing.
  app.post("/api/chat", forwardToAI("/api/chat", aiPort));
  app.post(
    "/api/vacancies/analyze",
    forwardToAI("/api/vacancies/analyze", aiPort),
  );
  app.get("/internal/vacancies", async (_req, res) => {
    res.json(await listVacancies());
  });

  app.use("/api/vacancies", vacancyRoutes);
  app.use("/api/resume", resumeRoutes);

  app.use(express.static(WEB_DIR));
  app.use(notFound);
  app.use(handleError);
  return createServer(app);
}
