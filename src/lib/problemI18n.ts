/**
 * 题面中英对照。
 *
 * 后端在题面里附带 problem.i18n = { en: { 字段: 译文 }, zh: { ... } }，只含已审核、且原文没改过的译文。
 * 某字段有 en 译文 => 原文是中文；有 zh 译文 => 原文是英文；都没有 => 只显示原文。
 *
 * 三种显示方式（每个浏览器记在 localStorage，默认中英对照）：
 * - bilingual 中英对照：中文块在前、英文块在后（原文是英文时，先中文译文再英文原文）；第二块里的图片去掉（每张图只显示一次）
 * - zh 中文 / en English：有对应语言的版本就只显示它，否则显示原文
 */
import Vue from "vue";

export type ProblemLangMode = "bilingual" | "zh" | "en";
export type ProblemLang = "zh" | "en";
export type I18nField = "title" | "description" | "input" | "output" | "hint";
export type ProblemI18n = Partial<Record<ProblemLang, Partial<Record<I18nField, string>>>>;

export const PROBLEM_LANG_KEY = "cupoj:problem-lang";
export const DEFAULT_PROBLEM_LANG: ProblemLangMode = "bilingual";
export const PROBLEM_LANG_MODES: Array<{ value: ProblemLangMode, label: string }> = [
    { value: "bilingual", label: "中英对照" },
    { value: "zh", label: "中文" },
    { value: "en", label: "English" }
];

function isMode (v: any): v is ProblemLangMode {
    return v === "bilingual" || v === "zh" || v === "en";
}

export function readProblemLangMode (): ProblemLangMode {
    try {
        const v = localStorage.getItem(PROBLEM_LANG_KEY);
        return isMode(v) ? v : DEFAULT_PROBLEM_LANG;
    }
    catch (e) {
        return DEFAULT_PROBLEM_LANG;
    }
}

/** 页面共享：当前显示方式，以及当前题目有没有译文（没有就不显示切换按钮） */
export const problemLangState = Vue.observable({ mode: readProblemLangMode() as ProblemLangMode, available: false });

export function setProblemLangMode (mode: ProblemLangMode): void {
    if (!isMode(mode)) {
        return;
    }
    problemLangState.mode = mode;
    try {
        localStorage.setItem(PROBLEM_LANG_KEY, mode);
    }
    catch (e) {
        // 隐私模式等：本页照样切换
    }
}

/** 这道题是否有任何可显示的译文 */
export function hasTranslation (i18n: ProblemI18n | null | undefined): boolean {
    if (!i18n) {
        return false;
    }
    return (["zh", "en"] as ProblemLang[]).some(lang => {
        const m = i18n[lang];
        return !!m && Object.keys(m).some(k => typeof (m as any)[k] === "string" && (m as any)[k].length > 0);
    });
}

export interface LangBlock<T> {
    lang: ProblemLang;
    content: T;
    translated: boolean;
}

/**
 * 某个字段按显示方式排好的块（内容可以是原始文本，也可以是渲染后的 HTML）。
 * 没有译文时只有原文一块。
 */
export function orderBlocks<T> (original: T, zh: T | undefined | null, en: T | undefined | null, mode: ProblemLangMode): Array<LangBlock<T>> {
    const hasZh = zh !== undefined && zh !== null && (zh as any) !== "";
    const hasEn = en !== undefined && en !== null && (en as any) !== "";
    if (!hasZh && !hasEn) {
        return [{ lang: "zh", content: original, translated: false }];
    }
    // 只有中文译文 => 原文是英文；否则（有英文译文）原文按中文算
    const originalLang: ProblemLang = hasZh && !hasEn ? "en" : "zh";
    const orig: LangBlock<T> = { lang: originalLang, content: original, translated: false };
    const trans: LangBlock<T> = originalLang === "zh"
        ? { lang: "en", content: en as T, translated: true }
        : { lang: "zh", content: zh as T, translated: true };
    if (mode === "zh") {
        return [originalLang === "zh" ? orig : trans];
    }
    if (mode === "en") {
        return [originalLang === "en" ? orig : trans];
    }
    return originalLang === "zh" ? [orig, trans] : [trans, orig];
}

const IMG_RE = /<img\b[^>]*>/gi;

/** 渲染后的块拼成一段 HTML；多块时每块套一层带 lang 的 div，第二块起去掉图片（第一块里有图时） */
export function joinHtmlBlocks (blocks: Array<LangBlock<string>>): string {
    if (blocks.length <= 1) {
        return blocks.length ? blocks[0].content || "" : "";
    }
    const firstHasImage = /<img\b/i.test(blocks[0].content || "");
    return blocks.map((b, i) => {
        const html = i > 0 && firstHasImage ? (b.content || "").replace(IMG_RE, "") : (b.content || "");
        const cls = "problem-i18n-block" + (b.translated ? " translated" : " original");
        return `<div class="${cls}" lang="${b.lang === "zh" ? "zh-CN" : "en"}">${html}</div>`;
    }).join("");
}

/**
 * 中英对照的标题：「前缀 中文 English 后缀」。前缀（如 "8.28 "、"AC218A - "）和【★】这类后缀两边相同的只写一次。
 */
export function joinBilingualTitle (zh: string, en: string): string {
    zh = (zh || "").trim();
    en = (en || "").trim();
    if (!zh || !en || zh === en) {
        return zh || en;
    }
    // 切分点两侧都是「字」（字母、数字、汉字）时不能切，免得把半个词当成公共前后缀
    const word = (c: string | undefined) => !!c && /[A-Za-z0-9_\u4e00-\u9fff]/.test(c);
    let p = 0;
    while (p < zh.length && p < en.length && zh[p] === en[p]) {
        p++;
    }
    while (p > 0 && (word(zh[p - 1]) && (word(zh[p]) || word(en[p])))) {
        p--;
    }
    let s = 0;
    while (s < zh.length - p && s < en.length - p && zh[zh.length - 1 - s] === en[en.length - 1 - s]) {
        s++;
    }
    while (s > 0 && word(zh[zh.length - s]) && (word(zh[zh.length - s - 1]) || word(en[en.length - s - 1]))) {
        s--;
    }
    const zhCore = zh.slice(p, zh.length - s).trim();
    const enCore = en.slice(p, en.length - s).trim();
    if (!zhCore || !enCore) {
        return zh;
    }
    return `${zh.slice(0, p)}${zhCore} ${enCore}${zh.slice(zh.length - s)}`.trim();
}

/** 按显示方式取标题（原始文本，交给原来的标题渲染） */
export function titleFor (original: string, i18n: ProblemI18n | null | undefined, mode: ProblemLangMode): string {
    const zh = i18n && i18n.zh ? i18n.zh.title : undefined;
    const en = i18n && i18n.en ? i18n.en.title : undefined;
    const blocks = orderBlocks(original, zh, en, mode);
    if (blocks.length === 1) {
        return blocks[0].content;
    }
    return joinBilingualTitle(blocks[0].content, blocks[1].content);
}
