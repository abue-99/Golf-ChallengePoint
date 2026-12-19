import { proxyJsonWithAuthRetry } from "@/lib/api-proxy-auth";

/** Starter lessons along the DGV framework: status and "add all missing". */
export async function GET() {
  try {
    return await proxyJsonWithAuthRetry({
      path: "/lessons/starter-pack",
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    console.error("[/api/lessons/starter-pack GET]", err);
    return Response.json({ message: "Internal server error" }, { status: 500 });
  }
}

export async function POST() {
  try {
    return await proxyJsonWithAuthRetry({
      path: "/lessons/starter-pack",
      method: "POST",
      missingTokenBody: null,
    });
  } catch (err) {
    console.error("[/api/lessons/starter-pack POST]", err);
    return Response.json({ message: "Internal server error" }, { status: 500 });
  }
}
