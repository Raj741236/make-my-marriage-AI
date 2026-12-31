import { weddingHandler } from "../../../../src/modules/wedding/wedding-api.ts";
export const runtime = "nodejs";
export const GET = weddingHandler;
export const POST = weddingHandler;
export {
  weddingHandler as PUT,
  weddingHandler as PATCH,
  weddingHandler as DELETE,
  weddingHandler as HEAD,
  weddingHandler as OPTIONS,
};
