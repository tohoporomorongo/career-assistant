import type { Vacancy, VacancyCard } from "./types.js";

const symbols: Record<string, string> = { AUD: "A$", USD: "US$", EUR: "€" };
const amount = new Intl.NumberFormat("en-US");

function formatSalary(job: Vacancy): string {
  const symbol = symbols[job.currency] ?? `${job.currency} `;
  const from = amount.format(job.salary_from);
  const to = amount.format(job.salary_to);

  return `${symbol}${from}–${to}/${job.salary_period}`;
}

export function toCard(job: Vacancy): VacancyCard {
  const { id, title, company, city, format } = job;
  return { id, title, company, city, format, salary: formatSalary(job) };
}
