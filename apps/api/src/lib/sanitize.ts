import sanitize from "sanitize-html";

/**
 * HTML sanitisation choke point for all rich text (campaigns, news, pages,
 * reports). Server-side allow-list on WRITE (SECURITY.md §5) — stored HTML
 * is treated as hostile even though our own TipTap editor produced it.
 * Defence in depth: the public web renders this HTML; CSP also applies.
 */
const ALLOWED_TAGS = [
  "p", "br", "strong", "b", "em", "i", "u", "s", "sub", "sup",
  "h2", "h3", "h4", "blockquote", "code", "pre",
  "ul", "ol", "li", "a", "img",
  "table", "thead", "tbody", "tr", "th", "td", "hr",
];

export function sanitizeHtml(html: string | null | undefined): string | null {
  if (html === null || html === undefined) return null;
  return sanitize(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["http", "https"] },
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...attribs,
          rel: "noopener noreferrer nofollow",
          ...(attribs.href?.startsWith("http") ? { target: "_blank" } : {}),
        },
      }),
    },
  });
}
