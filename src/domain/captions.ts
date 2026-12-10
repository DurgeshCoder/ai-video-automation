export const spokenTokens = (text: string) => text.trim().split(/\s+/u);
const normalized = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");

// Display-only transliteration. Preserve original speech text and timestamps for
// pronunciation, cue matching and audio cache identity.
export function captionDisplayWords(
  narration: string,
  display: string[] | undefined,
  aligned?: { text: string; start: number; end: number }[],
) {
  if (!display) return aligned?.map((w) => w.text) ?? spokenTokens(narration);
  const source = spokenTokens(narration);
  if (display.length !== source.length)
    throw Error("Caption tokens must match narration word count");
  if (!aligned) return display;
  if (
    aligned.length !== source.length ||
    aligned.some((w, i) => normalized(w.text) !== normalized(source[i]))
  )
    throw Error(
      "Caption words do not match speech alignment; review tokenization before rendering",
    );
  return display;
}
