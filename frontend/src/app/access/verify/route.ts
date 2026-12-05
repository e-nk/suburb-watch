import { type NextRequest, NextResponse } from "next/server";

import { ACCESS_COOKIE, ACCESS_MAX_AGE, hashCode, safeNext } from "@/lib/access";

/**
 * The access form posts here. A plain form POST and a redirect: no client JavaScript, so it
 * works on any device, and the code only ever travels to the server.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const next = safeNext(String(form.get("next") ?? "/"));
  const wanted = process.env.ACCESS_CODE;
  const given = String(form.get("code") ?? "");

  if (!wanted || (await hashCode(given)) !== (await hashCode(wanted))) {
    const back = new URL("/access", request.url);
    back.searchParams.set("error", "1");
    back.searchParams.set("next", next);
    return NextResponse.redirect(back, 303); // 303: the browser follows with a GET
  }
  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(ACCESS_COOKIE, await hashCode(wanted), {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    maxAge: ACCESS_MAX_AGE,
    path: "/",
  });
  return response;
}
