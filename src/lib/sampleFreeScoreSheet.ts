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

export interface MergedSampleFreeProblem extends SampleFreeProblem {
    contest_id: number;
}

export interface MergedSampleFreeRow extends SampleFreeRow {
    /** 每场得分（满分 100），该场没交过题的是 null */
    contestTotals: Array<number | null>;
    attendedAverage: number;
}

/** 多场比赛合并（专题排名页）：/api/contest/sample_free_score/:cid,:cid,... */
export interface MergedSampleFreeData {
    contests: Array<SampleFreeData["contest"]>;
    problems: MergedSampleFreeProblem[];
    rows: MergedSampleFreeRow[];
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

const SHEET_HEAD = "<html xmlns:o=\"urn:schemas-microsoft-com:office:office\" xmlns:x=\"urn:schemas-microsoft-com:office:excel\" " +
    "xmlns=\"http://www.w3.org/TR/REC-html40\"><head><meta http-equiv='Content-Type' content='application/vnd.ms-excel; charset=utf-8' /></head><body>";

const NOTE_RULE = "计分口径：和题面样例相同的测试点不计分；每题得分 = 通过的非样例测试点数 ÷ 非样例测试点总数；每人每题取比赛时间内所有提交里最高的一次；编译错误为 0。";
const NOTE_APPROX = "≈：这次提交判题时还没有记录每个测试点的结果，用网站原来的通过率（含样例）近似。";
const NOTE_ALL_SAMPLES = "*：这道题的测试点全是样例，只能按全部测试点计算，建议补充测试数据。";

function score (v: number): string {
    return (Math.round(v * 100) / 100).toFixed(2);
}

/** 账号、学号按文本写，避免 Excel 变成科学计数法 */
function textCell (v: string): string {
    return `<td style="mso-number-format:'\\@'">${escapeHtml(v)}</td>`;
}

function cell (v: string): string {
    return `<td>${escapeHtml(v)}</td>`;
}

function problemCell (r: SampleFreeRow, i: number): string {
    const mark = r.basis[i] === "approx" ? "≈" : r.basis[i] === "noNonSample" ? "*" : "";
    return `<td>${mark}${percent(r.scores[i])}</td>`;
}

function problemNote (label: string, p: SampleFreeProblem): string {
    const nonSample = p.nonSampleCases === null ? "未知" : String(p.nonSampleCases);
    return `${label}（题号 ${p.problem_id}）：不计分的样例测试点 ${p.sampleCases.length ? p.sampleCases.join("、") : "无"}；计分测试点 ${nonSample} 个。`;
}

function notesHtml (notes: string[], columns: number): string {
    return notes.map(n => `<tr><td colspan='${columns}'>${escapeHtml(n)}</td></tr>`).join("");
}

/** 生成 .xls（HTML 表格）内容；第一行起为表头，右侧每题一列百分比 */
export function buildSampleFreeSheet (data: SampleFreeData): string {
    const { contest, problems, rows } = data;
    const head = ["排名", "账号", "学号", "姓名", "总分(满分100)", "做对题数"]
        .concat(problems.map(problemLabel));
    let html = SHEET_HEAD;
    html += `<table border=1><tr><td colspan='${head.length}'>Contest ${escapeHtml(contest.contest_id)} ${escapeHtml(contest.title)}` +
        `（去掉样例后的得分，${escapeHtml(contest.start_time)} 至 ${escapeHtml(contest.end_time)}）</td></tr>`;
    html += "<tr>" + head.map(h => `<th>${escapeHtml(h)}</th>`).join("") + "</tr>";
    for (const r of rows) {
        const { sid, name } = splitNick(r.nick);
        html += "<tr>" + cell(String(r.rank)) + textCell(r.user_id) + textCell(sid) + cell(name) +
            cell(score(r.total)) + cell(String(r.solved)) + r.scores.map((_, i) => problemCell(r, i)).join("") + "</tr>";
    }
    const notes = [
        NOTE_RULE,
        "总分 = 各题百分比之和 ÷ 题数 × 100。「做对题数」是网站原来的排名口径（全部测试点通过才算对）。",
        NOTE_APPROX,
        NOTE_ALL_SAMPLES
    ].concat(problems.map((p, i) => problemNote(problemLabel(p, i), p)));
    return html + notesHtml(notes, head.length) + "</table></body></html>";
}

/**
 * 多场合并的表（专题排名页）。专题常把几个班的小测放在一起，每人只参加其中几场，
 * 所以除了按全部题目折算的总分，还给每场得分（没交过题的留空）和参加场次的平均分。
 */
export function buildMergedSampleFreeSheet (data: MergedSampleFreeData): string {
    const { contests, problems, rows } = data;
    const labels: string[] = [];
    const seen: Record<number, number> = {};
    for (const p of problems) {
        const i = seen[p.contest_id] = (seen[p.contest_id] || 0) + 1;
        labels.push(`${p.contest_id}-${problemLabel(p, i - 1)}`);
    }
    const head = ["排名", "账号", "学号", "姓名", "总分(按全部题目,满分100)", "参加场次平均分(满分100)", "做对题数"]
        .concat(contests.map(c => `${c.contest_id} ${c.title}(满分100)`))
        .concat(labels);
    let html = SHEET_HEAD;
    html += `<table border=1><tr><td colspan='${head.length}'>${contests.length} 场比赛合并（去掉样例后的得分）</td></tr>`;
    html += "<tr>" + head.map(h => `<th>${escapeHtml(h)}</th>`).join("") + "</tr>";
    for (const r of rows) {
        const { sid, name } = splitNick(r.nick);
        html += "<tr>" + cell(String(r.rank)) + textCell(r.user_id) + textCell(sid) + cell(name) +
            cell(score(r.total)) + cell(score(r.attendedAverage)) + cell(String(r.solved)) +
            r.contestTotals.map(v => cell(v === null ? "" : score(v))).join("") +
            r.scores.map((_, i) => problemCell(r, i)).join("") + "</tr>";
    }
    const notes = [
        NOTE_RULE,
        "每场得分 = 该场各题百分比之和 ÷ 该场题数 × 100；空白表示该场没有交过题（没参加或缺考）。",
        "总分按这里全部题目折算，排名按总分；「参加场次平均分」是交过题的各场得分的平均，空白的场次不计入，每人参加的场次不同时看这一列。「做对题数」是网站原来的口径（全部测试点通过才算对）。",
        NOTE_APPROX,
        NOTE_ALL_SAMPLES
    ].concat(contests.map(c => `${c.contest_id} ${c.title}：${c.start_time} 至 ${c.end_time}`))
        .concat(problems.map((p, i) => problemNote(labels[i], p)));
    return html + notesHtml(notes, head.length) + "</table></body></html>";
}
