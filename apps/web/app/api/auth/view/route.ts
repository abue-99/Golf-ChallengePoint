import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

/**
 * Coach ↔ player view. The API checks the real role and returns a new
 * access token whose role matches the chosen view; it replaces the
 * `token` cookie, so every page and API call follows the new view.
 */
export async function POST(request: NextRequest) {
  const token = (await cookies()).get("token")?.value;
  if (!token) {
    return NextResponse.json({ message: "Not signed in" }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  const apiUrl = process.env.API_URL || "http://golf_api:4000";
  try {
    const res = await fetch(`${apiUrl}/auth/view`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ view: (body as { view?: unknown }).view }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.accessToken) {
      return NextResponse.json(data ?? { message: "Could not switch" }, {
        status: res.ok ? 500 : res.status,
      });
    }
    const response = NextResponse.json({ view: data.view, role: data.role });
    response.cookies.set("token", data.accessToken, {
      httpOnly: true,
      secure: process.env.SECURE_COOKIES === "true",
      sameSite: "strict",
      maxAge: 15 * 60,
    });
    return response;
  } catch (err) {
    console.error("[/api/auth/view]", err);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
