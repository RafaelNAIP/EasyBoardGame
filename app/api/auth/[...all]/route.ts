import { getAuth, handleAuth } from "@/lib/server/auth";

export const runtime = "nodejs";

/** /api/auth/*: Better Auth (sign-in with Google/GitHub, session, sign-out). Logic in `handleAuth`. */
export async function GET(request: Request): Promise<Response> {
  return handleAuth(request, getAuth());
}

export async function POST(request: Request): Promise<Response> {
  return handleAuth(request, getAuth());
}
