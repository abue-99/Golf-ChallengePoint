import { NextRequest } from "next/server";
import { proxyJsonWithAuthRetry } from "@/lib/api-proxy-auth";

type Context = { params: Promise<{ path?: string[] }> };

export const dynamic = "force-dynamic";

/**
 * The player video folder:
 *   GET    /api/videos?playerId=          → list
 *   POST   /api/videos                    → start an upload (metadata)
 *   PUT    /api/videos/:id/file           → raw video bytes (streamed through)
 *   PUT    /api/videos/:id/thumbnail      → raw JPEG
 *   GET    /api/videos/:id/stream         → video with Range support
 *   GET    /api/videos/:id/thumbnail      → JPEG
 *   GET    /api/videos/:id                → details and comments
 *   PATCH  /api/videos/:id, DELETE /api/videos/:id
 *   POST   /api/videos/:id/comments, DELETE /api/videos/comments/:id
 */
async function proxy(req: NextRequest, context: Context) {
  try {
    const { path = [] } = await context.params;
    const target = path.map((segment) => encodeURIComponent(segment)).join("/");
    const apiPath = `/videos${target ? `/${target}` : ""}${req.nextUrl.search}`;
    const last = path[path.length - 1];

    // Raw uploads: stream the body to the API without buffering it.
    if (req.method === "PUT" && (last === "file" || last === "thumbnail")) {
      const headers: Record<string, string> = {
        "Content-Type":
          req.headers.get("content-type") ?? "application/octet-stream",
      };
      const length = req.headers.get("content-length");
      if (length) headers["Content-Length"] = length;
      return await proxyJsonWithAuthRetry({
        path: apiPath,
        method: "PUT",
        body: req.body ?? undefined,
        headers,
        cache: "no-store",
      });
    }

    // Streaming: pass Range through and the partial response back.
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      path.length === 2 &&
      (last === "stream" || last === "thumbnail")
    ) {
      const range = req.headers.get("range");
      return await proxyJsonWithAuthRetry({
        path: apiPath,
        method: req.method,
        headers: range ? { Range: range } : undefined,
        cache: "no-store",
        raw: true,
      });
    }

    const body =
      req.method === "POST" || req.method === "PATCH"
        ? await req.json().catch(() => ({}))
        : undefined;
    return await proxyJsonWithAuthRetry({
      path: apiPath,
      method: req.method,
      body,
      cache: "no-store",
    });
  } catch (err) {
    console.error("[/api/videos]", err);
    return Response.json({ message: "Internal server error" }, { status: 500 });
  }
}

export const GET = proxy;
export const HEAD = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
