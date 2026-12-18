import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { DATA_DIR } from "../config.js";

export async function getResume(): Promise<{ text: string }> {
  const text = await readFile(join(DATA_DIR, "resume.md"), "utf8");
  return { text };
}
