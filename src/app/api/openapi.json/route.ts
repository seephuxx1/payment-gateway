import { buildOpenApi } from "@/features/api-docs/constants/openapi";

export function GET(request: Request) {
  return Response.json(buildOpenApi(new URL(request.url).origin));
}
