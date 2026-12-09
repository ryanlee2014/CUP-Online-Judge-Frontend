import DOMPurify from "dompurify";

/**
 * Sanitize HTML that comes from user-written content (discussion posts and replies, profile
 * biography) before it is put into the page with v-html. Markdown is rendered with html:true, so
 * without this a student could put <img onerror=...> or <script> into a post or biography and run
 * it in every visitor's session (including admins on the public ranklist).
 *
 * Teacher-authored content (problem statements, contest descriptions) is NOT passed through here:
 * some of it legitimately uses <style>/<embed>/<form>, and only trusted roles can write it.
 *
 * Keeps normal formatting, KaTeX (MathML + spans with style), highlighted code, images and links;
 * strips scripts, event handlers, javascript: URLs, iframes/objects/forms and <style>.
 */
export function sanitizeUserHtml (html: unknown): string {
    if (typeof html !== "string" || html.length === 0) {
        return "";
    }
    return DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true, mathMl: true, svg: true },
        FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select", "iframe", "object", "embed"],
        // KaTeX puts the TeX source in <semantics><annotation encoding="application/x-tex">
        ADD_TAGS: ["semantics", "annotation"],
        ADD_ATTR: ["target", "encoding"]
    }) as unknown as string;
}

// links opened from user content must not get a handle on this window
DOMPurify.addHook("afterSanitizeAttributes", (node: Element) => {
    if (node.tagName === "A" && node.getAttribute("target") === "_blank") {
        node.setAttribute("rel", "noopener noreferrer");
    }
});

/**
 * Decode HTML entities in a user-provided string to plain text. Unlike assigning to innerHTML of a
 * detached element (which still loads <img src> and fires onerror), DOMParser documents are inert.
 */
export function htmlToText (value: unknown): string {
    if (typeof value !== "string" || value.length === 0) {
        return "";
    }
    return new DOMParser().parseFromString(value, "text/html").documentElement.textContent || "";
}
