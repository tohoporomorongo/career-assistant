import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pool } from "./database.js";

import { DATA_DIR, ROOT } from "./config.js";

const schema = await readFile(join(ROOT, "infra/schema.sql"), "utf8");
const jobs = await readFile(join(DATA_DIR, "vacancies.json"), "utf8");

const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(schema);
  const result = await client.query(
    `
    INSERT INTO vacancies (id, title, company, city, format, salary_from, salary_to,
                           currency, salary_period, experience, text)
    SELECT id, title, company, city, format, salary_from, salary_to,
           currency, salary_period, experience, text
    FROM json_populate_recordset(NULL::vacancies, $1)
    WHERE NOT EXISTS (SELECT FROM vacancies)
    RETURNING id
  `,
    [jobs],
  );
  if (result.rowCount) {
    await client.query(`
      SELECT setval(pg_get_serial_sequence('vacancies', 'id'), max(id))
      FROM vacancies
    `);
  }
  const { rows } = await client.query(
    "SELECT count(*) AS total FROM vacancies",
  );
  await client.query("COMMIT");
  console.log(
    `Inserted ${result.rowCount} vacancies. Total: ${rows[0].total}.`,
  );
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
