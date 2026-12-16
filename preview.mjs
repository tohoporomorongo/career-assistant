// Preview the sample data locally without an OpenAI key.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const vacancies = JSON.parse(read("data/vacancies.json"));
const resume = read("data/resume.md");
const assets = new Map([
  ["/", ["text/html", read("web/index.html").replace("<html ", "<html data-preview ")]],
  ["/style.css", ["text/css", read("web/style.css")]],
  ["/app.js", ["text/javascript", read("web/app.js")]],
]);

const symbols = { AUD: "A$", USD: "US$", EUR: "€" };
function jobSummary(job) {
  const { id, title, company, city, format, currency } = job;
  const symbol = symbols[currency] ?? currency + " ";
  const from = job.salary_from.toLocaleString("en-US");
  const to = job.salary_to.toLocaleString("en-US");
  const salary = `${symbol}${from}–${to}/${job.salary_period}`;
  return { id, title, company, city, format, salary };
}

const api = new Map([
  ["/api/resume", { text: resume }],
  ["/api/vacancies", vacancies.map(jobSummary)],
]);
for (const vacancy of vacancies) api.set(`/api/vacancies/${vacancy.id}`, vacancy);

const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (req.method !== "GET") {
    res.writeHead(405, { Allow: "GET" }).end();
  } else if (assets.has(path)) {
    const [type, body] = assets.get(path);
    res.writeHead(200, { "Content-Type": type + "; charset=utf-8" }).end(body);
  } else if (api.has(path)) {
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(api.get(path)));
  } else {
    res.writeHead(404).end();
  }
});

server.listen(Number(process.env.PORT ?? 8000), "127.0.0.1", () => {
  console.log(`Career Assistant · http://127.0.0.1:${server.address().port}`);
});
