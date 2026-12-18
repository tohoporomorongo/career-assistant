import { HOST, readConfig } from "./config.js";
import { startPython } from "./python.js";
import { createApp } from "./server.js";

const config = readConfig();
const server = createApp(config);

server.listen(config.port, HOST, () => {
  console.log(`Career Assistant · http://${HOST}:${config.port}`);

  if (config.withAI) {
    startPython(config.aiPort, server);
  }
});
