import { HOST, readConfig } from "./config.js";
import { pool } from "./database.js";
import { startPython } from "./python.js";
import { createApp } from "./server.js";

const config = readConfig();
const server = createApp(config);

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code !== "EADDRINUSE") throw error;
  console.error(
    `Port ${config.port} is already in use. Stop the running server with Ctrl+C or set PORT to a free port.`,
  );
  process.exitCode = 1;
});

server.listen(config.port, HOST, () => {
  console.log(`Career Assistant · http://${HOST}:${config.port}`);

  if (config.withAI) {
    startPython(config.aiPort, server);
  } else {
    process.once("SIGTERM", () => {
      server.close(() => void pool.end());
    });
  }
});
