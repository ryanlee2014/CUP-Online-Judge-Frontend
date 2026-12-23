import { buildMergedSampleFreeSheet, buildSampleFreeSheet, splitNick, percent, escapeHtml, MergedSampleFreeData, SampleFreeData } from "@/lib/sampleFreeScoreSheet";

const data: SampleFreeData = {
    contest: { contest_id: 1575, title: "期末<考试>", start_time: "2026-12-17 13:15:00", end_time: "2026-12-17 15:15:00" },
    problems: [
        { num: 0, problem_id: 6853, title: "乘积", sampleCases: ["11"], nonSampleCases: 2 },
        { num: 1, problem_id: 6207, title: "日期转换", sampleCases: ["0", "sample"], nonSampleCases: 0 }
    ],
    rows: [
        { user_id: "2026C001", nick: "2025010590王雅宁", scores: [1, 0.5], basis: ["exact", "noNonSample"], attempts: [1, 2], total: 75, solved: 1, rank: 1 },
        { user_id: "2026C002", nick: "<b>x</b>", scores: [1 / 3, 0], basis: ["approx", "none"], attempts: [1, 0], total: 16.6666, solved: 0, rank: 2 }
    ]
};

describe("sampleFreeScoreSheet", () => {
    it("学号姓名拆分", () => {
        expect(splitNick("2025010590王雅宁")).toEqual({ sid: "2025010590", name: "王雅宁" });
        expect(splitNick("张三")).toEqual({ sid: "", name: "张三" });
    });

    it("百分比保留一位小数", () => {
        expect(percent(1)).toBe("100.0%");
        expect(percent(1 / 3)).toBe("33.3%");
        expect(percent(0)).toBe("0.0%");
    });

    it("表头含每题一列，行内给出每题百分比与标记，并转义用户内容", () => {
        const html = buildSampleFreeSheet(data);
        expect(html).toContain("<th>A 乘积</th><th>B 日期转换</th>");
        expect(html).toContain("<td>100.0%</td><td>*50.0%</td>");
        expect(html).toContain("<td>≈33.3%</td><td>0.0%</td>");
        expect(html).toContain("<td>75.00</td>");
        expect(html).toContain("期末&lt;考试&gt;");
        expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
        expect(html).not.toContain("<b>x</b>");
        expect(html).toContain("不计分的样例测试点 0、sample；计分测试点 0 个");
    });

    it("escapeHtml 处理空值", () => {
        expect(escapeHtml(undefined)).toBe("");
        expect(escapeHtml("a&b")).toBe("a&amp;b");
    });

    it("多场合并：每场一列（没参加留空），题目列带比赛号，字母每场重新从 A 开始", () => {
        const merged: MergedSampleFreeData = {
            contests: [
                { contest_id: 2303, title: "小测1", start_time: "s1", end_time: "e1" },
                { contest_id: 2322, title: "小测2", start_time: "s2", end_time: "e2" }
            ],
            problems: [
                { contest_id: 2303, num: 0, problem_id: 1, title: "甲", sampleCases: ["sample"], nonSampleCases: 2 },
                { contest_id: 2303, num: 1, problem_id: 2, title: "乙", sampleCases: [], nonSampleCases: 3 },
                { contest_id: 2322, num: 0, problem_id: 3, title: "丙", sampleCases: [], nonSampleCases: null }
            ],
            rows: [{
                user_id: "2026010001",
                nick: "2026010001张三",
                scores: [1, 0.5, 0],
                basis: ["exact", "approx", "none"],
                attempts: [1, 1, 0],
                total: 50,
                solved: 1,
                rank: 1,
                contestTotals: [75, null],
                attendedAverage: 75
            }]
        };
        const html = buildMergedSampleFreeSheet(merged);
        expect(html).toContain("<th>2303 小测1(满分100)</th><th>2322 小测2(满分100)</th><th>2303-A 甲</th><th>2303-B 乙</th><th>2322-A 丙</th>");
        expect(html).toContain("<td>张三</td><td>50.00</td><td>75.00</td><td>1</td><td>75.00</td><td></td><td>100.0%</td><td>≈50.0%</td><td>0.0%</td>");
        expect(html).toContain("2322-A 丙（题号 3）");
    });
});
