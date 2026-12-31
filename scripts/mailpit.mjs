import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

const local = resolve(".tools/mailpit/mailpit.exe");
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) => !key.toUpperCase().startsWith("MP_"),
  ),
);
const server = spawn(
  existsSync(local) ? local : "mailpit",
  ["--listen", "127.0.0.1:8025", "--smtp", "127.0.0.1:1025", "--max-age", "1h"],
  { env, stdio: "inherit", windowsHide: true },
);
server.on("error", () => {
  console.error("Install Mailpit on PATH or in .tools/mailpit/mailpit.exe.");
  process.exitCode = 1;
});
server.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
process.on("SIGTERM", () => server.kill());
