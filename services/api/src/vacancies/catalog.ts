import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { DATA_DIR } from "../config.js";
import type { Vacancy, VacancyCard } from "./types.js";

const vacanciesFile = join(DATA_DIR, "vacancies.json");
const symbols: Record<string, string> = { AUD: "A$", USD: "US$", EUR: "€" };
const amount = new Intl.NumberFormat("en-US");

async function loadVacancies(): Promise<Vacancy[]> {
  const contents = await readFile(vacanciesFile, "utf8");
  return JSON.parse(contents);
}

function formatSalary(job: Vacancy): string {
  const symbol = symbols[job.currency] ?? `${job.currency} `;
  const from = amount.format(job.salary_from);
  const to = amount.format(job.salary_to);

  return `${symbol}${from}–${to}/${job.salary_period}`;
}

function toCard(job: Vacancy): VacancyCard {
  const { id, title, company, city, format } = job;
  return { id, title, company, city, format, salary: formatSalary(job) };
}

export async function listVacancies(): Promise<VacancyCard[]> {
  const jobs = await loadVacancies();
  return jobs.map(toCard);
}

export async function findVacancy(id: number): Promise<Vacancy | undefined> {
  const jobs = await loadVacancies();
  return jobs.find((job) => job.id === id);
}
