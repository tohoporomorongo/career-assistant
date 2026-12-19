// Bound the test to local, read-only requests with a maximum of 12 in flight.
import { setTimeout as sleep } from "node:timers/promises";

const url = "http://127.0.0.1:3002/api/vacancies?city=Sydney";
const end = Date.now() + 60_000;
let ok = 0;
let failed = 0;

async function worker() {
  while (Date.now() < end && failed < 10) {
    try {
      const response = await fetch(url, {
        headers: { Connection: "close" },
        redirect: "error",
        signal: AbortSignal.timeout(2000),
      });
      if (!response.ok || !Array.isArray(await response.json())) {
        throw new Error("Unexpected response");
      }
      ok++;
    } catch {
      failed++;
    }
    await sleep(100);
  }
}

await Promise.all(Array.from({ length: 12 }, worker));
console.log({ ok, failed });
if (failed) process.exitCode = 1;
