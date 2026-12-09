import { sanitizeUserHtml, htmlToText } from "@/lib/sanitizeUserHtml";
import MarkdownIt from "markdown-it";

const md = MarkdownIt({ html: true, breaks: true });

describe("sanitizeUserHtml", () => {
    it("strips script, event handlers and javascript: links from rendered markdown", () => {
        const out = sanitizeUserHtml(md.render("hi <img src=x onerror=alert(1)><script>alert(2)</script><a href=\"javascript:alert(3)\">a</a> <svg onload=alert(4)></svg>"));
        expect(out).not.toMatch(/onerror|onload|<script|javascript:/i);
        expect(out).toContain(">a</a>");
        expect(out).toContain("<img src=\"x\">");
    });

    it("keeps normal formatting, code, tables, images and links", () => {
        const out = sanitizeUserHtml(md.render("**bold** `code`\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n![p](/img/a.png) [l](https://x.y)"));
        expect(out).toContain("<strong>bold</strong>");
        expect(out).toContain("<code>code</code>");
        expect(out).toContain("<table>");
        expect(out).toContain("src=\"/img/a.png\"");
        expect(out).toContain("href=\"https://x.y\"");
    });

    it("keeps KaTeX-style spans with class and style, and MathML", () => {
        const out = sanitizeUserHtml("<span class=\"katex\"><math><semantics><mi>x</mi><annotation encoding=\"application/x-tex\">x</annotation></semantics></math><span style=\"height:1em\">x</span></span>");
        expect(out).toContain("class=\"katex\"");
        expect(out).toContain("<math><semantics>");
        expect(out).toContain("<annotation encoding=\"application/x-tex\">");
        expect(out).toContain("style=\"height:1em\"");
    });

    it("drops style/iframe/form", () => {
        const out = sanitizeUserHtml("<style>body{display:none}</style><iframe src=//e></iframe><form><input></form>ok");
        expect(out).toBe("ok");
    });

    it("adds rel=noopener to target=_blank links", () => {
        expect(sanitizeUserHtml("<a href=\"https://x\" target=\"_blank\">x</a>")).toContain("rel=\"noopener noreferrer\"");
    });

    it("handles non-strings", () => {
        expect(sanitizeUserHtml(undefined)).toBe("");
        expect(sanitizeUserHtml(null)).toBe("");
    });
});

describe("htmlToText", () => {
    it("decodes entities without loading images or running handlers", () => {
        (window as any).__pwned = false;
        expect(htmlToText("A&amp;B <img src=x onerror=\"window.__pwned=true\">")).toBe("A&B ");
        expect((window as any).__pwned).toBe(false);
    });
});
