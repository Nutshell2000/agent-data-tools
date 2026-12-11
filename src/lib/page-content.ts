import { Parser } from "htmlparser2";
import { HttpError } from "./env";
import { fencedCode } from "./markdown";
import { readSourceMetadata } from "./page-metadata";
type Node = {
  tag: string;
  attrs: Record<string, string>;
  children: (Node | string)[];
  omitPermalink?: true;
};
const skip = new Set([
  "head",
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "iframe",
  "nav",
  "footer",
  "aside",
  "form",
  "button",
  "select",
]);
const block = new Set([
  "p",
  "div",
  "section",
  "article",
  "main",
  "header",
  "blockquote",
  "ul",
  "ol",
  "dl",
  "dt",
  "dd",
  "figure",
  "figcaption",
]);
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
// Site chrome that sits inside <main>/<article> and is not part of the reading (11 Dec 2026): Wikipedia's article opened
// with about 200 links to other-language editions, which filled the link list before any link of the article. Matched
// by ARIA role and by MediaWiki's own class names only, so an author's content class is never guessed at.
const CHROME_ROLES = new Set(["navigation", "search", "menu", "menubar"]);
const CHROME_CLASS = /(?:^|\s)(?:mw-editsection|mw-jump-link|mw-portlet-lang|mw-interlanguage-selector|interlanguage-link|vector-menu|vector-dropdown|navbox|mw-indicators)(?:$|\s)/;
const isChrome = (n: Node) => CHROME_ROLES.has(n.attrs.role) || CHROME_CLASS.test(n.attrs.class ?? "");
const concealed = (n: Node) =>
  "hidden" in n.attrs ||
  n.attrs["aria-hidden"] === "true" ||
  /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(n.attrs.style ?? "") ||
  /(?:^|\s)cookie[-_](?:banner|notice|consent)(?:$|\s)/i.test(
    n.attrs.class ?? "",
  ) ||
  isChrome(n);
const hidden = (n: Node) => n.omitPermalink || skip.has(n.tag) || concealed(n);
const imageAlt = (n: Node) => n.attrs.alt === undefined ? null : squash(n.attrs.alt);
const imageLabel = (n: Node) => { const alt=imageAlt(n); return alt ? `[Image alt text: ${alt}]` : ""; };
const raw = (n: Node, includeImageAlt = false, notation = false, literal = false): string => {
  if (includeImageAlt && n.tag === "img") return imageLabel(n);
  const inLiteral = literal || n.tag === "pre" || n.tag === "code";
  const text = n.children.map(c=>typeof c === "string" ? c : hidden(c) ? "" : raw(c,includeImageAlt,notation,inLiteral)).join("");
  return notation && !inLiteral && (n.tag === "sup" || n.tag === "sub") && text.trim()
    ? `${n.tag === "sup" ? "^" : "_"}{${text}}` : text;
};
const longestTicks = (s: string) => {
  let longest = 0;
  for (const m of s.matchAll(/`+/g)) longest = Math.max(longest, m[0].length);
  return longest;
};
const escape = (s: string) => s.replace(/[\\`*_[\]<>|~]/g, "\\$&");
/** A heading's visible text as a caller would retype it: case and whitespace differences do not change the section. */
const headingKey = (s: string) => squash(s).toLowerCase();

/** Elements whose HTML id can scope a reading, in the order callers usually want them (headings, then containers). */
const SECTION_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "main", "div"]);
/**
 * The HTML id a section input names. Callers are told to send an id, but agents often paste the fragment as a docs link
 * shows it ("#pricing") or the whole documentation URL that ends in one; both name the same element. A bare "#" or a
 * fragment-less URL names nothing, so it is kept verbatim and fails like any other unknown id.
 */
function sectionName(input: string): string {
  const value = input.trim();
  let fragment: string | undefined;
  if (value.startsWith("#")) fragment = value.slice(1);
  else {
    try {
      const url = new URL(value);
      if (/^https?:$/.test(url.protocol) && url.hash.length > 1) fragment = url.hash.slice(1);
    } catch { /* an ordinary id, not a URL */ }
  }
  if (fragment === undefined) return value;
  let decoded: string;
  try { decoded = decodeURIComponent(fragment); } catch { decoded = fragment; }
  const clean = decoded.trim();
  return clean && !/[\u0000-\u001f\u007f]/.test(clean) ? clean : value;
}

/** The page's selectable ids, headings first, so a refused caller can retry with a real one in the same answer. */
function sectionIndex(primary: Node[]) {
  const rows: { id: string; title: string | null; kind: "heading" | "container" }[] = [];
  const seen = new Set<string>();
  for (const headingsFirst of [true, false]) {
    for (const n of primary) {
      const id = n.attrs.id;
      if (!id || seen.has(id) || !SECTION_TAGS.has(n.tag) || /^h[1-6]$/.test(n.tag) !== headingsFirst) continue;
      seen.add(id);
      rows.push({ id, title: headingsFirst ? squash(raw(n, false, true)).slice(0, 200) || null : null, kind: headingsFirst ? "heading" : "container" });
      if (rows.length === 30) return rows;
    }
  }
  return rows;
}

/** A miss names the ids the page does offer (bounded), so the next call can succeed instead of guessing again. */
function sectionNotFound(requested: string, sections: ReturnType<typeof sectionIndex>): string {
  const asked = requested.length > 80 ? `${requested.slice(0, 80)}…` : requested;
  if (!sections.length) return `Section ID "${asked}" was not found: the visible primary content has no selectable IDs. Call without section to read the whole page; nothing was charged.`;
  const list = sections.slice(0, 15).map((s) => (s.id.length > 60 ? `${s.id.slice(0, 60)}…` : s.id)).join(", ");
  return `Section ID "${asked}" was not found in the visible primary content. IDs this page offers: ${list}${sections.length > 15 ? `, and more in the "sections" list` : ""}. Send one of those IDs or a heading's visible text, or call without section to read the whole page; nothing was charged.`;
}

export const MAX_ELEMENTS = 60_000;
/** Inert, bounded HTML parsing. No scripts, layout or external subrequests. */
export function pageContent(html: string, base: string, maxChars: number, sectionId?: string) {
  const root: Node = { tag: "root", attrs: {}, children: [] },
    stack = [root],
    all: Node[] = [];
  const parents = new Map<Node, Node>();
  let count = 0;
  new Parser(
    {
      onopentag(tag, attrs) {
        // 60,000 elements since 1.111.1 (11 Nov 2026): the limit was 20,000 from the free plan's 10 ms of CPU, and five real
        // pages were refused by it in a week. Input is capped at 2 MB; the largest pages measured (Wikipedia's longest
        // articles, 15,700 elements) take about 0.2 s here, and the paid plan allows 30 s.
        if (++count > MAX_ELEMENTS || stack.length > 128)
          throw new HttpError(
            422,
            "HTML complexity limit exceeded",
            "EXTRACTION_COMPLEXITY",
          );
        const n: Node = { tag, attrs, children: [] };
        parents.set(n, stack[stack.length - 1]);
        stack[stack.length - 1].children.push(n);
        stack.push(n);
        all.push(n);
      },
      ontext(s) {
        stack[stack.length - 1].children.push(s);
      },
      onclosetag() {
        if (stack.length > 1) stack.pop();
      },
    },
    { decodeEntities: true },
  ).end(html);
  const resolveHttpUrl = (v: string | undefined, relativeTo: string) => {
    if (v === undefined || v.length > 4096) return null;
    try {
      const u = new URL(v, relativeTo);
      return /^https?:$/.test(u.protocol) && !u.username && !u.password
        ? u.href
        : null;
    } catch {
      return null;
    }
  };
  // Template and foreign-content descendants do not define this document's base.
  const findBase = (n: Node): Node | undefined => {
    if (["template", "svg", "math", "iframe", "noscript"].includes(n.tag)) return;
    if (n.tag === "base" && "href" in n.attrs) return n;
    for (const child of n.children) if (typeof child !== "string") {
      const found = findBase(child);
      if (found) return found;
    }
  };
  const declaredBase = findBase(root);
  const resolvedBase = declaredBase ? resolveHttpUrl(declaredBase.attrs.href, base) : null;
  const linkBaseUrl = resolvedBase ?? base;
  const baseWarnings = declaredBase ? [resolvedBase ? "document_base_applied" : "document_base_ignored"] : [];
  const safeUrl = (v?: string) => v ? resolveHttpUrl(v, linkBaseUrl) : null;
  // Known documentation permalink affordances are not article content. Require a
  // marker-only link, a same-document destination and an exact ancestor target.
  // Literal pre/code content and ordinary references keep their source text.
  const documentUrl = new URL(base); documentUrl.hash = "";
  for (const n of all) {
    if(n.tag !== "a" || !/(?:^|\s)(?:pilcrow|headerlink|permalink)(?:$|\s)/.test(n.attrs.class ?? "") || !/^[¶#]$/.test(squash(raw(n)))) continue;
    const href = safeUrl(n.attrs.href);
    if(!href) continue;
    const destination=new URL(href),fragment=destination.hash.slice(1); destination.hash="";
    if(!fragment || destination.href!==documentUrl.href) continue;
    let target:string; try{target=decodeURIComponent(fragment);}catch{continue;}
    let matched=false,literal=false;
    for(let ancestor=parents.get(n);ancestor;ancestor=parents.get(ancestor)) {
      if(ancestor.tag==="pre" || ancestor.tag==="code") literal=true;
      if(ancestor.attrs.id===target) matched=true;
    }
    if(matched && !literal) n.omitPermalink=true;
  }
  const visible: Node[] = [];
  const scan = (n: Node) => {
    if (hidden(n)) return;
    visible.push(n);
    for (const c of n.children) if (typeof c !== "string") { parents.set(c,n); scan(c); }
  };
  scan(root);
  const titleNode = all.find((n) => n.tag === "title");
  const title = titleNode ? squash(raw(titleNode)).slice(0, 1000) : null;
  // Bot checks answered with 200 were sold as the page (nature.com, 11 Dec 2026: title "Client Challenge", one line
  // saying a part of the site could not load). A title that only a check page uses, on a page with almost no text, is
  // refused even without Cloudflare's markers.
  if (
    (/just a moment|attention required|access denied/i.test(title ?? "") &&
      all.some((n) =>
        /challenge-running|cf-chl|challenge-platform/i.test(
          [n.attrs.id, n.attrs.src, n.attrs.class].join(" "),
        ),
      )) ||
    (/^(?:client challenge|just a moment\W*|attention required!.*|are you a robot\??|pardon our interruption\W*|verify(?:ing)? (?:that )?you are (?:a )?human\W*|security check\W*|access denied\W*)$/i.test(title ?? "") &&
      squash(raw(root)).length < 800)
  )
    throw new HttpError(
      422,
      "Source returned a browser challenge; static content is unavailable",
      "EXTRACTION_BLOCKED",
    );
  const semantic = visible.filter(
    (n) => n.tag === "main" || n.tag === "article" || n.attrs.role === "main",
  );
  // Bound repeated subtree reads on adversarially nested landmarks.
  const candidates = semantic
    .slice(0, 8)
    .map((n) => ({ n, length: squash(raw(n,true)).length }))
    .filter((v) => v.length > 0);
  candidates.sort(
    (a, b) =>
      Number(b.n.tag === "main" || b.n.attrs.role === "main") -
        Number(a.n.tag === "main" || a.n.attrs.role === "main") ||
      b.length - a.length,
  );
  const selected =
    candidates[0]?.n ?? visible.find((n) => n.tag === "body") ?? root;
  let renderRoot = selected;
  let scopedPermalinkOmitted = false;
  let section: { id: string; title: string | null; kind: "heading" | "container"; headingLevel: number | null } | null = null;
  let matchedByHeading = false;
  let matchedByHeadingWord = false;
  let genericSection = false;
  if (sectionId !== undefined) {
    const primary: Node[] = [];
    const collect = (n: Node) => { if (hidden(n)) return; primary.push(n); for(const c of n.children) if(typeof c !== "string") collect(c); };
    collect(selected);
    const requested = sectionName(sectionId);
    const matches = primary.filter(n => n.attrs.id === requested);
    let match: Node;
    if (matches.length === 1) match = matches[0];
    else if (matches.length > 1) throw new HttpError(422, "Section ID is ambiguous in visible primary content", "EXTRACTION_SECTION_AMBIGUOUS");
    else {
      // A caller who retypes the heading they see ("Retry policy") instead of its id ("retry-policy") names one section
      // too, as long as that visible text identifies exactly one heading; the answer says which id it resolved to.
      const byHeading = primary.filter(n => /^h[1-6]$/.test(n.tag) && headingKey(raw(n)) === headingKey(requested));
      if (byHeading.length === 1) { match = byHeading[0]; matchedByHeading = true; }
      else if (byHeading.length > 1) {
        const ids = byHeading.map(n => n.attrs.id).filter((id): id is string => Boolean(id)).slice(0, 10);
        throw new HttpError(422, `Section "${requested.length > 80 ? `${requested.slice(0, 80)}…` : requested}" matches ${byHeading.length} headings in the visible primary content${ids.length ? `; send one of their IDs instead: ${ids.join(", ")}` : ""}; nothing was charged.`, "EXTRACTION_SECTION_AMBIGUOUS", { sections: sectionIndex(primary) });
      }
      else if (/^(main|content|article|body|primary|full)$/i.test(requested.trim())) {
        // Agents often paste a generic container name from a docs UI. There is no such ID here, but the answer they
        // want is the visible primary content: read it instead of refusing, and say so in warnings.
        match = selected;
        genericSection = true;
      }
      else if (headingKey(requested).trim().split(/\s+/).filter(Boolean).length === 1 && headingKey(requested).trim().length >= 3) {
        // A single distinctive word from a heading ("pricing" for "Pricing & plans") names one section when no
        // exact id or whole heading matched. More than one heading containing it stays an uncharged ambiguity.
        const word = headingKey(requested).trim();
        const byWord = primary.filter(n => /^h[1-6]$/.test(n.tag) && headingKey(raw(n)).includes(word));
        if (byWord.length === 1) { match = byWord[0]; matchedByHeadingWord = true; }
        else if (byWord.length > 1) {
          const ids = byWord.map(n => n.attrs.id).filter((id): id is string => Boolean(id)).slice(0, 10);
          throw new HttpError(422, `Section word "${word}" matches ${byWord.length} headings in the visible primary content${ids.length ? `; send one of their IDs instead: ${ids.join(", ")}` : ""}; nothing was charged.`, "EXTRACTION_SECTION_AMBIGUOUS", { sections: sectionIndex(primary) });
        }
        else {
          const sections = sectionIndex(primary);
          throw new HttpError(422, sectionNotFound(requested, sections), "EXTRACTION_SECTION_NOT_FOUND", { sections });
        }
      }
      else {
        const sections = sectionIndex(primary);
        throw new HttpError(422, sectionNotFound(requested, sections), "EXTRACTION_SECTION_NOT_FOUND", { sections });
      }
    }
    // Documentation often puts an anchor ID inside a heading rather than on it.
    for (let ancestor: Node | undefined = match; ancestor; ancestor = parents.get(ancestor)) {
      if (/^h[1-6]$/.test(ancestor.tag)) { match = ancestor; break; }
      if (ancestor === selected) break;
    }
    // A heading matched by its visible text reports the id it resolved to; an exact id reports what was sent.
    const sectionLabel = (matchedByHeading || matchedByHeadingWord) ? match.attrs.id ?? requested : requested;
    if (/^h[1-6]$/.test(match.tag)) {
      const level = +match.tag[1];
      let active = false, stopped = false;
      const slice = (n: Node): Node | null => {
        if(n.omitPermalink && active && !stopped) scopedPermalinkOmitted=true;
        if (stopped || concealed(n) || (hidden(n) && n.tag !== "svg")) return null;
        // Retain an inert marker so scoped output can report an uninterpreted diagram.
        if (n.tag === "svg") return active ? { ...n, children: [] } : null;
        if (n === match) active = true;
        else if (active && /^h[1-6]$/.test(n.tag) && +n.tag[1] <= level) { stopped = true; return null; }
        const children: (Node | string)[] = [];
        for (const child of n.children) {
          if (typeof child === "string") { if (active && !stopped) children.push(child); }
          else { const kept = slice(child); if (kept) children.push(kept); }
        }
        return children.length || n === match || (active && !stopped) ? { ...n, children } : null;
      };
      renderRoot = slice(selected)!;
      section = { id: sectionLabel, title: squash(raw(match,false,true)).slice(0,1000) || null, kind: "heading", headingLevel: level };
    } else if (genericSection || ["section", "article", "main", "div"].includes(match.tag)) {
      // 21 Nov 2026: a generic name ("main") falls back to the primary content, which on a simple page is <body> itself;
      // the tag check below refused that, so /extract/rendered's own published example (example.com, section=main) failed.
      renderRoot = match;
      const findHeading = (n: Node): Node | undefined => {
        if(hidden(n)) return;
        if(/^h[1-6]$/.test(n.tag)) return n;
        for(const c of n.children) if(typeof c !== "string") { const found=findHeading(c); if(found) return found; }
      };
      const firstHeading = findHeading(match);
      section = { id: sectionLabel, title: firstHeading ? squash(raw(firstHeading,false,true)).slice(0,1000) || null : null, kind: "container", headingLevel: null };
    } else throw new HttpError(422, "Section ID must identify a heading, heading anchor, section, article, main or div", "EXTRACTION_SECTION_UNSUPPORTED");
  }
  // Protect literal blocks from prose cleanup. The prefix cannot occur in decoded source text.
  const decodedSource = raw(root,true);
  let prefix = "\uE000LITERAL";
  while (decodedSource.includes(prefix)) prefix += "X";
  const literals: string[] = [];
  const protect = (s: string) => `${prefix}${literals.push(s) - 1}\uE001`;
  const restore = (s: string): string =>
    s.replace(
      new RegExp(prefix + "(\\d+)\uE001", "g"),
      (_, id) => literals[Number(id)],
    );
  const forget = (s: string) => {
    for (const match of s.matchAll(new RegExp(prefix + "(\\d+)\uE001", "g")))
      literals[Number(match[1])] = "";
  };
  const tidy = (s: string) =>
    s
      .replace(/ *\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  const warnings = new Set<string>(baseWarnings);
  if (matchedByHeading) warnings.add("section_matched_by_heading");
  if (matchedByHeadingWord) warnings.add("section_matched_by_heading_word");
  if (genericSection) warnings.add("section_generic_ignored");
  if(scopedPermalinkOmitted) warnings.add("permalink_controls_omitted");
  const normalizeNotation = (n: Node, value: string, markdown = false, literal = false): string => {
    if((n.tag !== "sup" && n.tag !== "sub") || !value.trim() || literal) return value;
    warnings.add("superscript_subscript_normalized");
    const marker = n.tag === "sup" ? "^" : markdown ? "\\_" : "_";
    return `${marker}{${value}}`;
  };
  const inspectVisuals = (n: Node, inLiteralCode = false) => {
    if (concealed(n)) return;
    if(n.omitPermalink) {warnings.add("permalink_controls_omitted");return;}
    if (n.tag === "svg") { if(!["presentation","none"].includes(n.attrs.role)) warnings.add("visual_content_omitted"); return; }
    if (hidden(n)) return;
    if (n.tag === "canvas" && !["presentation","none"].includes(n.attrs.role)) warnings.add("visual_content_omitted");
    if (n.tag === "img") {
      if (inLiteralCode) warnings.add("images_in_literal_code_omitted");
      else if (imageAlt(n) === null) warnings.add("images_without_alt");
      else if (imageAlt(n)) warnings.add("image_alt_text_only");
    }
    for(const c of n.children) if(typeof c !== "string") inspectVisuals(c,inLiteralCode || n.tag === "pre");
  };
  inspectVisuals(renderRoot);
  if (semantic.length > 8) warnings.add("landmarks_limited");
  if (!candidates.length) warnings.add("body_fallback");
  const headings: { level: number; text: string; id: string | null }[] = [],
    links: { href: string; text: string }[] = [],
    codeBlocks: {
      language: string | null;
      text: string;
      truncated: boolean;
    }[] = [],
    tables: {
      caption: string | null;
      rows: string[][];
      headerRows: number[];
      hasSpans: boolean;
      truncated: boolean;
    }[] = [];
  let budget = Math.min(maxChars, 20000);
  const seen = new Set<string>();
  const detail = (s: string, limit: number) => {
    const v = s.slice(0, Math.min(limit, budget));
    budget -= v.length;
    if (v.length < s.length) warnings.add("details_truncated");
    return v;
  };
  const rememberLink = (href: string, text: string) => {
    if (!seen.has(href) && links.length < 200 && budget > 0) {
      seen.add(href);
      if (detail(href, 4096) === href)
        links.push({ href, text: detail(text, 200) });
    } else if (!seen.has(href)) warnings.add("links_limited");
  };
  const linkedMarkdown = (label: string, href: string) =>
    `[${label.trim()}](${href.replace(/\|/g, "%7C").replace(/[()\\]/g, c => "\\" + c)})`;
  // A table used for page layout (old sites, newsletters, Hacker News) is not data: read as one, its whole content
  // collapsed into a single line. Marked presentational, or without headers or caption and holding other tables; a
  // header-less table inside a layout table is layout too.
  const layoutTables = new Set<Node>();
  const isLayoutTable = (n: Node) => {
    if (n.attrs.role === "presentation" || n.attrs.role === "none") return true;
    let headed = false, nested = false;
    const look = (v: Node) => {
      if (hidden(v)) return;
      if (v.tag === "th" || v.tag === "thead" || v.tag === "caption") headed = true;
      if (v.tag === "table") { nested = true; return; }
      for (const c of v.children) if (typeof c !== "string") look(c);
    };
    for (const c of n.children) if (typeof c !== "string") look(c);
    if (headed) return false;
    if (nested) return true;
    for (let a = parents.get(n); a; a = parents.get(a)) if (a.tag === "table") return layoutTables.has(a);
    return false;
  };
  const render = (
    n: Node,
    inheritedLanguage: string | null = null,
    inLiteralCode = false,
  ): { text: string; md: string } => {
    if(n.omitPermalink) {warnings.add("permalink_controls_omitted");return {text:"",md:""};}
    if (hidden(n)) return { text: "", md: "" };
    if (n.tag === "img") {
      const label=imageLabel(n);
      return label ? {text:` ${label} `,md:` ${escape(label)} `} : {text:"",md:""};
    }
    const languageHint =
      /(?:language|lang|highlight)-([\w+-]+)/
        .exec(n.attrs.class ?? "")?.[1]
        ?.slice(0, 64) ?? inheritedLanguage;
    if (n.tag === "pre") {
      const value = raw(n).replace(/\r\n?/g, "\n");
      const code = n.children.find(
        (c): c is Node => typeof c !== "string" && c.tag === "code",
      );
      const language =
        /(?:language|lang)-([\w+-]+)/
          .exec(code?.attrs.class ?? n.attrs.class ?? "")?.[1]
          ?.slice(0, 64) ?? languageHint;
      if (codeBlocks.length < 20 && budget > 0) {
        const text = detail(value, maxChars);
        codeBlocks.push({
          language,
          text,
          truncated: text.length < value.length,
        });
      } else warnings.add("details_truncated");
      return {
        text: "\n\n" + protect(value) + "\n\n",
        md: "\n\n" + protect(fencedCode(value, language)) + "\n\n",
      };
    }
    const layout = n.tag === "table" && isLayoutTable(n);
    if (layout) layoutTables.add(n);
    if (n.tag === "table" && !layout) {
      const bodyRows: string[][] = [],
        markdownRows: string[][] = [],
        bodyHeaders: number[] = [];
      let hasSpans = false;
      // Cell markup carries word boundaries even when source HTML has no whitespace.
      // Keep the established single-line cell contract while retaining those boundaries.
      const cellContent = (cell: Node, literal = inLiteralCode): { text: string; md: string } => {
        if (hidden(cell)) return { text: "", md: "" };
        if (cell.tag === "img") {
          const label = imageLabel(cell);
          return { text: ` ${label} `, md: ` ${escape(label)} ` };
        }
        if (cell.tag === "br" || cell.tag === "hr") return { text: " ", md: " " };
        const inCode = literal || cell.tag === "code" || cell.tag === "pre";
        const parts = cell.children.map(c => typeof c === "string"
          ? { text: c, md: escape(c) } : cellContent(c, inCode));
        const text = normalizeNotation(cell, parts.map(c => c.text).join(""), false, literal);
        let md = normalizeNotation(cell, parts.map(c => c.md).join(""), true, literal);
        if (cell.tag === "a" && !inCode) {
          const href = safeUrl(cell.attrs.href);
          if (href) {
            rememberLink(href, squash(text));
            md = linkedMarkdown(md, href);
          }
        }
        const boundary = block.has(cell.tag) || /^h[1-6]$/.test(cell.tag) || ["tr", "td", "th", "li", "pre"].includes(cell.tag);
        return boundary ? { text: ` ${text} `, md: ` ${md} ` } : { text, md };
      };
      const visit = (v: Node) => {
        if (hidden(v)) return;
        if (v.tag === "table" && v !== n) {
          warnings.add("nested_table_omitted");
          return;
        }
        if (v.tag === "tr") {
          const cells = v.children.filter(
            (c): c is Node =>
              typeof c !== "string" && /^(td|th)$/.test(c.tag) && !hidden(c),
          );
          if (
            cells.some(
              (c) =>
                Number(c.attrs.colspan ?? 1) > 1 ||
                Number(c.attrs.rowspan ?? 1) > 1,
            )
          )
            hasSpans = true;
          if (cells.some((c) => c.tag === "th"))
            bodyHeaders.push(bodyRows.length);
          const content = cells.map(c => cellContent(c));
          bodyRows.push(content.map(c => squash(c.text)));
          markdownRows.push(content.map(c => squash(c.md)));
        } else for (const c of v.children) if (typeof c !== "string") visit(c);
      };
      visit(n);
      const cap = n.children.find(
        (c): c is Node => typeof c !== "string" && c.tag === "caption",
      );
      const captionContent = cap ? cellContent(cap) : null;
      const bodyCaption = captionContent ? squash(captionContent.text) : null;
      const markdownCaption = captionContent ? squash(captionContent.md) : null;
      // Structured details cannot consume the primary-content budget.
      if (tables.length < 20) {
        let truncated =
          bodyRows.length > 100 || bodyRows.some((r) => r.length > 20);
        const rows: string[][] = [];
        for (const row of bodyRows.slice(0, 100)) {
          if (budget <= 0) {
            truncated = true;
            break;
          }
          rows.push(
            row.slice(0, 20).map((s) => {
              const v = detail(s, 2000);
              if (v.length < s.length) truncated = true;
              return v;
            }),
          );
        }
        const caption = bodyCaption === null ? null : detail(bodyCaption, 500);
        if (caption !== bodyCaption) truncated = true;
        tables.push({
          caption,
          rows,
          headerRows: bodyHeaders.filter((i) => i < rows.length),
          hasSpans,
          truncated,
        });
        if (truncated) warnings.add("details_truncated");
      } else warnings.add("details_truncated");
      if (hasSpans) warnings.add("table_spans_present");
      const width = bodyRows[0]?.length ?? 0;
      const line = (r: string[]) => "| " + r.join(" | ") + " |";
      const mdRows = bodyHeaders.includes(0)
        ? markdownRows
        : [Array(width).fill(""), ...markdownRows];
      const tsv = bodyRows.map((r) => r.join("\t")).join("\n");
      let md = "";
      if (width && !hasSpans && bodyRows.every((r) => r.length === width)) {
        md = [
          line(mdRows[0]),
          line(Array(width).fill("---")),
          ...mdRows.slice(1).map(line),
        ].join("\n");
      } else if (tsv) {
        warnings.add("table_shape_preserved_as_tsv");
        md = fencedCode(tsv, "tsv");
      }
      return {
        text: `\n\n${bodyCaption ? bodyCaption + "\n" : ""}${protect(tsv)}\n\n`,
        md: `\n\n${markdownCaption ? markdownCaption + "\n\n" : ""}${protect(md)}\n\n`,
      };
    }
    if (n.tag === "ul" || n.tag === "ol") {
      const items = n.children.filter(
        (c): c is Node => typeof c !== "string" && c.tag === "li" && !hidden(c),
      );
      const validOrdinal = (s: string | undefined) =>
        s !== undefined &&
        /^-?\d+$/.test(s) &&
        Number.isSafeInteger(Number(s)) &&
        Math.abs(Number(s)) < 1_000_000;
      const reversed = "reversed" in n.attrs;
      let ordinal = validOrdinal(n.attrs.start)
        ? Number(n.attrs.start)
        : reversed
          ? items.length
          : 1;
      const text: string[] = [],
        md: string[] = [];
      for (const item of items) {
        if (validOrdinal(item.attrs.value)) ordinal = Number(item.attrs.value);
        const marker = n.tag === "ol" ? `${ordinal}.` : "-";
        ordinal += reversed ? -1 : 1;
        const rendered = render(item, languageHint,inLiteralCode);
        const indent = " ".repeat(marker.length + 1);
        const format = (s: string) => {
          const lines = restore(tidy(s)).split("\n");
          return (
            marker +
            " " +
            lines[0] +
            lines
              .slice(1)
              .map((line) => "\n" + (line ? indent + line : ""))
              .join("")
          );
        };
        text.push(format(rendered.text));
        md.push(format(rendered.md));
        // Parent lists now own these strings; do not retain a full copy at every nesting level.
        forget(rendered.text);
        forget(rendered.md);
      }
      return {
        text: "\n\n" + protect(text.join("\n")) + "\n\n",
        md: "\n\n" + protect(md.join("\n")) + "\n\n",
      };
    }
    if (n.tag === "code") {
      // Syntax-highlighting descendants are literal source, not prose. Protect
      // them before whitespace cleanup (including cleanup by enclosing lists).
      const value = raw(n).replace(/\r\n?/g, "\n");
      if (value.includes("\n"))
        return { text: protect(value), md: "\n\n" + protect(fencedCode(value)) + "\n\n" };
      const fence = "`".repeat(Math.max(1, longestTicks(value) + 1));
      // CommonMark removes one surrounding space when both edges have spaces.
      // Pad nonblank edge-spaced content as well as edge backticks to preserve it.
      const pad = value.startsWith("`") || value.endsWith("`") ||
        (value.startsWith(" ") && value.endsWith(" ") && /[^ ]/.test(value));
      return { text: protect(value), md: protect(`${fence}${pad ? " " : ""}${value}${pad ? " " : ""}${fence}`) };
    }
    const children = n.children.map((c) =>
      typeof c === "string"
        ? { text: c.replace(/\s+/g, " "), md: escape(c.replace(/\s+/g, " ")) }
        : render(c, languageHint,inLiteralCode || n.tag === "code"),
    );
    // Pages often style adjacent spans as separate lines, with no space in the source: "your business.Pay as you go",
    // "SEK 1.80for UK cards" (11 Dec 2026). Only between two spans, so split letters and ordinals stay joined.
    // Adjacent links are separate things too (tag lists came out as "[cli](..)[cloudflare](..)").
    if (!inLiteralCode)
      for (let i = 1; i < children.length; i++) {
        const left = n.children[i - 1], right = n.children[i];
        if (typeof left === "string" || typeof right === "string") continue;
        const before = children[i - 1].text, after = children[i].text;
        if (left.tag === "a" && right.tag === "a") {
          if (/\S$/.test(before) && /^\S/.test(after)) children[i] = { text: " " + after, md: " " + children[i].md };
          continue;
        }
        if (left.tag !== "span" || right.tag !== "span") continue;
        if (
          (/[.!?]$/.test(before) && /^\p{Lu}\p{Ll}/u.test(after)) ||
          (/[\d%]$/.test(before) && /^(?!(?:st|nd|rd|th)(?!\p{L}))\p{Ll}{2}/u.test(after))
        )
          children[i] = { text: " " + after, md: " " + children[i].md };
      }
    let text = children.map((c) => c.text).join(""),
      md = children.map((c) => c.md).join("");
    if (/^h[1-6]$/.test(n.tag)) {
      const sourceId = n.attrs.id ?? n.children.find((c): c is Node => typeof c !== "string" && c.tag === "a" && Boolean(c.attrs.id))?.attrs.id;
      const id = sourceId && sourceId.length <= 500 && !/[\u0000-\u001f\u007f]/.test(sourceId) && detail(sourceId,500) === sourceId ? sourceId : null;
      if (headings.length < 100)
        headings.push({
          level: +n.tag[1],
          text: detail(squash(restore(text)), 1000),
          id,
        });
      else warnings.add("headings_limited");
      return {
        text: `\n\n${text}\n\n`,
        md: `\n\n${"#".repeat(+n.tag[1])} ${md.trim()}\n\n`,
      };
    }
    if (n.tag === "a") {
      const href = safeUrl(n.attrs.href);
      if (href) {
        rememberLink(href, squash(restore(text)));
        const body = md.trim();
        // An empty label (vote arrows, heading anchors, icon links) is noise; the address stays in `links`.
        if (!body) md = "";
        else if (!body.includes("\n") && !/^#{1,6} /.test(body)) md = linkedMarkdown(md, href);
        else {
          // A card link wraps a heading and paragraphs; Markdown has no link across blocks, so wrapping it all gave
          // broken output ("December 10[## Title ... ](url)"). Link the heading (or first line) and keep the rest.
          const lines = body.split("\n");
          const heading = lines.findIndex((l) => /^#{1,6} \S/.test(l));
          const at = heading >= 0 ? heading : lines.findIndex((l) => l.trim());
          const mark = /^#{1,6} /.exec(lines[at])?.[0] ?? "";
          lines[at] = mark + linkedMarkdown(lines[at].slice(mark.length), href);
          md = `\n\n${lines.join("\n")}\n\n`;
          text = `\n\n${text.trim()}\n\n`;
        }
      }
    }
    if (n.tag === "sup" || n.tag === "sub") {
      text = normalizeNotation(n,text,false,inLiteralCode);
      md = normalizeNotation(n,md,true,inLiteralCode);
    }
    if (n.tag === "strong" || n.tag === "b") md = `**${md}**`;
    if (n.tag === "em" || n.tag === "i") md = `*${md}*`;
    if (n.tag === "li")
      return {
        text,
        md,
      };
    if (n.tag === "br" || n.tag === "hr") return { text: "\n", md: "\n" };
    // Only layout tables reach here: a row is a line, a cell a word group.
    if (n.tag === "tr") return { text: `\n${text.trim()}\n`, md: `\n${md.trim()}\n` };
    if (n.tag === "td" || n.tag === "th") return { text: ` ${text} `, md: ` ${md} ` };
    if (block.has(n.tag)) {
      text = `\n\n${text}\n\n`;
      md = `\n\n${md}\n\n`;
    }
    return { text, md };
  };
  const rendered = render(renderRoot);
  const text = restore(tidy(rendered.text)),
    markdown = restore(tidy(rendered.md));
  if (!text.trim())
    throw new HttpError(
      422,
      "No readable static content; the page may require JavaScript or visual interpretation",
      "EXTRACTION_EMPTY",
    );
  const meta = (name: string) =>
    all
      .find(
        (n) =>
          n.tag === "meta" &&
          (n.attrs.name ?? n.attrs.property)?.toLowerCase() === name,
      )
      ?.attrs.content?.slice(0, 2000) ?? null;
  const canonical = safeUrl(all.find(n => n.tag === "link" && n.attrs.rel?.toLowerCase().split(/\s+/).includes("canonical"))?.attrs.href);
  const sourceFacts = readSourceMetadata(root,base,canonical,linkBaseUrl);
  for(const warning of sourceFacts.warnings)warnings.add(warning);
  return {
    linkBaseUrl,
    sourceMetadata: sourceFacts.metadata,
    title: title ?? meta("og:title"),
    description: meta("description") ?? meta("og:description"),
    lang: all.find((n) => n.tag === "html")?.attrs.lang?.slice(0, 100) ?? null,
    canonical,
    headings,
    section,
    links,
    tables,
    codeBlocks,
    contentSelection: candidates.length
      ? selected.tag === "article"
        ? "article"
        : "main"
      : "body",
    warnings: [...warnings],
    text,
    markdown,
  };
}
