import { createFileRoute } from "@tanstack/react-router";
import { getExport, ownClip, storeExport } from "@/server/clips";
import { memberOf, notFound, objectResponse, UUID } from "@/server/http";

const MAX_BYTES = 500 * 1024 * 1024;
const TYPES = ["video/mp4", "video/webm"];

// The clip's rendered vertical video: the editor uploads it, anyone of the owner's downloads it.
export const Route = createFileRoute("/api/clips/$id/export")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const user = await memberOf(request);
        if (user instanceof Response) return user;
        if (!UUID.test(params.id)) return notFound();
        const found = await getExport(user.id, params.id);
        if (!found) return notFound();
        const extension = found.clip.exportType === "video/webm" ? "webm" : "mp4";
        const name = found.clip.headline.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "clip";
        return objectResponse(found.object, false, {
          "content-disposition": `attachment; filename="${name}.${extension}"`,
        });
      },
      PUT: async ({ request, params }) => {
        const user = await memberOf(request);
        if (user instanceof Response) return user;
        if (!UUID.test(params.id)) return notFound();
        if (!(await ownClip(user.id, params.id))) return notFound();
        const type = (request.headers.get("content-type") ?? "").split(";")[0]!.trim();
        if (!TYPES.includes(type)) return Response.json({ error: "Upload a video" }, { status: 415 });
        const body = await request.arrayBuffer();
        if (!body.byteLength || body.byteLength > MAX_BYTES)
          return Response.json({ error: "File too large" }, { status: 413 });
        const stored = await storeExport(user.id, params.id, body, type);
        return stored ? Response.json(stored) : notFound();
      },
    },
  },
});

