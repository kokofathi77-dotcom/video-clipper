import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { memberOf, notFound, UUID } from "@/server/http";
import { getProject } from "@/server/projects";
import { keys } from "@/server/storage";

// One part of the video upload, numbered from 1.
export const Route = createFileRoute("/api/projects/$id/source/part/$part")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const user = await memberOf(request);
        if (user instanceof Response) return user;
        const part = Number(params.part);
        if (!UUID.test(params.id) || !Number.isInteger(part) || part < 1 || part > 10000) return notFound();
        const project = await getProject(user.id, params.id);
        if (!project?.uploadId) return notFound();
        const body = await request.arrayBuffer();
        if (!body.byteLength) return Response.json({ error: "Empty part" }, { status: 400 });
        const uploaded = await env.files
          .resumeMultipartUpload(keys.source(project.id), project.uploadId)
          .uploadPart(part, body);
        return Response.json(uploaded);
      },
    },
  },
});
