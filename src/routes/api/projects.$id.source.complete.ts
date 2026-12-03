import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { memberOf, notFound, UUID } from "@/server/http";
import { completeUpload, getProject } from "@/server/projects";

const input = z.object({
  parts: z.array(z.object({ partNumber: z.number().int().min(1), etag: z.string().min(1) })).min(1).max(10000),
});

// Joins the uploaded parts into the project's video.
export const Route = createFileRoute("/api/projects/$id/source/complete")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const user = await memberOf(request);
        if (user instanceof Response) return user;
        if (!UUID.test(params.id)) return notFound();
        if (!(await getProject(user.id, params.id))) return notFound();
        const parsed = input.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ error: "Give the uploaded parts" }, { status: 400 });
        const done = await completeUpload(user.id, params.id, parsed.data.parts);
        return done ? Response.json(done) : notFound();
      },
    },
  },
});
