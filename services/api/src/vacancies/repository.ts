import { pool } from "../database.js";
import type { Vacancy, VacancyInput } from "./types.js";

export async function listVacancies() {
  const { rows } = await pool.query<Vacancy>(
    "SELECT * FROM vacancies ORDER BY id",
  );
  return rows;
}

export async function findVacancy(id: number) {
  const { rows } = await pool.query<Vacancy>(
    "SELECT * FROM vacancies WHERE id = $1",
    [id],
  );
  return rows[0];
}

function values(job: VacancyInput) {
  return [
    job.title,
    job.company,
    job.city,
    job.format,
    job.salary_from,
    job.salary_to,
    job.currency,
    job.salary_period,
    job.experience,
    job.text,
  ];
}

export async function createVacancy(job: VacancyInput) {
  const { rows } = await pool.query<Vacancy>(
    `
    INSERT INTO vacancies (title, company, city, format, salary_from, salary_to,
                           currency, salary_period, experience, text)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *`,
    values(job),
  );
  return rows[0];
}

export async function replaceVacancy(id: number, job: VacancyInput) {
  const { rows } = await pool.query<Vacancy>(
    `
    UPDATE vacancies
    SET title = $1, company = $2, city = $3, format = $4,
        salary_from = $5, salary_to = $6, currency = $7,
        salary_period = $8, experience = $9, text = $10
    WHERE id = $11 RETURNING *`,
    [...values(job), id],
  );
  return rows[0];
}

export async function deleteVacancy(id: number) {
  const result = await pool.query("DELETE FROM vacancies WHERE id = $1", [id]);
  return result.rowCount === 1;
}
