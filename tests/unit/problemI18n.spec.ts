import {
    DEFAULT_PROBLEM_LANG, PROBLEM_LANG_KEY, hasTranslation, joinBilingualTitle, joinHtmlBlocks, orderBlocks,
    problemLangState, readProblemLangMode, setProblemLangMode, titleFor
} from "@/lib/problemI18n";

describe("problemI18n", () => {
    beforeEach(() => {
        localStorage.clear();
        setProblemLangMode(DEFAULT_PROBLEM_LANG);
        localStorage.clear();
    });

    describe("显示方式的记忆", () => {
        it("默认中英对照，切换后写入 localStorage，读回来一致", () => {
            expect(DEFAULT_PROBLEM_LANG).toBe("bilingual");
            expect(readProblemLangMode()).toBe("bilingual");
            setProblemLangMode("en");
            expect(problemLangState.mode).toBe("en");
            expect(localStorage.getItem(PROBLEM_LANG_KEY)).toBe("en");
            expect(readProblemLangMode()).toBe("en");
        });

        it("存的值不认识时回到默认，非法值不切换", () => {
            localStorage.setItem(PROBLEM_LANG_KEY, "fr");
            expect(readProblemLangMode()).toBe("bilingual");
            setProblemLangMode("zh");
            setProblemLangMode("fr" as any);
            expect(problemLangState.mode).toBe("zh");
        });
    });

    describe("orderBlocks：块的顺序", () => {
        it("没有译文：三种方式都只显示原文", () => {
            for (const mode of ["bilingual", "zh", "en"] as const) {
                expect(orderBlocks("原文", undefined, "", mode)).toEqual([{ lang: "zh", content: "原文", translated: false }]);
            }
        });

        it("中文原题（有英文译文）：对照为 中文原文 → 英文译文；中文只原文；English 只译文", () => {
            expect(orderBlocks("中文", undefined, "English", "bilingual")).toEqual([
                { lang: "zh", content: "中文", translated: false },
                { lang: "en", content: "English", translated: true }
            ]);
            expect(orderBlocks("中文", undefined, "English", "zh")).toEqual([{ lang: "zh", content: "中文", translated: false }]);
            expect(orderBlocks("中文", undefined, "English", "en")).toEqual([{ lang: "en", content: "English", translated: true }]);
        });

        it("英文原题（有中文译文）：对照为 中文译文 → 英文原文（中文在前）；English 只原文", () => {
            expect(orderBlocks("English", "中文", undefined, "bilingual")).toEqual([
                { lang: "zh", content: "中文", translated: true },
                { lang: "en", content: "English", translated: false }
            ]);
            expect(orderBlocks("English", "中文", undefined, "zh")).toEqual([{ lang: "zh", content: "中文", translated: true }]);
            expect(orderBlocks("English", "中文", undefined, "en")).toEqual([{ lang: "en", content: "English", translated: false }]);
        });

        it("两种译文都有时原文按中文算，原文不丢", () => {
            expect(orderBlocks("原文", "中文", "English", "bilingual").map(b => b.content)).toEqual(["原文", "English"]);
        });
    });

    describe("joinHtmlBlocks：拼 HTML", () => {
        it("只有一块时原样返回，不包 div", () => {
            expect(joinHtmlBlocks([{ lang: "zh", content: "<p>原文</p>", translated: false }])).toBe("<p>原文</p>");
            expect(joinHtmlBlocks([])).toBe("");
        });

        it("多块时每块带 lang；第一块有图时第二块去掉图片（每张图只显示一次）", () => {
            const html = joinHtmlBlocks([
                { lang: "zh", content: "<p>看图<img src=\"/a.png\"></p>", translated: false },
                { lang: "en", content: "<p>See <IMG src=\"/a.png\" /> figure</p>", translated: true }
            ]);
            expect(html).toBe(
                "<div class=\"problem-i18n-block original\" lang=\"zh-CN\"><p>看图<img src=\"/a.png\"></p></div>" +
                "<div class=\"problem-i18n-block translated\" lang=\"en\"><p>See  figure</p></div>"
            );
        });

        it("第一块没图时第二块的图保留", () => {
            const html = joinHtmlBlocks([
                { lang: "zh", content: "<p>中文</p>", translated: true },
                { lang: "en", content: "<p><img src=\"/b.png\"></p>", translated: false }
            ]);
            expect(html).toContain("<img src=\"/b.png\">");
        });
    });

    describe("标题", () => {
        it("前缀和【】标记只写一次：「前缀 中文 English【标记】」", () => {
            expect(joinBilingualTitle("8.28 第二价格竞拍【★】", "8.28 Second-Price Auction【★】")).toBe("8.28 第二价格竞拍 Second-Price Auction【★】");
            expect(joinBilingualTitle("6.29 3n + 1 问题【★★】1", "6.29 The 3n + 1 problem【★★】1")).toBe("6.29 3n + 1 问题 The 3n + 1 problem【★★】1");
            expect(joinBilingualTitle("AC218A - 天气预报", "AC218A - Weather Forecast")).toBe("AC218A - 天气预报 Weather Forecast");
            expect(joinBilingualTitle("###最长回文子串", "###Longest Palindromic Substring")).toBe("###最长回文子串 Longest Palindromic Substring");
            expect(joinBilingualTitle("淘淘的生日", "Taotao's Birthday")).toBe("淘淘的生日 Taotao's Birthday");
        });

        it("不把半个词当公共前后缀", () => {
            expect(joinBilingualTitle("AC218A 天气", "AC218B Weather")).toBe("AC218A 天气 AC218B Weather");
            expect(joinBilingualTitle("问题1", "problem1")).toBe("问题1 problem1");
        });

        it("按显示方式取标题，没有译文时用原标题", () => {
            const i18n = { en: { title: "Taotao's Birthday" }, zh: {} };
            expect(titleFor("淘淘的生日", i18n, "bilingual")).toBe("淘淘的生日 Taotao's Birthday");
            expect(titleFor("淘淘的生日", i18n, "zh")).toBe("淘淘的生日");
            expect(titleFor("淘淘的生日", i18n, "en")).toBe("Taotao's Birthday");
            expect(titleFor("Fibonacci", { zh: { title: "斐波那契数列" } }, "bilingual")).toBe("斐波那契数列 Fibonacci");
            expect(titleFor("加法", undefined, "en")).toBe("加法");
        });
    });

    it("hasTranslation：有任一非空译文才显示切换按钮", () => {
        expect(hasTranslation(undefined)).toBe(false);
        expect(hasTranslation({ en: {}, zh: {} })).toBe(false);
        expect(hasTranslation({ en: { hint: "" } })).toBe(false);
        expect(hasTranslation({ en: {}, zh: { input: "两个整数" } })).toBe(true);
    });
});
