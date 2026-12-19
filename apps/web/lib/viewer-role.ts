import { cookies } from "next/headers";
import jwt from "jsonwebtoken";

/**
 * Role of the signed-in user from the access token, for choosing a view
 * only (the API checks every request itself). Expired tokens still decode.
 */
export async function viewerRole(): Promise<"COACH" | "PLAYER"> {
  const token = (await cookies()).get("token")?.value;
  const payload = token ? jwt.decode(token) : null;
  const role =
    payload && typeof payload === "object"
      ? (payload as { role?: unknown }).role
      : null;
  return role === "COACH" || role === "ADMIN" ? "COACH" : "PLAYER";
}
