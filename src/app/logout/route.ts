import { clearSessionCookieHeader, logoutRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await logoutRequest(request);
  return new Response(null, {
    status: 302,
    headers: {
      Location: "/",
      "Set-Cookie": clearSessionCookieHeader(request),
    },
  });
}

export async function POST(request: Request) {
  return GET(request);
}
