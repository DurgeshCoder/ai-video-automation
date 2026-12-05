import { validateResources } from "../integrations/accounts";
import { Router } from "express";
import { db } from "../runtime";
import { JobId, type JobRequest } from "../contracts";
import { BrandSchema, ChannelSchema } from "../../domain/brands";
import { VideoConfigSchema } from "../../domain/config";
export const brandsRouter = Router();
brandsRouter.get("/brands", async (_req, res) => {
  res.json({
    items: await db.brandProfile.findMany({ orderBy: { createdAt: "asc" } }),
  });
});
brandsRouter.post("/brands", async (req, res) => {
  res
    .status(201)
    .json(await db.brandProfile.create({ data: BrandSchema.parse(req.body) }));
});
brandsRouter.put("/brands/:id", async (req, res) => {
  const id = JobId.parse(req.params.id);
  const data = BrandSchema.parse(req.body);
  if (!(await db.brandProfile.findUnique({ where: { id } }))) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json(await db.brandProfile.update({ where: { id }, data }));
});
brandsRouter.get("/channels", async (_req, res) => {
  res.json({
    items: await db.youtubeChannel.findMany({ orderBy: { createdAt: "asc" } }),
  });
});
brandsRouter.post("/channels", async (req, res) => {
  try {
    res
      .status(201)
      .json(
        await db.youtubeChannel.create({ data: ChannelSchema.parse(req.body) }),
      );
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      res.status(409).json({ error: "channel_already_saved" });
      return;
    }
    throw e;
  }
});
brandsRouter.put("/channels/:id", async (req, res) => {
  const id = JobId.parse(req.params.id),
    data = ChannelSchema.parse(req.body);
  if (!(await db.youtubeChannel.findUnique({ where: { id } }))) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  try {
    res.json(await db.youtubeChannel.update({ where: { id }, data }));
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      res.status(409).json({ error: "channel_already_saved" });
      return;
    }
    throw e;
  }
});
export class SelectionError extends Error {}
export async function resolveSelection(
  input: JobRequest,
  previous?: JobRequest,
): Promise<JobRequest> {
  const request = { ...input };
  try {
    await validateResources(request, previous);
  } catch (e) {
    throw new SelectionError((e as Error).message);
  }
  delete request.selection;
  const selection: NonNullable<JobRequest["selection"]> = {};
  if (request.brandId) {
    if (previous?.brandId === request.brandId && previous.selection?.brand) {
      request.config = previous.config;
      request.generation = {
        ...request.generation,
        channel: previous.generation.channel,
      };
      selection.brand = previous.selection.brand;
    } else {
      const brand = await db.brandProfile.findUnique({
        where: { id: request.brandId },
      });
      if (!brand || brand.archived)
        throw new SelectionError("brand_unavailable");
      request.config = VideoConfigSchema.parse(brand.config);
      request.generation = {
        ...request.generation,
        channel: request.config.brand.channelName ?? request.generation.channel,
      };
      selection.brand = { id: brand.id, name: brand.name };
    }
  }
  if (request.youtubeChannelId) {
    if (
      previous?.youtubeChannelId === request.youtubeChannelId &&
      previous.selection?.channel
    )
      selection.channel = previous.selection.channel;
    else {
      const channel = await db.youtubeChannel.findUnique({
        where: { id: request.youtubeChannelId },
      });
      if (!channel || channel.archived)
        throw new SelectionError("channel_unavailable");
      selection.channel = {
        id: channel.id,
        name: channel.name,
        identifier: channel.identifier,
      };
    }
  }
  if (selection.brand || selection.channel) request.selection = selection;
  return request;
}
