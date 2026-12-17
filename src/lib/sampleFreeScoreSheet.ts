// 比赛「去掉样例后的得分」表：把后台 /api/contest/sample_free_score/:cid 的结果做成 Excel 能直接打开的表格。
// 口径（2026-12-17 期末考试范老师定）：和题面样例相同的测试点不计分；每人每题取所有提交里最高的一次。

export interface SampleFreeProblem {
    num: number;
    problem_id: number;
    title: string;
    sampleCases: string[];
    nonSampleCases: number | null;
}

export interface SampleFreeRow {
    user_id: string;
    nick: string;
    scores: number[];
    basis: Array<"exact" | "approx" | "noNonSample" | "none">;
    attempts: number[];
    total: number;
    solved: number;
    rank: number;
}

export interface SampleFreeData {
    contest: { contest_id: number; title: string; start_time: string; end_time: string };
    problems: SampleFreeProblem[];
    rows: SampleFreeRow[];
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function escapeHtml (s: unknown): string {
    return String(s === undefined || s === null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** 昵称常见形式「学号姓名」，拆成两列；拆不出来时学号留空 */
export function splitNick (nick: string): { sid: string; name: string } {
    const m = /^\s*(\d{6,})\s*(.*)$/.exec(nick || "");
    return m ? { sid: m[1], name: m[2] } : { sid: "", name: nick || "" };
}

export function percent (v: number): string {
    return (Math.round(v * 1000) / 10).toFixed(1) + "%";
}

function problemLabel (p: SampleFreeProblem, i: number): string {
    return `${LETTERS[i] || i + 1} ${p.title || p.problem_id}`;
}

/** 生成 .xls（HTML 表格）内容；第一行起为表头，右侧每题一列百分比 */
export function buildSampleFreeSheet (data: SampleFreeData): string {
    const { contest, problems, rows } = data;
    const head = ["排名", "账号", "学号", "姓名", "总分(满分100)", "做对题数"]
        .concat(problems.map(problemLabel));
    let html = "<html xmlns:o=\"urn:schemas-microsoft-com:office:office\" xmlns:x=\"urn:schemas-microsoft-com:office:excel\" " +
        "xmlns=\"http://www.w3.org/TR/REC-html40\"><head><meta http-equiv='Content-Type' content='application/vnd.ms-excel; charset=utf-8' /></head><body>";
    html += `<table border=1><tr><td colspan='${head.length}'>Contest ${escapeHtml(contest.contest_id)} ${escapeHtml(contest.title)}` +
        `（去掉样例后的得分，${escapeHtml(contest.start_time)} 至 ${escapeHtml(contest.end_time)}）</td></tr>`;
    html += "<tr>" + head.map(h => `<th>${escapeHtml(h)}</th>`).join("") + "</tr>";
    for (const r of rows) {
        const { sid, name } = splitNick(r.nick);
        const cells = [
            String(r.rank), r.user_id, sid, name, (Math.round(r.total * 100) / 100).toFixed(2), String(r.solved)
        ].map((v, i) => i === 1 || i === 2 ? `<td style="mso-number-format:'\\@'">${escapeHtml(v)}</td>` : `<td>${escapeHtml(v)}</td>`);
        r.scores.forEach((s, i) => {
            const mark = r.basis[i] === "approx" ? "≈" : r.basis[i] === "noNonSample" ? "*" : "";
            cells.push(`<td>${mark}${percent(s)}</td>`);
        });
        html += "<tr>" + cells.join("") + "</tr>";
    }
    const notes = [
        "计分口径：和题面样例相同的测试点不计分；每题得分 = 通过的非样例测试点数 ÷ 非样例测试点总数；每人每题取比赛时间内所有提交里最高的一次；编译错误为 0。",
        "总分 = 各题百分比之和 ÷ 题数 × 100。「做对题数」是网站原来的排名口径（全部测试点通过才算对）。",
        "≈：这次提交判题时还没有记录每个测试点的结果，用网站原来的通过率（含样例）近似。",
        "*：这道题的测试点全是样例，只能按全部测试点计算，建议补充测试数据。"
    ];
    problems.forEach((p, i) => {
        const nonSample = p.nonSampleCases === null ? "未知" : String(p.nonSampleCases);
        notes.push(`${problemLabel(p, i)}（题号 ${p.problem_id}）：不计分的样例测试点 ${p.sampleCases.length ? p.sampleCases.join("、") : "无"}；计分测试点 ${nonSample} 个。`);
    });
    for (const n of notes) {
        html += `<tr><td colspan='${head.length}'>${escapeHtml(n)}</td></tr>`;
    }
    html += "</table></body></html>";
    return html;
}
