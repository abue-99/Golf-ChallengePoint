import { NextRequest } from "next/server";
import { proxyJsonWithAuthRetry } from "@/lib/api-proxy-auth";

type Context = { params: Promise<{ path?: string[] }> };

/**
 * To-dos:
 *   GET    /api/todos, /api/todos/assigned, /api/todos/targets,
 *          /api/todos/link-options, /api/todos/player/:id
 *   POST   /api/todos, /api/todos/check
 *   PATCH  /api/todos/:id
 *   DELETE /api/todos/:id?scope=group|one
 */
async function proxy(req: NextRequest, context: Context) {
  try {
    const { path = [] } = await context.params;
    const target = path.map((segment) => encodeURIComponent(segment)).join("/");
    const body =
      req.method === "POST" || req.method === "PATCH"
        ? await req.json().catch(() => ({}))
        : undefined;
    return await proxyJsonWithAuthRetry({
      path: `/todos${target ? `/${target}` : ""}${req.nextUrl.search}`,
      method: req.method,
      body,
      cache: "no-store",
    });
  } catch (err) {
    console.error("[/api/todos]", err);
    return Response.json({ message: "Internal server error" }, { status: 500 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
