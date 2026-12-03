import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as clips from "@/server/clips";

export const getClipEditor = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ id: z.string().uuid() }).strict().parse(data))
  .handler(({ data, context: { user } }) => clips.getClipForEditing(user.id, data.id));

export const decideClip = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => clips.decideInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    if (!(await clips.decideClip(user.id, data))) throw new Error("No such clip");
    return { ok: true };
  });

export const saveClip = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => clips.saveClipInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const clip = await clips.saveClip(user.id, data);
    if (!clip) throw new Error("No such clip");
    return clip;
  });
