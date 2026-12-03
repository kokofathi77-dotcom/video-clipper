import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { memberOf, notFound, objectResponse, UUID } from "@/server/http";
import { getProject } from "@/server/projects";
import { keys } from "@/server/storage";

// The project's video, for the editor's player. Owner only.
export const Route = createFileRoute("/api/projects/$id/source")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const user = await memberOf(request);
        if (user instanceof Response) return user;
        if (!UUID.test(params.id)) return notFound();
        const project = await getProject(user.id, params.id);
        if (!project?.sourceReady) return notFound();
        const object = request.headers.has("range")
          ? await env.files.get(keys.source(project.id), { range: request.headers })
          : await env.files.get(keys.source(project.id));
        if (!object || !("body" in object)) return notFound();
        return objectResponse(object as R2ObjectBody, request.headers.has("range"));
      },
    },
  },
});
