// Comments can be formatted (bold, italic, underline, bullet and numbered lists). They are stored as a
// tiny subset of HTML: only the tags below, never with attributes. Anything else is dropped as it is
// cleaned, so a stored comment can be shown as HTML safely. Comments from before formatting existed are
// plain text and are shown with their line breaks.

const TAGS: Record<string, string> = {
  b: "b",
  strong: "b",
  i: "i",
  em: "i",
  u: "u",
  ul: "ul",
  ol: "ol",
  li: "li",
  br: "br",
  div: "div",
  p: "div",
};

/** Max characters of text (not counting formatting) in one comment. */
export const COMMENT_MAX = 500;

function escapeText(s: string): string {
  return s
    .replace(/&(?!(?:#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Returns safe HTML containing only the allowed formatting tags (no attributes). */
export function sanitizeRich(input: string | null | undefined): string {
  if (!input) return "";
  if (!/<[a-z!/]/i.test(input)) return escapeText(input).replace(/\r?\n/g, "<br>");
  let out = "";
  const cleaned = input.replace(/<(script|style|template|textarea|title)\b[\s\S]*?<\/\1\s*>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  for (const part of cleaned.split(/(<[^>]*>)/)) {
    if (!part) continue;
    if (part.startsWith("<") && part.endsWith(">")) {
      const m = /^<\s*(\/?)\s*([a-z][a-z0-9]*)/i.exec(part);
      const tag = m ? TAGS[m[2].toLowerCase()] : undefined;
      if (!tag) continue;
      if (tag === "br") out += m![1] ? "" : "<br>";
      else out += m![1] ? `</${tag}>` : `<${tag}>`;
    } else {
      out += escapeText(part);
    }
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** The words of a comment without formatting (list items on their own lines). */
export function richToText(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeRich(html)
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<br\s*\/?>|<\/(div|p|li|ul|ol)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (all, e: string) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
        return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
      }
      return ENTITIES[e.toLowerCase()] ?? all;
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** One line of plain text, for short previews. */
export function richPreview(html: string | null | undefined): string {
  return richToText(html)
    .split("\n")
    .map((line) => line.replace(/^\s*•\s*/, "").trim())
    .filter(Boolean)
    .join(" · ");
}

/**
 * Cleans a comment for saving. Returns null for an empty comment and throws (with `label` in the
 * message) when it is too long.
 */
export function cleanComment(input: unknown, label = "Comment"): string | null {
  if (typeof input !== "string") return null;
  const html = sanitizeRich(input.trim());
  const text = richToText(html);
  if (!text.trim()) return null;
  if (text.length > COMMENT_MAX || html.length > COMMENT_MAX * 8) throw new RangeError(`${label} is too long (max ${COMMENT_MAX} characters)`);
  return html;
}
