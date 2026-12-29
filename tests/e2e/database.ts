import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

export function testUri() {
  const { MONGODB_URI: uri } = parseEnv(
    readFileSync(".env.test.local", "utf8"),
  );
  if (!uri) throw new Error("Missing MONGODB_URI in .env.test.local.");
  const url = URL.parse(uri);
  if (
    url?.protocol !== "mongodb+srv:" ||
    url.username !== "mmm_test_user" ||
    url.pathname !== "/mmm_test" ||
    !url.password ||
    Array.from(url.searchParams.keys()).some(
      (key) => key.toLowerCase() === "dbname",
    )
  ) {
    throw new Error(
      "Playwright requires dedicated mmm_test credentials in .env.test.local.",
    );
  }
  return uri;
}
