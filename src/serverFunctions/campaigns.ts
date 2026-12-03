import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as campaigns from "@/server/campaigns";
import * as earnings from "@/server/earnings";
import { ensureUser } from "@/server/users";

const idInput = z.object({ id: z.string().uuid() }).strict();

export const getCampaigns = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context: { user } }) => {
    await ensureUser(user);
    return campaigns.listCampaigns(user.id);
  });

export const getCampaignPage = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(({ data, context: { user } }) => campaigns.getCampaign(user.id, data.id));

export const createCampaign = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => campaigns.campaignInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    await ensureUser(user);
    return campaigns.createCampaign(user.id, data);
  });

export const updateCampaign = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => campaigns.updateCampaignInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    if (!(await campaigns.updateCampaign(user.id, data))) throw new Error("No such campaign");
    return { ok: true };
  });

export const deleteCampaign = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(({ data, context: { user } }) => campaigns.deleteCampaign(user.id, data.id));

export const createPayout = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => earnings.payoutInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    const payout = await earnings.createPayout(user.id, data);
    if (!payout) throw new Error("No such campaign");
    return payout;
  });

export const setPayoutState = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => earnings.payoutStateInput.parse(data))
  .handler(async ({ data, context: { user } }) => {
    if (!(await earnings.setPayoutState(user.id, data))) throw new Error("No such payout");
    return { ok: true };
  });

export const deletePayout = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => earnings.payoutIdInput.parse(data))
  .handler(({ data, context: { user } }) => earnings.deletePayout(user.id, data.id));
