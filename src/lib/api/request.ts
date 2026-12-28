import { ApiError } from "./errors.ts";

export function checkFirstParty(request: Request) {
  const origin = request.headers.get("origin");
  const allowed =
    process.env.APP_ORIGINS?.split(",").map((value) => value.trim()) ??
    (process.env.NODE_ENV === "production"
      ? []
      : ["http://localhost:3000", "http://127.0.0.1:3000"]);
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (
    !origin ||
    !allowed.includes(origin) ||
    !/^https?:\/\//.test(origin) ||
    new URL(origin).host !== host ||
    request.headers.get("x-mmm-request") !== "1"
  ) {
    throw new ApiError("FORBIDDEN");
  }
}

export async function readJson(
  request: Request,
  maxBytes: number,
): Promise<unknown> {
  const type = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (type !== "application/json") throw new ApiError("UNSUPPORTED_MEDIA_TYPE");
  if (Number(request.headers.get("content-length")) > maxBytes)
    throw new ApiError("PAYLOAD_TOO_LARGE");
  if (!request.body) throw new ApiError("BAD_REQUEST");
  // Content-Length may be missing for chunked transfers. Bound the actual byte count.
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new ApiError("PAYLOAD_TOO_LARGE");
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("BAD_REQUEST");
  } finally {
    reader.releaseLock();
  }
}
