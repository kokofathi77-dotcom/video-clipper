import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { campaignBriefs } from "@/server/campaigns";
import * as earnings from "@/server/earnings";
import * as posts from "@/server/posts";
import { ensureUser } from "@/server/users";

export const getPostsPage = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    await ensureUser(user);
    const [list, clips, campaigns] = await Promise.all([
      posts.listPosts(user.id),
      posts.clipChoices(user.id),
      campaignBriefs(user.id),
    ]);
    return { posts: list, clips, campaigns: campaigns.map(({ id, name }) => ({ id, name })) };
  });

export const createPost = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => posts.postInput.parse(data))
  .handler(({ data, context: { user } }) => posts.createPost(user.id, data));

export const updateViews = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => posts.viewsInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    if (!(await posts.updateViews(user.id, data))) throw new Error("No such post");
    return { ok: true };
  });

export const deletePost = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => posts.postIdInput.parse(data))
  .handler(({ data, context: { user } }) => posts.deletePost(user.id, data.id));

export const getEarnings = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    await ensureUser(user);
    const from = new Date(Date.now() - 125 * 86400000).toISOString().slice(0, 10);
    const [ledger, perDay] = await Promise.all([
      earnings.ledger(user.id),
      earnings.postsPerDay(user.id, from),
    ]);
    return { ledger, perDay };
  });
