import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  createSessionToken,
  verifyPassword,
} from "@/lib/auth";

/**
 * Akzeptiert JSON (fetch aus dem Lock-Screen) und klassische Formular-POSTs
 * (Fallback, falls JavaScript noch nicht geladen/hydriert ist).
 */
export async function POST(request: Request) {
  const isForm = !(request.headers.get("content-type") ?? "").includes("application/json");
  // Relativer Location-Header: request.url kann die Bind-Adresse (z. B. 0.0.0.0) enthalten.
  const redirectTo = (path: string) =>
    new NextResponse(null, { status: 303, headers: { Location: path } });

  if (!process.env.APP_PASSWORD) {
    return isForm
      ? redirectTo("/?login=config")
      : Response.json({ error: "APP_PASSWORD ist nicht konfiguriert." }, { status: 500 });
  }

  let password = "";
  try {
    if (isForm) {
      const value = (await request.formData()).get("password");
      if (typeof value === "string") password = value;
    } else {
      const body = (await request.json()) as { password?: unknown };
      if (typeof body.password === "string") password = body.password;
    }
  } catch {
    return isForm
      ? redirectTo("/?login=failed")
      : Response.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const role = verifyPassword(password);
  if (!role) {
    // Brute-Force bremsen
    await new Promise((r) => setTimeout(r, 600));
    return isForm
      ? redirectTo("/?login=failed")
      : Response.json({ error: "Falsches Passwort" }, { status: 401 });
  }

  const res = isForm ? redirectTo("/") : NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionToken(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
