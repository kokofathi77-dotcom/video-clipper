import { env } from "cloudflare:workers";

// Where each file of a project lives in the bucket.
export const keys = {
  source: (projectId: string) => `projects/${projectId}/source`,
  audio: (projectId: string, index: number) =>
    `projects/${projectId}/audio/${index}.wav`,
  transcript: (projectId: string, index: number) =>
    `projects/${projectId}/transcript/${index}.json`,
  export: (projectId: string, clipId: string) =>
    `projects/${projectId}/exports/${clipId}`,
  projectPrefix: (projectId: string) => `projects/${projectId}/`,
};

/** Removes every file under a project: source, audio, transcripts and exports. */
export async function deleteProjectFiles(projectId: string) {
  const prefix = keys.projectPrefix(projectId);
  let cursor: string | undefined;
  do {
    const page = await env.files.list({ prefix, cursor });
    if (page.objects.length)
      await env.files.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}
