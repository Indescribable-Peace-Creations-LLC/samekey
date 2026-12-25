import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

function run(command, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited ${code}`));
    });
  });
}

async function waitFor(url) {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 404) return;
    } catch {
      // server still starting
    }
    await delay(500);
  }
  throw new Error(`Server did not start at ${url}`);
}

await run("npx", ["vitest", "run", "tests/unit"]);

const port = "3456";
const server = spawn("npx", ["next", "dev", "--port", port], {
  stdio: "inherit",
  env: {
    ...process.env,
    TRUST_PROXY: "1",
    PGLITE_DIR: ".pglite-test",
    PORT: port,
  },
});

try {
  await waitFor(`http://127.0.0.1:${port}/`);
  await run("npx", ["vitest", "run", "tests/contract"], {
    SAMEKEY_BASE_URL: `http://127.0.0.1:${port}`,
  });
} finally {
  server.kill("SIGTERM");
}
