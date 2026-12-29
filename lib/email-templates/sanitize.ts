import sanitizeHtml from "sanitize-html";

const COLOR =
  /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s]+\)|[a-z]+)$/i;
const SIZE = /^\d+(?:\.\d+)?(?:px|em|rem|%|pt)?$/i;
const SPACING =
  /^(?:0|\d+(?:\.\d+)?(?:px|em|rem|%|pt))(?:\s+(?:0|\d+(?:\.\d+)?(?:px|em|rem|%|pt))){0,3}$/i;
const BORDER =
  /^(?:0|none|\d+(?:\.\d+)?px\s+(?:solid|dashed|dotted)\s+(?:#[0-9a-f]{3,8}|[a-z]+))$/i;
const TEXT_ALIGN = /^(?:left|right|center|justify)$/i;
const FONT_WEIGHT = /^(?:normal|bold|[1-9]00)$/i;

const ALLOWED_STYLES: sanitizeHtml.IOptions["allowedStyles"] = {
  "*": {
    color: [COLOR],
    "background-color": [COLOR],
    "font-size": [SIZE],
    "font-weight": [FONT_WEIGHT],
    "font-style": [/^(?:normal|italic)$/i],
    "text-align": [TEXT_ALIGN],
    "text-decoration": [/^(?:none|underline|line-through)$/i],
    "line-height": [/^\d+(?:\.\d+)?$/],
    margin: [SPACING],
    "margin-top": [SPACING],
    "margin-right": [SPACING],
    "margin-bottom": [SPACING],
    "margin-left": [SPACING],
    padding: [SPACING],
    "padding-top": [SPACING],
    "padding-right": [SPACING],
    "padding-bottom": [SPACING],
    "padding-left": [SPACING],
    border: [BORDER],
    "border-top": [BORDER],
    "border-right": [BORDER],
    "border-bottom": [BORDER],
    "border-left": [BORDER],
    "border-radius": [SIZE],
    width: [SIZE],
    "max-width": [SIZE],
    height: [SIZE],
    "vertical-align": [/^(?:top|middle|bottom|baseline)$/i],
  },
};

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "strike",
    "ul",
    "ol",
    "li",
    "a",
    "h1",
    "h2",
    "h3",
    "h4",
    "blockquote",
    "hr",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "th",
    "td",
    "img",
    "span",
    "div",
    "sub",
    "sup",
  ],
  allowedAttributes: {
    "*": ["style"],
    a: ["href", "title", "target", "rel"],
    img: ["src", "alt", "title", "width", "height"],
    table: ["role", "cellpadding", "cellspacing", "border", "width", "align"],
    td: ["colspan", "rowspan", "align", "valign", "width", "height"],
    th: ["colspan", "rowspan", "align", "valign", "width", "height"],
    p: ["align"],
    div: ["align"],
  },
  allowedStyles: ALLOWED_STYLES,
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  nonTextTags: ["script", "style", "textarea", "option", "noscript"],
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...attribs,
        rel: "noopener noreferrer",
      },
    }),
  },
};

export function sanitizeEmailHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS).trim();
}
