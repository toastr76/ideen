export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = `Fehler ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch {
      // ignore
    }
    throw new HttpError(res.status, msg);
  }
  return (await res.json()) as T;
}

/** Netzwerkfehler (offline, DNS, abgebrochen) statt HTTP-Fehler. */
export const isNetworkError = (e: unknown) => !(e instanceof HttpError);
