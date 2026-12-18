import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import test, { type TestContext } from "node:test";
import { createApp } from "../src/server.js";
import type { Vacancy, VacancyCard } from "../src/vacancies/types.js";

async function listen(t: TestContext, server: Server): Promise<number> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const address = server.address();
  assert(address && typeof address !== "string");
  return address.port;
}

test("job cards, full postings and resume use local data", async (t) => {
  const base = "http://127.0.0.1:" + (await listen(t, createApp()));
  async function get<T>(path: string): Promise<T> {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    return response.json() as Promise<T>;
  }

  const cards = await get<VacancyCard[]>("/api/vacancies");
  assert.ok(cards.length);
  assert.equal(
    cards.find((job) => job.id === 1)?.salary,
    "A$145,000–185,000/year",
  );
  assert.equal(
    cards.find((job) => job.id === 3)?.salary,
    "US$5,500–8,000/month",
  );
  for (const card of cards) {
    assert.deepEqual(Object.keys(card).sort(), [
      "city",
      "company",
      "format",
      "id",
      "salary",
      "title",
    ]);
    const job = await get<Vacancy>("/api/vacancies/" + card.id);
    assert.equal(job.title, card.title);
    assert.ok(job.text);
    assert.ok(card.salary.endsWith("/" + job.salary_period));
  }
  assert.equal((await fetch(base + "/api/vacancies/-1")).status, 404);
  assert.deepEqual(await get("/api/resume"), {
    text: await readFile(
      new URL("../../../data/resume.md", import.meta.url),
      "utf8",
    ),
  });
  assert.equal((await fetch(base + "/.env")).status, 404);
  assert.doesNotMatch(await (await fetch(base)).text(), /data-preview/);
});

test("offline preview never forwards chat requests", async (t) => {
  const base =
    "http://127.0.0.1:" + (await listen(t, createApp({ preview: true })));
  assert.match(await (await fetch(base)).text(), /data-preview/);
  assert.equal(
    (await fetch(base + "/api/chat", { method: "POST" })).status,
    405,
  );
});

test(
  "proxy preserves validation errors and streams before completion",
  { timeout: 5000 },
  async (t) => {
    let finish: (() => void) | undefined;
    const aiPort = await listen(
      t,
      createServer(async (req, res) => {
        let body = "";
        for await (const chunk of req) body += chunk;
        if (req.url === "/api/vacancies/analyze") {
          res.writeHead(422, { "Content-Type": "application/json" });
          return res.end(body);
        }
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        finish = () => res.end('data: {"type":"done"}\n\n');
        res.write('data: {"type":"text","text":"Hello"}\n\n');
      }),
    );
    const base = "http://127.0.0.1:" + (await listen(t, createApp({ aiPort })));
    const post = (path: string) =>
      fetch(base + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"text":""}',
      });
    const analysis = await post("/api/vacancies/analyze");
    assert.equal(analysis.status, 422);
    assert.deepEqual(await analysis.json(), { text: "" });
    const chat = await post("/api/chat");
    assert.match(chat.headers.get("content-type") ?? "", /text\/event-stream/);
    assert(chat.body);
    const reader = chat.body.pipeThrough(new TextDecoderStream()).getReader();
    assert.match((await reader.read()).value ?? "", /Hello/);
    assert(finish);
    finish();
    assert.match((await reader.read()).value ?? "", /done/);
  },
);
