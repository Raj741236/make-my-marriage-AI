import {
  copyFileSync,
  existsSync,
  mkdirSync,
  realpathSync,
  cpSync,
  rmSync,
} from "node:fs";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { testUri } from "./database.ts";

// Never inherit a developer connection. The registration spec independently
// requires validated test credentials before it can submit a form.
process.env.MONGODB_URI = "";
const browserOnly = [
  "validation",
  "errors",
  "responsive",
  "a11y",
  "browsers",
].some((suite) => process.env.npm_lifecycle_event === "test:e2e:" + suite);
if (!browserOnly && existsSync(".env.test.local")) {
  process.env.MONGODB_URI = testUri();
}
process.env.MMM_E2E = "1";
process.env.APP_URL = "http://127.0.0.1:3127";
process.env.EMAIL_PROVIDER = "mailpit";
process.env.EMAIL_FROM = "Make My Marriage <noreply@makemymarriage.test>";
process.env.SMTP_HOST = "127.0.0.1";
process.env.SMTP_PORT = "1025";
process.env.NODE_ENV = "development";
// Next writes next-env.d.ts in the project root, regardless of distDir.
const root = resolve(".next-e2e");
mkdirSync(root, { recursive: true });
if (realpathSync(root) !== resolve(realpathSync("."), ".next-e2e"))
  throw Error("Unexpected E2E root");
for (const name of ["app", "src", "public"]) {
  const target = resolve(root, name);
  if (existsSync(target)) {
    if (realpathSync(target) !== target)
      throw Error("Unexpected E2E source directory");
    rmSync(target, { recursive: true });
  }
  cpSync(name, target, { recursive: true });
}
for (const file of [
  "next.config.ts",
  "postcss.config.mjs",
  "tsconfig.json",
  "package.json",
]) {
  copyFileSync(file, resolve(root, file));
}
const server = spawn(
  process.execPath,
  [
    resolve("node_modules/next/dist/bin/next"),
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3127",
  ],
  { cwd: root, stdio: "inherit" },
);
server.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
