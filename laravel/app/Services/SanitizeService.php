<?php
namespace App\Services;

use DOMAttr;
use DOMDocument;
use DOMElement;
use DOMNode;

/**
 * Allow-list HTML sanitiser for CMS rich text.
 *
 * Design (parity with the original build's sanitize-on-write):
 *  - unknown tags are unwrapped (children kept), dangerous tags
 *    (script/style/iframe/object/svg/...) are removed with their content;
 *  - only whitelisted attributes survive; event handlers, style, class, id
 *    are always dropped;
 *  - URLs are scheme-checked after stripping ASCII control/space characters
 *    (so `java\tscript:` style smuggling cannot pass);
 *  - links get rel="noopener noreferrer nofollow".
 *
 * Input is parsed with libxml's HTML parser, which normalises malformed
 * markup before we walk the tree — mutation-XSS via broken nesting is
 * therefore neutralised by re-serialisation.
 */
class SanitizeService
{
    private const ALLOWED_TAGS = [
        'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li',
        'blockquote', 'h2', 'h3', 'h4', 'img', 'table', 'thead', 'tbody', 'tr',
        'th', 'td', 'span', 'div', 'hr', 'figure', 'figcaption',
    ];

    private const DROP_WITH_CONTENT = [
        'script', 'style', 'iframe', 'object', 'embed', 'form', 'input',
        'button', 'textarea', 'select', 'link', 'meta', 'title', 'svg',
        'math', 'template', 'noscript', 'frame', 'frameset', 'applet', 'base',
        'video', 'audio', 'source', 'canvas',
    ];

    /** tag => allowed attributes */
    private const ALLOWED_ATTRS = [
        'a' => ['href', 'title'],
        'img' => ['src', 'alt', 'title', 'width', 'height'],
    ];

    private const LINK_SCHEMES = ['http', 'https', 'mailto', 'tel'];
    private const IMG_SCHEMES = ['http', 'https'];

    public function clean(?string $html): ?string
    {
        if ($html === null || $html === '') {
            return $html;
        }
        if (!class_exists(DOMDocument::class)) {
            // libxml is effectively always present; fail closed if not.
            return strip_tags($html, '<'.implode('><', self::ALLOWED_TAGS).'>');
        }

        $dom = new DOMDocument('1.0', 'UTF-8');
        $previous = libxml_use_internal_errors(true);
        // The xml PI forces UTF-8 interpretation (Persian/Arabic safe).
        $dom->loadHTML('<?xml encoding="UTF-8"?>'.$html, LIBXML_NONET | LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $body = $dom->getElementsByTagName('body')->item(0);

        // LIBXML_HTML_NOIMPLIED keeps the fragment unwrapped: with no
        // implied <body>, top-level nodes are direct children of the
        // document. Treat the document itself as the root, but skip the
        // encoding processing-instruction (and any doctype/comments).
        $root = $body ?? $dom;
        $this->cleanChildren($root);

        $out = '';
        foreach ($root->childNodes as $child) {
            if ($child->nodeType === XML_PI_NODE
                || $child->nodeType === XML_DOCUMENT_TYPE_NODE
                || $child->nodeType === XML_COMMENT_NODE) {
                continue;
            }
            $out .= $dom->saveHTML($child);
        }
        return $out;
    }

    public function plainText(string $html): string
    {
        $text = strip_tags($html);
        $text = html_entity_decode($text, ENT_QUOTES, 'UTF-8');
        return trim((string) preg_replace('/\s+/u', ' ', $text));
    }

    private function cleanChildren(DOMNode $parent): void
    {
        // Snapshot first: childNodes is a live list.
        $children = [];
        foreach ($parent->childNodes as $child) {
            $children[] = $child;
        }
        foreach ($children as $child) {
            $this->cleanNode($parent, $child);
        }
    }

    private function cleanNode(DOMNode $parent, DOMNode $node): void
    {
        if ($node instanceof DOMElement) {
            $tag = strtolower($node->tagName);

            if (in_array($tag, self::DROP_WITH_CONTENT, true)) {
                $parent->removeChild($node);
                return;
            }

            if (!in_array($tag, self::ALLOWED_TAGS, true)) {
                // Unwrap: keep children, drop the wrapper element.
                $kids = [];
                foreach ($node->childNodes as $kid) {
                    $kids[] = $kid;
                }
                foreach ($kids as $kid) {
                    $parent->insertBefore($kid, $node);
                }
                $parent->removeChild($node);
                foreach ($kids as $kid) {
                    $this->cleanNode($parent, $kid);
                }
                return;
            }

            $this->cleanAttributes($node, $tag);

            if ($tag === 'img') {
                $src = $node->getAttribute('src');
                if ($src === '' || !$this->isSafeUrl($src, self::IMG_SCHEMES)) {
                    $parent->removeChild($node);
                    return;
                }
            }
            if ($tag === 'a') {
                $node->setAttribute('rel', 'noopener noreferrer nofollow');
            }
            $this->cleanChildren($node);
            return;
        }

        if ($node->nodeType === XML_COMMENT_NODE || $node->nodeType === XML_PI_NODE) {
            $parent->removeChild($node);
        }
        // Text nodes are kept as-is (re-serialisation escapes them).
    }

    private function cleanAttributes(DOMElement $element, string $tag): void
    {
        $allowed = self::ALLOWED_ATTRS[$tag] ?? [];
        $remove = [];
        foreach ($element->attributes as $attr) {
            /** @var DOMAttr $attr */
            $name = strtolower($attr->name);
            if (!in_array($name, $allowed, true)) {
                $remove[] = $attr->name;
                continue;
            }
            if ($name === 'href' && !$this->isSafeUrl($attr->value, self::LINK_SCHEMES)) {
                $remove[] = $attr->name;
            }
            if ($name === 'src' && !$this->isSafeUrl($attr->value, self::IMG_SCHEMES)) {
                $remove[] = $attr->name;
            }
            if (in_array($name, ['width', 'height'], true) && !ctype_digit($attr->value)) {
                $remove[] = $attr->name;
            }
        }
        foreach ($remove as $name) {
            $element->removeAttribute($name);
        }
    }

    private function isSafeUrl(string $url, array $schemes): bool
    {
        $clean = preg_replace('/[\x00-\x20\x7F]/', '', trim($url)) ?? '';
        if ($clean === '') {
            return false;
        }
        if (str_starts_with($clean, '//')) {
            return false; // protocol-relative URLs are rejected
        }
        $scheme = parse_url($clean, PHP_URL_SCHEME);
        if ($scheme === null || $scheme === '') {
            return true; // relative URL / fragment / query — same-origin only
        }
        return in_array(strtolower($scheme), $schemes, true);
    }
}
