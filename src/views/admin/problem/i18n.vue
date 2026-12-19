<template>
    <div class="ui container padding problem-i18n-review">
        <h2 class="ui dividing header">题面译文审核</h2>
        <div class="ui secondary menu">
            <a class="item" :class="{ active: status === s.value }" :key="s.value" v-for="s in statuses"
               @click="switchStatus(s.value)">{{ s.label }}</a>
            <div class="right menu">
                <div class="item">共 {{ total }} 条，第 {{ page }} / {{ pageCount }} 页</div>
                <a class="item" :class="{ disabled: page <= 1 }" @click="go(page - 1)"><i class="angle left icon"></i></a>
                <a class="item" :class="{ disabled: page >= pageCount }" @click="go(page + 1)"><i class="angle right icon"></i></a>
            </div>
        </div>
        <div class="ui active centered inline loader" v-if="loading"></div>
        <div class="ui message" v-else-if="!rows.length">没有{{ statusLabel }}的译文</div>
        <div class="ui segment" :key="key(row)" v-for="row in rows">
            <div class="ui small header">
                <router-link :to="`/problem/submit/${row.problem_id}`" target="_blank">{{ row.problem_id }}: {{ row.problem_title }}</router-link>
                <span class="ui label">{{ fieldLabel(row.field) }}</span>
                <span class="ui label">{{ row.lang === "en" ? "中 → 英" : "英 → 中" }}</span>
                <span class="ui red label" v-if="row.stale" title="翻译之后原文改过，这条译文不会展示，只能驳回后重新翻译">原文已改</span>
                <span class="ui grey label" v-if="row.model">{{ row.model }}</span>
                <span class="ui basic label" v-if="row.reviewer">审核人 {{ row.reviewer }}</span>
            </div>
            <div class="ui two column stackable grid">
                <div class="column">
                    <div class="ui tiny grey header">原文</div>
                    <div class="statement" v-html="render(row.original)"></div>
                </div>
                <div class="column">
                    <div class="ui tiny grey header">译文</div>
                    <div class="statement" v-html="render(row.content)"></div>
                </div>
            </div>
            <div class="actions">
                <button class="ui small green button" :class="{ loading: busy === key(row) }" :disabled="row.stale || row.status === 'published' || !!busy"
                        @click="review(row, 'approve')">通过</button>
                <button class="ui small red basic button" :disabled="row.status === 'rejected' || !!busy"
                        @click="review(row, 'reject')">驳回</button>
            </div>
        </div>
    </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import markdownIt from "@/lib/markdownIt/markdownIt";
import { toast } from "@/util/toast";

const FIELD_LABELS: Record<string, string> = {
    title: "标题",
    description: "题目描述",
    input: "输入",
    output: "输出",
    hint: "提示"
};

/** 管理员审核机器翻译的题面：原文与译文对照，通过后才会在题面上显示 */
export default defineComponent({
    name: "AdminProblemI18nReview",
    data () {
        return {
            statuses: [
                { value: "pending", label: "待审核" },
                { value: "published", label: "已发布" },
                { value: "rejected", label: "已驳回" }
            ],
            status: "pending",
            page: 1,
            limit: 20,
            total: 0,
            rows: [] as any[],
            loading: false,
            busy: ""
        };
    },
    computed: {
        pageCount (): number {
            return Math.max(1, Math.ceil(this.total / this.limit));
        },
        statusLabel (): string {
            const s = this.statuses.find(x => x.value === this.status);
            return s ? s.label : "";
        }
    },
    mounted () {
        document.title = "题面译文审核";
        this.load();
    },
    methods: {
        key (row: any): string {
            return `${row.problem_id}/${row.lang}/${row.field}`;
        },
        fieldLabel (field: string): string {
            return FIELD_LABELS[field] || field;
        },
        render (text: string | null): string {
            if (!text) {
                return "<span class=\"empty\">（空）</span>";
            }
            return markdownIt.render(text);
        },
        switchStatus (status: string): void {
            this.status = status;
            this.page = 1;
            this.load();
        },
        go (page: number): void {
            if (page < 1 || page > this.pageCount || page === this.page) {
                return;
            }
            this.page = page;
            this.load();
        },
        load (): void {
            this.loading = true;
            this.axios.get("/api/problem/i18n/review", { params: { status: this.status, page: this.page, limit: this.limit } })
                .then(({ data }: any) => {
                    if (data.status === "OK") {
                        this.rows = data.data.rows;
                        this.total = data.data.total;
                    }
                    else {
                        toast(data.statement || "读取失败", { type: "error" });
                    }
                })
                .catch((e: any) => toast((e && e.data && e.data.statement) || "读取失败", { type: "error" }))
                .finally(() => { this.loading = false; });
        },
        review (row: any, action: "approve" | "reject"): void {
            this.busy = this.key(row);
            this.axios.post("/api/problem/i18n/review", { problem_id: row.problem_id, lang: row.lang, field: row.field, action })
                .then(({ data }: any) => {
                    if (data.status === "OK") {
                        toast(action === "approve" ? "已通过，题面上会显示这条译文" : "已驳回", { type: "success" });
                        this.rows = this.rows.filter(r => r !== row);
                        this.total = Math.max(0, this.total - 1);
                    }
                    else {
                        toast(data.statement || "操作失败", { type: "error" });
                    }
                })
                .catch((e: any) => toast((e && e.data && e.data.statement) || "操作失败", { type: "error" }))
                .finally(() => { this.busy = ""; });
        }
    }
});
</script>

<style scoped>
    .statement {
        max-height: 420px;
        overflow: auto;
        overflow-wrap: anywhere;
    }
    .statement >>> img {
        max-width: 100%;
        height: auto;
    }
    .actions {
        margin-top: 12px;
        text-align: right;
    }
</style>
