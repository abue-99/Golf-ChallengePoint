import { NextRequest } from "next/server";
import { proxyJsonWithAuthRetry } from "@/lib/api-proxy-auth";

type Context = { params: Promise<{ path?: string[] }> };

/**
 * DGV framework (development stage, tests, competence profiles):
 *   /api/rtk/<path>?<query> → /rtk/<path>?<query> (GET, POST, PUT, PATCH, DELETE)
 */
async function proxy(req: NextRequest, context: Context) {
  try {
    const { path = [] } = await context.params;
    const target = path.map((segment) => encodeURIComponent(segment)).join("/");
    const body =
      req.method === "POST" || req.method === "PUT" || req.method === "PATCH"
        ? await req.json().catch(() => ({}))
        : undefined;
    return await proxyJsonWithAuthRetry({
      path: `/rtk${target ? `/${target}` : ""}${req.nextUrl.search}`,
      method: req.method,
      body,
      cache: "no-store",
    });
  } catch (err) {
    console.error("[/api/rtk]", err);
    return Response.json({ message: "Internal server error" }, { status: 500 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const PATCH = proxy;
