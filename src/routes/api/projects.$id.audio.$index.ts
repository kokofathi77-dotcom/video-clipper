import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";
import { memberOf, notFound, UUID } from "@/server/http";
import { getProject } from "@/server/projects";
import { keys } from "@/server/storage";

/** OpenAI's limit on one transcription upload. */
const MAX_BYTES = 25 * 1024 * 1024;

// One chunk of the audio the page extracted from the video, as 16 kHz WAV.
export const Route = createFileRoute("/api/projects/$id/audio/$index")({
  server: {
    handlers: {
      PUT: async ({ request, params }) => {
        const user = await memberOf(request);
        if (user instanceof Response) return user;
        const index = Number(params.index);
        if (!UUID.test(params.id) || !Number.isInteger(index) || index < 0 || index > 1000) return notFound();
        const project = await getProject(user.id, params.id);
        if (!project) return notFound();
        const body = await request.arrayBuffer();
        if (!body.byteLength || body.byteLength > MAX_BYTES)
          return Response.json({ error: "Audio chunk too large" }, { status: 413 });
        await env.files.put(keys.audio(project.id, index), body, {
          httpMetadata: { contentType: "audio/wav" },
        });
        return Response.json({ index });
      },
    },
  },
});
