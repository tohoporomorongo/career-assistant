import { z } from "zod";
import { vacancyInput } from "./types.js";

const term = z.string().trim().min(1).optional();
const maxMonthlyAmount = Math.floor(Number.MAX_SAFE_INTEGER / 12);
const amount = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.int().nonnegative().max(maxMonthlyAmount))
  .optional();

export const searchFilters = z
  .strictObject({
    title: term,
    keyword: term,
    city: term,
    format: vacancyInput.shape.format.optional(),
    currency: vacancyInput.shape.currency.optional(),
    period: vacancyInput.shape.salary_period.optional(),
    salary_min: amount,
    salary_max: amount,
    starting_salary: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
  })
  .refine(
    (f) =>
      (f.salary_min === undefined && f.salary_max === undefined) ||
      !!(f.currency && f.period),
    "Salary bounds require currency and period",
  )
  .refine(
    (f) =>
      f.salary_min === undefined ||
      f.salary_max === undefined ||
      f.salary_min <= f.salary_max,
    "salary_min cannot exceed salary_max",
  );

export type SearchFilters = z.infer<typeof searchFilters>;

export function vacancyQuery(filters: SearchFilters) {
  const values: (string | number)[] = [];
  const conditions: string[] = [];
  function bind(value: string | number) {
    values.push(value);
    return "$" + values.length;
  }

  if (filters.city)
    conditions.push(`lower(city) = lower(${bind(filters.city)})`);
  if (filters.format) conditions.push(`format = ${bind(filters.format)}`);
  if (filters.currency) conditions.push(`currency = ${bind(filters.currency)}`);
  if (filters.title)
    conditions.push(`strpos(lower(title), lower(${bind(filters.title)})) > 0`);
  if (filters.keyword) {
    const term = bind(filters.keyword);
    conditions.push(
      `(strpos(lower(text), lower(${term})) > 0 OR strpos(lower(company), lower(${term})) > 0)`,
    );
  }

  // Compare annual amounts without rounding monthly ranges or converting currencies.
  const factor = filters.period === "month" ? 12 : 1;
  const annual = (column: "salary_from" | "salary_to") =>
    `${column}::bigint * CASE WHEN salary_period = 'month' THEN 12 ELSE 1 END`;
  if (filters.salary_min !== undefined) {
    const column = filters.starting_salary ? "salary_from" : "salary_to";
    conditions.push(
      `${annual(column)} >= ${bind(filters.salary_min * factor)}`,
    );
  }
  if (filters.salary_max !== undefined) {
    conditions.push(
      `${annual("salary_from")} <= ${bind(filters.salary_max * factor)}`,
    );
  }

  const where = conditions.length ? "WHERE " + conditions.join(" AND ") : "";
  return { text: `SELECT * FROM vacancies ${where} ORDER BY id`, values };
}
