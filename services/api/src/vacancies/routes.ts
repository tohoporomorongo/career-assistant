import { json, Router, type Request, type Response } from "express";
import type { ZodType } from "zod";

import { toCard } from "./catalog.js";
import * as jobs from "./repository.js";
import { searchFilters } from "./search.js";
import { vacancyInput, vacancyUpdate } from "./types.js";

function missing(res: Response) {
  res.status(404).json({ detail: "Vacancy not found" });
}

function readVacancy<T>(
  req: Request,
  res: Response,
  schema: ZodType<T>,
): T | undefined {
  if (!req.is("application/json")) {
    res.status(415).json({ detail: "Expected application/json" });
    return;
  }

  const input = schema.safeParse(req.body);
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

export function listHandler(view: "full" | "cards") {
  return async (req: Request, res: Response) => {
    const filters = searchFilters.safeParse(req.query);
    if (!filters.success) {
      res.status(400).json({ detail: filters.error.issues[0]?.message });
      return;
    }
    const list = await jobs.listVacancies(filters.data);
    res.json(view === "full" ? list : list.map(toCard));
  };
}

vacancyRoutes.get("/", listHandler("cards"));

vacancyRoutes.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const job = await jobs.findVacancy(id);
  if (!job) return missing(res);
  res.json(job);
});

const parseJson = json({ limit: "64kb" });

vacancyRoutes.post("/", parseJson, async (req, res) => {
  const job = readVacancy(req, res, vacancyInput);
  if (!job) return;
  res.status(201).json(await jobs.createVacancy(job));
});

vacancyRoutes.put("/:id", parseJson, async (req, res) => {
  const job = readVacancy(req, res, vacancyUpdate);
  if (!job) return;
  const id = Number(req.params.id);
  const updated = await jobs.replaceVacancy(id, job);
  if (!updated) {
    if (!(await jobs.findVacancy(id))) return missing(res);
    res
      .status(409)
      .json({ detail: "Vacancy changed. Reload it before saving." });
    return;
  }
  res.json(updated);
});

vacancyRoutes.delete("/:id", async (req, res) => {
  if (!(await jobs.deleteVacancy(Number(req.params.id)))) return missing(res);
  res.status(204).end();
});
