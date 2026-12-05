import { type NextRequest, NextResponse } from "next/server";

import { ACCESS_COOKIE, ACCESS_MAX_AGE, accessGranted, hashCode } from "@/lib/access";

/**
 * Runs before every page. Lets in anyone holding the access cookie; sends everyone else
 * to /access. A link carrying ?code=… signs the visitor in on the spot (one tap for the
 * person you send it to), then drops the code from the address bar.
 */
export async function proxy(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const wanted = process.env.ACCESS_CODE;

  if (code && wanted && (await hashCode(code)) === (await hashCode(wanted))) {
    url.searchParams.delete("code");
    const response = NextResponse.redirect(url);
    response.cookies.set(ACCESS_COOKIE, await hashCode(wanted), {
      httpOnly: true,
      secure: url.protocol === "https:",
      sameSite: "lax",
      maxAge: ACCESS_MAX_AGE,
      path: "/",
    });
    return response;
  }

  if (await accessGranted(request.cookies.get(ACCESS_COOKIE)?.value)) {
    return NextResponse.next();
  }
  const access = new URL("/access", url);
  access.searchParams.set("next", url.pathname + url.search);
  return NextResponse.redirect(access);
}

export const config = {
  matcher: [
    /*
     * Everything except: the access page itself; pages with no Microburbs data that must
     * always open (unsubscribe links in emails, privacy); preview cards and icons (no data);
     * robots.txt; and Next.js internals.
     */
    "/((?!access|unsubscribe|privacy|robots\\.txt|opengraph-image|suburbs/[^/]+/opengraph-image|icon\\.svg|apple-icon\\.png|email-mark\\.png|_next/).*)",
  ],
};
