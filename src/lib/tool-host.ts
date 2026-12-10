/**
 * The host the tool-catalog pages live on (owner, 26 Nov 2026: "move our tool calls ... it is conflicting with
 * our glyphcall for search engines", and 30 Nov 2026: the catalogue moves to www.glyphtools.com).
 *
 * The pages themselves already move with the `TOOL_PAGES_ORIGIN` variable (lib/tool-page-split.ts): only
 * browsers' GETs of the human pages follow it, and every machine route stays on every host. This constant is
 * for the copy that has to *name* the host in a sentence - a contact link in a guide, the receipt page, the
 * indexing-test host - so those sentences move with the same switch instead of being edited by hand.
 *
 * It is read from the environment at request time by the callers, and defaults to today's host so a build
 * without the variable behaves exactly as before.
 */
export const DEFAULT_TOOL_HOST = "tools.funwords.eu";

/** The host of the tool-catalog pages from the environment, or the current one. */
export function toolHost(env: { TOOL_PAGES_ORIGIN?: string } | undefined): string {
  const raw = env?.TOOL_PAGES_ORIGIN?.trim();
  if (!raw) return DEFAULT_TOOL_HOST;
  try { return new URL(raw).hostname || DEFAULT_TOOL_HOST; } catch { return DEFAULT_TOOL_HOST; }
}

/** The origin of the tool-catalog pages, for links. */
export function toolOrigin(env: { TOOL_PAGES_ORIGIN?: string } | undefined): string {
  return `https://${toolHost(env)}`;
}
