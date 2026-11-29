/** A stretch of text, and whether it is a numeral (set in the mono face) or words (the text face). */
type FigureRun = { text: string; figure: boolean };

/** A numeral and what joins it to the next one: "224 / 350", "23:41", "29.11.26", "34 86". */
const NUMERAL = /\d(?:[\d.,:/ ]*\d)?/g;

/**
 * Splits `text` into runs so the mono face sets the numerals only (DESIGN.md → The Numerals-Only Mono Rule):
 * "224 / 350 XP" → "224 / 350" (figure), " XP" (words). This module doesn't import react-native, so it runs under Node.
 */
export function figureRuns(text: string): FigureRun[] {
  const runs: FigureRun[] = [];
  let at = 0;
  for (const match of text.matchAll(NUMERAL)) {
    if (match.index > at) runs.push({ text: text.slice(at, match.index), figure: false });
    runs.push({ text: match[0], figure: true });
    at = match.index + match[0].length;
  }
  if (at < text.length) runs.push({ text: text.slice(at), figure: false });
  return runs;
}
