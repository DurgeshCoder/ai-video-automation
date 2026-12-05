import { Router } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "../runtime";
import { seal, unseal } from "./secrets";
import { JobId, type JobRequest } from "../contracts";
const Create = z.strictObject({
  provider: z.enum(["openai", "elevenlabs"]),
  name: z.string().trim().min(1).max(80),
  apiKey: z.string().trim().min(10).max(512),
});
const publicFields = {
  id: true,
  name: true,
  provider: true,
  archived: true,
  createdAt: true,
} as const;
export const accountsRouter = Router();
accountsRouter.get("/provider-accounts", async (_req, res) => {
  res.json({
    items: await db.providerAccount.findMany({
      select: publicFields,
      orderBy: { createdAt: "asc" },
    }),
  });
});
accountsRouter.post("/provider-accounts", async (req, res) => {
  const input = Create.parse(req.body),
    id = randomUUID();
  const row = await db.providerAccount.create({
    data: {
      id,
      name: input.name,
      provider: input.provider,
      secret: seal(input.apiKey, "provider:" + id),
    },
    select: publicFields,
  });
  res.status(201).json(row);
});
accountsRouter.patch("/provider-accounts/:id", async (req, res) => {
  const id = JobId.parse(req.params.id);
  const data = z
    .strictObject({
      name: z.string().trim().min(1).max(80).optional(),
      archived: z.boolean().optional(),
    })
    .parse(req.body);
  if (!(await db.providerAccount.findUnique({ where: { id } }))) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  res.json(
    await db.providerAccount.update({
      where: { id },
      data,
      select: publicFields,
    }),
  );
});
export async function accountKey(
  provider: "openai" | "elevenlabs",
  id?: string,
) {
  if (!id)
    return (
      process.env[
        provider === "openai" ? "OPENAI_API_KEY" : "ELEVENLABS_API_KEY"
      ] ?? ""
    );
  const row = await db.providerAccount.findUnique({ where: { id } });
  if (!row || row.provider !== provider)
    throw new Error("provider_account_unavailable");
  return unseal(row.secret, "provider:" + row.id);
}
export async function validateResources(
  request: JobRequest,
  previous?: JobRequest,
) {
  for (const [provider, id, old] of [
    ["openai", request.openaiAccountId, previous?.openaiAccountId],
    ["elevenlabs", request.elevenlabsAccountId, previous?.elevenlabsAccountId],
  ] as const) {
    if (!id || id === old) continue;
    const row = await db.providerAccount.findUnique({ where: { id } });
    if (!row || row.provider !== provider || row.archived)
      throw new Error("provider_account_unavailable");
  }
  if (request.music && request.music.assetId !== previous?.music?.assetId) {
    const asset = await db.mediaAsset.findUnique({
      where: { id: request.music.assetId },
    });
    if (!asset || asset.kind !== "music" || asset.archived)
      throw new Error("music_unavailable");
  }
}
