export function fitContent(availableHeight: number, contentHeight: number) {
  if (
    !Number.isFinite(availableHeight) ||
    !Number.isFinite(contentHeight) ||
    availableHeight <= 0 ||
    contentHeight <= 0
  )
    throw new Error("Cannot measure template layout");
  const scale = Math.min(1, availableHeight / contentHeight);
  if (scale < 0.8)
    throw new Error(
      "Template content exceeds readable layout bounds; shorten the text or use fewer items.",
    );
  return scale;
}
