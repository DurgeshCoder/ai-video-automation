import { z } from "zod";

const Node = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1).max(20),
    detail: z.string().max(26),
    x: z.number().min(125).max(775),
    y: z.number().min(90).max(780),
    symbol: z.enum(["message", "model", "tool", "state", "check"]),
  })
  .strict();
const Step = z
  .object({
    from: z.string(),
    to: z.string(),
    start: z.number().nonnegative(),
    end: z.number().positive(),
    label: z.string().max(25),
    bend: z.number().min(-250).max(250).default(0),
    status: z.string().min(1).max(65),
  })
  .strict();
export const VisualStudySchema = z
  .object({
    title: z.string().min(1),
    brand: z.string().min(1).max(35),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    scenes: z
      .array(
        z
          .object({
            eyebrow: z.string().max(45),
            title: z.string().max(65),
            subtitle: z.string().max(100),
            duration: z.number().min(2).max(30),
            nodes: z.array(Node).min(2).max(6),
            steps: z.array(Step).min(1).max(8),
            footer: z.string().max(100),
          })
          .strict(),
      )
      .min(1)
      .max(8),
  })
  .strict()
  .superRefine((data, ctx) => {
    for (const [i, scene] of data.scenes.entries()) {
      const ids = new Set(scene.nodes.map((n) => n.id));
      if (ids.size !== scene.nodes.length)
        ctx.addIssue({
          code: "custom",
          path: ["scenes", i, "nodes"],
          message: "Duplicate node IDs",
        });
      let previousEnd = 0;
      for (const [j, step] of scene.steps.entries()) {
        if (
          !ids.has(step.from) ||
          !ids.has(step.to) ||
          step.from === step.to ||
          step.end <= step.start ||
          step.start < previousEnd ||
          step.end > scene.duration
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["scenes", i, "steps", j],
            message:
              "Invalid references or overlapping/out-of-bounds step timing",
          });
        }
        previousEnd = step.end;
      }
    }
  });
export type VisualStudy = z.infer<typeof VisualStudySchema>;
