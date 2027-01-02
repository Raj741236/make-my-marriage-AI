import { ApiError } from "./errors.ts";

export class PageResult {
  data: unknown[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
  };
  constructor(data: unknown[], pagination: PageResult["pagination"]) {
    this.data = data;
    this.pagination = pagination;
  }
}

export async function apiResponse(
  request: Request,
  route: string,
  successStatus: 200 | 201 | 202 | 204,
  action: (headers: Headers) => Promise<unknown>,
  allowedMethod = "POST",
) {
  const start = performance.now();
  const requestId = crypto.randomUUID();
  const headers = new Headers({
    "X-Request-Id": requestId,
    "Cache-Control": "no-store",
  });
  let response: Response;
  let diagnostic;
  try {
    const data = await action(headers);
    const init = { status: successStatus, headers };
    response =
      successStatus === 204
        ? new Response(null, init)
        : Response.json(
            data instanceof PageResult
              ? { success: true, ...data }
              : { success: true, data },
            init,
          );
  } catch (error) {
    const failure =
      error instanceof ApiError ? error : new ApiError("INTERNAL_SERVER_ERROR");
    const { code, message, status, details, retryAfter } = failure;
    diagnostic = {
      errorCode: code,
      category: failure.category ?? (status === 500 ? "UNEXPECTED" : undefined),
    };
    if (retryAfter) headers.set("Retry-After", String(retryAfter));
    if (status === 405) headers.set("Allow", allowedMethod);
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
        ...diagnostic,
        durationMs: Math.round(performance.now() - start),
      }),
    );
  }
  return response;
}
