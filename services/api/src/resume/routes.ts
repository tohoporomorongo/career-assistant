import { Router } from "express";

import { getResume } from "./repository.js";

export const resumeRoutes = Router();

resumeRoutes.get("/", async (_req, res) => {
  res.json(await getResume());
});
