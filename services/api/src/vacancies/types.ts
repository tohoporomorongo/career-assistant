import { z } from "zod";

const requiredText = z.string().trim().min(1);
const salary = z.int32().nonnegative();

export const vacancyInput = z
  .strictObject({
    title: requiredText,
    company: requiredText,
    city: requiredText,
    format: z.enum(["remote", "hybrid", "on-site"]),
    salary_from: salary,
    salary_to: salary,
    currency: z.enum(["AUD", "USD", "EUR"]),
    salary_period: z.enum(["year", "month"]),
    experience: requiredText,
    text: requiredText,
  })
  .refine((job) => job.salary_to >= job.salary_from, "Invalid salary range");

export const vacancyUpdate = vacancyInput.safeExtend({
  version: z.int32().positive(),
});
export type VacancyUpdate = z.infer<typeof vacancyUpdate>;
export type VacancyInput = z.infer<typeof vacancyInput>;
export type Vacancy = VacancyUpdate & { id: number };

export type VacancyCard = Pick<
  Vacancy,
  "id" | "title" | "company" | "city" | "format"
> & { salary: string };
