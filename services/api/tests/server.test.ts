import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import test, { type TestContext } from "node:test";
import { createApp } from "../src/server.js";
import { toCard } from "../src/vacancies/catalog.js";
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

test("cards contain only summary fields and formatted salaries", async () => {
  const jobs: Vacancy[] = JSON.parse(
    await readFile(
      new URL("../../../data/vacancies.json", import.meta.url),
      "utf8",
    ),
  );
  const cards = jobs.map(toCard);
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
  }
});

test("liveness works without PostgreSQL or FastAPI", async (t) => {
  const port = await listen(t, createApp());
  const response = await fetch(`http://127.0.0.1:${port}/live`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "alive" });
});

test("resume comes from the local Markdown file", async (t) => {
  const base = "http://127.0.0.1:" + (await listen(t, createApp()));
  const response = await fetch(base + "/api/resume");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    text: await readFile(
      new URL("../../../data/resume.md", import.meta.url),
      "utf8",
    ),
  });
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

test(
  "PostgreSQL vacancy CRUD",
  { skip: process.env.TEST_POSTGRES !== "1" },
  async (t) => {
    const base = "http://127.0.0.1:" + (await listen(t, createApp()));
    const url = base + "/api/vacancies";
    const job = {
      title: "Temporary API test",
      company: "Example",
      city: "Sydney",
      format: "remote",
      salary_from: 100000,
      salary_to: 120000,
      salary_period: "year",
      currency: "AUD",
      experience: "2 years",
      text: "Temporary test description",
    };
    const request = (method: string, data: unknown) => ({
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    assert.equal(
      (await fetch(url, request("POST", { ...job, salary_to: 1 }))).status,
      400,
    );
    const created = await fetch(url, request("POST", job));
    assert.equal(created.status, 201);
    const { id, version } = (await created.json()) as Vacancy;
    assert.ok(Number.isInteger(id));
    const item = url + "/" + id;
    try {
      assert.equal(version, 1);
      assert.deepEqual(await (await fetch(item)).json(), {
        ...job,
        id,
        version,
      });
      assert.equal((await fetch(item, request("PUT", job))).status, 400);

      async function matches(query: string) {
        const response = await fetch(url + "?" + query);
        assert.equal(response.status, 200);
        const cards = (await response.json()) as VacancyCard[];
        return cards.some((card) => card.id === id);
      }
      const pay = "currency=AUD&period=month";
      assert.ok(
        await matches("city=sydney&title=API&keyword=EXAMPLE&format=remote"),
      );
      assert.ok(await matches("keyword=description"));
      assert.ok(await matches(pay + "&salary_min=10000&salary_max=10000"));
      assert.ok(
        !(await matches(pay + "&salary_min=10000&starting_salary=true")),
      );
      assert.ok(
        await matches(
          "currency=AUD&period=year&salary_min=100000&starting_salary=true",
        ),
      );
      for (const query of [
        "format=hybrid",
        "title=%25",
        "keyword=_",
        "currency=USD",
        "city=Perth",
        pay + "&salary_max=0",
        pay + "&salary_min=10001",
      ]) {
        assert.equal(await matches(query), false, query);
      }

      const attempts = ["First edit", "Second edit"].map((title) =>
        fetch(item, request("PUT", { ...job, title, version })),
      );
      const responses = await Promise.all(attempts);
      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
      const saved = responses.find((r) => r.ok);
      assert.ok(saved);
      const updated = (await saved.json()) as Vacancy;
      assert.equal(updated.version, 2);
      assert.deepEqual(await (await fetch(item)).json(), updated);

      const list = (await (
        await fetch(url + "?city=sYdNeY")
      ).json()) as VacancyCard[];
      assert.ok(list.every((row) => row.city.toLowerCase() === "sydney"));
      const card = list.find((row) => row.id === id);
      assert.equal(card?.title, updated.title);
      assert.equal(card?.salary, "A$100,000–120,000/year");
      const catalog = (await (
        await fetch(base + "/internal/vacancies?city=sydney")
      ).json()) as Vacancy[];
      assert.deepEqual(
        catalog.find((row) => row.id === id),
        updated,
      );
      assert.deepEqual(
        catalog.map((row) => row.id),
        list.map((row) => row.id),
      );
    } finally {
      assert.equal((await fetch(item, { method: "DELETE" })).status, 204);
    }
    assert.equal((await fetch(item)).status, 404);
    assert.equal(
      (await fetch(item, request("PUT", { ...job, version }))).status,
      404,
    );
  },
);

test("Express serves the UI and rejects invalid writes before querying PostgreSQL", async (t) => {
  const base = "http://127.0.0.1:" + (await listen(t, createApp()));
  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /id="chat-form"/);
  assert.equal((await fetch(base + "/app.js")).status, 200);
  assert.equal((await fetch(base + "/.env")).status, 404);
  const url = base + "/api/vacancies";
  assert.equal((await fetch(url + "/abc")).status, 404);
  assert.equal((await fetch(url, { method: "POST", body: "{}" })).status, 415);
  for (const body of ["{", "{}", JSON.stringify("x".repeat(65536))]) {
    const response = await fetch(url + "/1", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body,
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { detail: "Invalid vacancy data" });
  }
});

test("invalid search queries fail before querying PostgreSQL", async (t) => {
  const url =
    "http://127.0.0.1:" + (await listen(t, createApp())) + "/api/vacancies?";
  for (const query of [
    "city=",
    "city=a&city=b",
    "salary_min=1000",
    "currency=AUD&salary_min=1",
    "currency=USD&period=month&salary_min=2&salary_max=1",
    "salary_min=-1&period=year&currency=AUD",
    "starting_salary=maybe",
    "format=unknown",
    "period=week",
    "currency=ZZZ",
    "salary_mni=1",
  ]) {
    assert.equal((await fetch(url + query)).status, 400, query);
  }
});
