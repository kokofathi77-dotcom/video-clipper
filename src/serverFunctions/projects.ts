import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import * as analysis from "@/server/analysis";
import { campaignBriefs } from "@/server/campaigns";
import { listClips } from "@/server/clips";
import * as projects from "@/server/projects";
import { ensureUser } from "@/server/users";

export const getProjects = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    await ensureUser(user);
    const [list, briefs] = await Promise.all([
      projects.listProjects(user.id),
      campaignBriefs(user.id),
    ]);
    return { projects: list, campaigns: briefs };
  });

export const getProjectPage = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const project = await projects.getProject(user.id, data.id);
    if (!project) return null;
    const [clips, briefs] = await Promise.all([
      listClips(user.id, project.id),
      campaignBriefs(user.id),
    ]);
    const { uploadId: _upload, ...shown } = project;
    return { project: shown, clips, campaigns: briefs };
  });

export const createProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.createProjectInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await ensureUser(user);
    return projects.createProject(user.id, data);
  });

export const updateProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.updateProjectInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const project = await projects.updateProject(user.id, data);
    if (!project) throw new Error("No such project");
    return { id: project.id };
  });

export const deleteProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(({ data, context: { user } }) =>
    projects.deleteProject(user.id, data.id),
  );

export const startAnalysis = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const result = await analysis.startAnalysis(user.id, data.id);
    if (!result) throw new Error("No such project");
    return result;
  });

export const transcribeNext = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const result = await analysis.transcribeNext(user.id, data.id);
    if (!result) throw new Error("No such project");
    return result;
  });

export const findMoments = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const result = await analysis.findMoments(user.id, data.id);
    if (!result) throw new Error("No such project");
    return result;
  });

export const setAudio = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.setAudioInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await projects.setAudio(user.id, data.id, data.chunks, data.durationSec ?? null);
    return { ok: true };
  });
