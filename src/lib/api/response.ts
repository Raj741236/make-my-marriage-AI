import { ApiError } from "./errors.ts";

export async function apiResponse(
  request: Request,
  route: string,
  action: () => Promise<unknown>,
) {
  const start = performance.now();
  const requestId = crypto.randomUUID();
  const headers = new Headers({
    "X-Request-Id": requestId,
    "Cache-Control": "no-store",
  });
  let response: Response;
  try {
    const data = await action();
    response = Response.json({ success: true, data }, { status: 201, headers });
  } catch (error) {
    const failure =
      error instanceof ApiError ? error : new ApiError("INTERNAL_SERVER_ERROR");
    const { code, message, status, details, retryAfter } = failure;
    if (retryAfter) headers.set("Retry-After", String(retryAfter));
    if (status === 405) headers.set("Allow", "POST");
    response = Response.json(
      { success: false, error: { code, message, details }, requestId },
      { status, headers },
    );
  }
  if (process.env.NODE_ENV !== "test") {
    console.info(
      JSON.stringify({
        requestId,
        route,
        method: request.method,
        status: response.status,
        durationMs: Math.round(performance.now() - start),
      }),
    );
  }
  return response;
}
