import { NextRequest } from "next/server";
import { proxyJsonWithAuthRetry } from "@/lib/api-proxy-auth";

type Context = { params: Promise<{ path?: string[] }> };

/**
 * Round statistics:
 *   GET    /api/rounds?playerId=   → /rounds
 *   POST   /api/rounds             → /rounds
 *   PUT    /api/rounds/:id         → /rounds/:id
 *   DELETE /api/rounds/:id         → /rounds/:id
 */
async function proxy(req: NextRequest, context: Context) {
  try {
    const { path = [] } = await context.params;
    const target = path.map((segment) => encodeURIComponent(segment)).join("/");
    const body =
      req.method === "POST" || req.method === "PUT"
        ? await req.json().catch(() => ({}))
        : undefined;
    return await proxyJsonWithAuthRetry({
      path: `/rounds${target ? `/${target}` : ""}${req.nextUrl.search}`,
      method: req.method,
      body,
      cache: "no-store",
    });
  } catch (err) {
    console.error("[/api/rounds]", err);
    return Response.json({ message: "Internal server error" }, { status: 500 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
