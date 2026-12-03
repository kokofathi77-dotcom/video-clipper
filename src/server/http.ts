import { getEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";

/** The signed-in member, or the response to send instead. */
export async function memberOf(request: Request) {
  const user = await getEveryAppUser(request, env);
  return user ?? Response.json({ error: "Sign in through the Gateway" }, { status: 401 });
}

export const notFound = () => Response.json({ error: "Not found" }, { status: 404 });
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Streams an R2 object, honouring a Range header. */
export function objectResponse(object: R2ObjectBody, ranged: boolean, extra: Record<string, string> = {}) {
  const headers = new Headers(extra);
  object.writeHttpMetadata(headers);
  headers.set("accept-ranges", "bytes");
  headers.set("x-content-type-options", "nosniff");
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "private, no-store");
  const range = object.range as { offset?: number; length?: number; suffix?: number } | undefined;
  if (ranged && range && (range.offset !== undefined || range.suffix !== undefined)) {
    const length = range.suffix ?? range.length ?? object.size - (range.offset ?? 0);
    const offset = range.suffix !== undefined ? object.size - range.suffix : (range.offset ?? 0);
    headers.set("content-range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set("content-length", String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("content-length", String(object.size));
  return new Response(object.body, { headers });
}
