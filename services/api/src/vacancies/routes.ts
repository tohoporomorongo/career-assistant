import { json, Router, type Request, type Response } from "express";

import { toCard } from "./catalog.js";
import * as jobs from "./repository.js";
import { vacancyInput, type VacancyInput } from "./types.js";

function missing(res: Response) {
  res.status(404).json({ detail: "Vacancy not found" });
}

function readVacancy(req: Request, res: Response): VacancyInput | undefined {
  if (!req.is("application/json")) {
    res.status(415).json({ detail: "Expected application/json" });
    return;
  }

  const input = vacancyInput.safeParse(req.body);
  if (!input.success) {
    res.status(400).json({ detail: "Invalid vacancy data" });
    return;
  }
  return input.data;
}

export const vacancyRoutes = Router();

vacancyRoutes.param("id", (_req, res, next, value: string) => {
  const id = Number(value);
  if (!/^\d+$/.test(value) || id < 1 || id > 2147483647) return missing(res);
  next();
});

vacancyRoutes.get("/", async (_req, res) => {
  const list = await jobs.listVacancies();
  res.json(list.map(toCard));
});

vacancyRoutes.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const job = await jobs.findVacancy(id);
  if (!job) return missing(res);
  res.json(job);
});

const parseJson = json({ limit: "64kb" });

vacancyRoutes.post("/", parseJson, async (req, res) => {
  const job = readVacancy(req, res);
  if (!job) return;
  res.status(201).json(await jobs.createVacancy(job));
});

vacancyRoutes.put("/:id", parseJson, async (req, res) => {
  const job = readVacancy(req, res);
  if (!job) return;
  const updated = await jobs.replaceVacancy(Number(req.params.id), job);
  if (!updated) return missing(res);
  res.json(updated);
});

vacancyRoutes.delete("/:id", async (req, res) => {
  if (!(await jobs.deleteVacancy(Number(req.params.id)))) return missing(res);
  res.status(204).end();
});
