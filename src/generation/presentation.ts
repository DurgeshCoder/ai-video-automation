import { GenerationError, type Draft } from "./contracts";

const hindi = /\p{Script=Devanagari}/u;
const speechOnly = new Set([
  "narration",
  "cue",
  "pointCues",
  "rowCues",
  "lineCues",
  "captionWords",
  "id",
  "from",
  "to",
  "code",
]);

// New generated drafts only. Historical/user-authored inputs retain compatibility.
export function validatePresentation(draft: Draft) {
  const issues: string[] = [];
  const inspect = (value: unknown, path: string) => {
    if (typeof value === "string" && hindi.test(value))
      issues.push(`${path}: use English display text, not Devanagari`);
    else if (Array.isArray(value))
      value.forEach((v, i) => inspect(v, `${path}.${i}`));
    else if (value && typeof value === "object")
      Object.entries(value).forEach(([k, v]) => {
        if (!speechOnly.has(k)) inspect(v, `${path}.${k}`);
      });
  };
  draft.storyboard.scenes.forEach((scene, i) => {
    inspect(scene, `scenes.${i}`);
    if (hindi.test(scene.narration) && !scene.captionWords)
      issues.push(
        `scenes.${i}.captionWords: provide Roman Hinglish tokens matching narration words`,
      );
    if ((scene.type === "title" || scene.type === "outro") && !scene.hero)
      issues.push(
        `scenes.${i}.hero: supply a topic-relevant visual; do not leave hook/outro empty`,
      );
  });
  if (issues.length)
    throw new GenerationError(
      "invalid_content",
      "Generated display language or visual plan needs correction.",
      false,
      0,
      issues.slice(0, 10).join("; "),
    );
  return draft;
}
