<template>
    <div class="ui container" id="cmod" v-if="contest_mode || limit">
        <ContestMode v-if="contest_mode || contestMode"></ContestMode>
        <LimitHostname :address="address" v-if="limit"></LimitHostname>
    </div>
    <div class="main screen" v-else>
        <ConfirmModal :confirm_text="confirm_text"></ConfirmModal>
        <TestrunView :hide_warning="hide_warning" :sampleinput="sampleinput"
                     :sampleoutput="sampleoutput" :submitDisabled="submitDisabled" :test_run="test_run"
                     :judge-info-text="testRunInfoText"
                     v-model="test_run_sampleinput"></TestrunView>
        <div class="main submit layout">
            <singlePageProblemView
                :accepted="accepted"
                :bodyOnTop="bodyOnTop"
                :description="description"
                :hint="hint"
                :input="input"
                :isadmin="isadmin"
                :iseditor="iseditor"
                :memory="memory"
                :normal_problem="normal_problem"
                :original_id="original_id"
                :output="output"
                :problem_id="problem_id"
                :sampleinput="sampleinput"
                :sampleoutput="sampleoutput"
                :source="source"
                :spj="spj"
                :submit="submit"
                :switch_screen="switch_screen"
                :time="time"
                :title="temp_title"
                :uploader="uploader" v-show="single_page">
            </singlePageProblemView>
            <sideProblemView :accepted="accepted" :append="append" :description="description" :do_submit="do_submit"
                             :hint="hint"
                             :input="input" :isadmin="isadmin" :iseditor="iseditor"
                             :lang_list="lang_list" :memory="memory" :normal_problem="normal_problem"
                             :original_id="original_id"
                             :output="output" :pre_test_run="pre_test_run"
                             :prepend="prepend" :problem_id="problem_id" :sampleinput="sampleinput"
                             :sampleoutput="sampleoutput" :source="source"
                             :source_code="source_code" :spj="spj" :submit="submit"
                             :submitDisabled="submitDisabled"
                             :switch_screen="switch_screen" :time="time" :title="temp_title" :uploader="uploader"
                             :judge-info-text="judgeInfoText"
                             :source_code_language="source_code_language"
                             :fill_in_blank_problem="fill_in_blank_problem"
                             v-show="!single_page">
            </sideProblemView>
        </div>
    </div>

</template>

<script lang="ts">
import singlePageProblemView from "../../components/submit/singlePageProblemView.vue";
import sideProblemView from "../../components/submit/sideProblemView.vue";
import TestrunView from "../../components/submit/testrunView.vue";
import markdownIt from "../../lib/markdownIt/markdownIt";
import ContestMode from "../../components/contestMode/block.vue";
import LimitHostname from "../../components/contestMode/limitHostname.vue";
import { initMixin } from "../../mixin/init";
import Middleware from "../../module/Middleware/core";
import ConfirmModal from "../../components/submit/modal/confirms.vue";
import Fingerprint2 from "fingerprintjs2";
import dayjs from "dayjs";
import Clipboard from "clipboard";
import { defineComponent } from "vue";
import jquery from "jquery";
import * as _ from "lodash-es";
import { mapGetters } from "vuex";
import { CancelTokenSource } from "axios";
import { contestShowSimMixin } from "@/mixin/contest/ContestShowSimMixin";
import { draftKey, loadDraft, saveDraft, removeDraft } from "@/util/codeDraft";
import { toast } from "@/util/toast";
import { hasTranslation, joinHtmlBlocks, orderBlocks, ProblemI18n, problemLangState, titleFor } from "@/lib/problemI18n";
const $: any = jquery;
const doc = document.createElement("div");
let $modal: any;
let handlerInterval: any;

const WEBSOCKET_NOT_READY = "WebSocket服务未启动，请等待服务启动后提交\nWebSocket服务启动标识:\n右上角显示在线人数";

// Shared by every instance, like the former @Debounce() decorator.
const debouncedSubmit = _.debounce(function (this: any) {
    this.hide_warning = true;
    new Middleware()
        .use(this.initConfirms)
        .use(this.codeTooShort)
        .use(this.checkCppButInCLanguage)
        .use(this.ModalPopup)
        .use(this.presubmit)
        .commit();
});

const debouncedPreTestRun = _.debounce(function (this: any) {
    if (!this.$socket || (this.$socket && !this.$socket.connected)) {
        toast(WEBSOCKET_NOT_READY, { type: "error" });
        return;
    }
    const now = parseInt(dayjs() + "");
    localStorage.setItem("test_run_time", (now + 300 * 1000).toString());
    const submitLanguage = parseInt(this.$store.getters.language);
    if (!this.checkJava(submitLanguage)) {
        return;
    }
    const that = this;
    if (this.$store.getters.code.length < 15) {
        $(".ui.basic.confirms.modal")
            .modal({
                offset: 400,
                onShow () {
                    that.confirm_text = "<h2><center>代码过短</center></h2>";
                }
            })
            .modal("show");
        return;
    }
    $("#test_run_modal")
        .modal({
            blurring: false
        })
        .modal("show");
});

export default defineComponent({
    name: "Submit",
    components: {
        TestrunView,
        singlePageProblemView,
        sideProblemView,
        ContestMode,
        LimitHostname,
        ConfirmModal
    },
    mixins: [initMixin, contestShowSimMixin],
    data () {
        return {
            bodyOnTop: true,
            isRenderBodyOnTop: false,
            temp_title: "",
            state: 0,
            judgeInfoText: "",
            // Test runs report into the test-run dialog, normal submissions into the right panel;
            // runKind says which one the result events currently belong to.
            testRunInfoText: "",
            runKind: "submit" as "submit" | "test",
            resultFallbackTimer: 0 as any,
            resultPollTimer: 0 as any,
            problem_id: 0,
            contest_mode: false,
            limit: false,
            original_id: 0,
            iscontest: false,
            normal_problem: true,
            description: "",
            original_content: {
                description: "",
                input: "",
                output: "",
                hint: ""
            } as Record<string, string>,
            time: 0,
            memory: 0,
            input: "",
            output: "",
            uploader: "",
            sampleinput: "",
            address: "",
            sampleoutput: "",
            test_run_sampleinput: "",
            test_run_sampleoutput: "",
            hint: "",
            fingerprint: "",
            fingerprintRaw: "",
            fill_in_blank_problem: 0,
            submit: 0,
            accepted: 0,
            source: "",
            show_style: "preview",
            not_show_toolbar: false,
            spj: false,
            single_page: false,
            source_code: "",
            language_name: [] as string[],
            prepend: {} as any,
            append: {} as any,
            langmask: 0,
            isadmin: false,
            iseditor: false,
            share: false,
            selected_language: 0,
            language_template: [] as any[],
            fontSize: 18,
            hide_warning: true,
            confirm_text: "",
            submitDisabled: false,
            resume_time: 0,
            finished: false,
            source_code_language: null as number | null,
            timeInterval: 0 as any,
            solutionId: 0 as number | string,
            draftKey: null as string | null,
            draftReady: false,
            // 题面译文（后端 problem.i18n）、原标题、渲染好的原文；显示的 title / description 等由 applyProblemLang 按中英对照方式拼出
            problem_i18n: {} as ProblemI18n,
            original_title: "",
            rendered_original: {
                description: "",
                input: "",
                output: "",
                hint: ""
            } as Record<string, string>
        };
    },
    computed: {
        ...mapGetters(["contestMode"]),
        lang_list (): { num: number, name: string }[] {
            const len = this.language_name.length - 1;
            const _langmask = ~this.langmask;
            const result = [];
            for (let cnt = 0; cnt < len; ++cnt) {
                if (_langmask & (2 ** cnt)) {
                    result.push({
                        num: cnt,
                        name: this.language_name[cnt]
                    });
                }
            }
            result.sort(function (a, b) {
                if (a.name < b.name) return -1;
                else if (a.name > b.name) return 1;
                else return 0;
            });
            return result;
        },
        editorCode (): string {
            return this.$store.getters.code;
        },
        editorLanguage (): number {
            return this.$store.getters.language;
        },
        problemLangMode (): string {
            return problemLangState.mode;
        }
    },
    watch: {
        editorCode () {
            this.scheduleDraftSave();
        },
        editorLanguage () {
            this.scheduleDraftSave();
        },
        problemLangMode () {
            this.applyProblemLang();
        }
    },
    created () {
        this.normal_problem = !this.$route.params.contest_id && !this.$route.params.topic_id;
        (this as any).draftSaver = _.debounce(() => this.saveDraftNow(), 800);
    },
    mounted () {
        document.title = `Problem ${this.problem_id} -- ${document.title}`;
        this.$store.commit("setCodeInfo", { code: "" });
        window.addEventListener("keydown", this.onSubmitHotkey, true);
        window.addEventListener("beforeunload", this.flushDraft);
        this.asyncFunc();
        this.registerSocketListener();
    },
    updated () {
        const that = this;
        this.$nextTick(() => {
            if (that.single_page && !that.isRenderBodyOnTop) {
                that.isRenderBodyOnTop = true;
                $(".ui.vertical.segment.single")
                    .visibility({
                        once: false,
                        offset: 20,
                        observeChanges: false,
                        continuous: true,
                        refreshOnLoad: true,
                        refreshOnResize: true,
                        onTopPassed (val: any) {
                            that.bodyOnTop = val.topVisible;
                        },
                        onTopPassedReverse (val: any) {
                            that.bodyOnTop = val.topVisible;
                        }
                    });
                that.bodyOnTop = true;
            }
            if (!that.single_page) {
                $("#left-side").css({
                    height: $("#right-side").height()
                });
            }
            if (that.prepend || that.append) {
                $("#Submit")
                    .popup({
                        position: "top center",
                        title: "本题包含前后置代码",
                        content: "本题仅需提交代码中需要补充的部分，无需将前后置代码一同填入提交框提交,判题机会自动补充前后置代码到你编写的程序"
                    });
            }
        });
    },
    beforeDestroy () {
        $(".topmenu").css({
            borderBottom: "",
            boxShadow: ""
        });
        window.removeEventListener("keydown", this.onSubmitHotkey, true);
        window.removeEventListener("beforeunload", this.flushDraft);
        this.flushDraft();
        this.stopResultFallback();
        problemLangState.available = false;

        const sockets = (this as any).sockets;
        sockets.unsubscribe("result");
        sockets.unsubscribe("reject_submit");
        sockets.unsubscribe("remoteJudge");
        sockets.unsubscribe("judge:solution_id");
    },
    methods: {
        convertHTML (html: string): string {
            doc.innerText = html;
            return doc.innerHTML.split(" ").join("&nbsp;");
        },

        convertText (text: string): string {
            doc.innerHTML = text;
            return doc.innerText.split("&nbsp;").join(" ");
        },

        bindClipboard (): void {
            const copyContent = new Clipboard(".copy.context", {
                text (trigger) {
                    return $(trigger).parent().next().text().trim();
                }
            });
            copyContent.on("success", (e) => {
                $(e.trigger)
                    .popup({
                        title: this.$t("finish") as string,
                        content: this.$t("Context is in your clipboard") as string,
                        on: "click"
                    })
                    .popup("show");
            });
        },

        async asyncFunc (): Promise<void> {
            const copyParams = JSON.parse(JSON.stringify(this.$route.params));
            const { problem_id: problemId, contest_id: contestId, topic_id: topicId, num, solution_id: solutionId } = copyParams;
            const parseData = {
                id: problemId,
                cid: contestId,
                tid: topicId,
                pid: num,
                sid: solutionId
            };
            this.escapeParameter(parseData);
            if (parseData.cid && !isNaN(parseInt(parseData.cid))) {
                this.initContestConfig(parseData.cid);
            }
            await this.initData(parseData);
            this.markdownItRender();
            this.bindClipboard();
            $modal = $(".ui.basic.confirms.modal");
        },

        initData (parseData: any): Promise<void> {
            return this.axios.get("/api/problem/local", { params: parseData })
                .then(({ data }) => {
                    let addr = data.limit_hostname;
                    if (data.isadmin) {
                        addr = null;
                    }
                    if (addr && location.href.indexOf("addr") === -1) {
                        this.limit = true;
                        this.contest_mode = false;
                        this.address = addr;
                        return;
                    }
                    const d = data.problem;
                    let sourceCode = data.source;
                    let language = localStorage.getItem("lastlang") && Boolean(2 ** parseInt(localStorage.getItem("lastlang")!) & (~d.langmask)) ? parseInt(localStorage.getItem("lastlang")!) : Math.log2(~d.langmask & -~d.langmask);
                    if (typeof sourceCode !== "string") {
                        language = sourceCode.language;
                        sourceCode = sourceCode.source_code;
                    }
                    const iseditor = data.editor;
                    const isadmin = data.isadmin;
                    this.$store.commit("setCodeInfo", { code: sourceCode });
                    const _data = {
                        temp_title: d.title,
                        original_title: d.title,
                        problem_i18n: (d.i18n || {}) as ProblemI18n,
                        problem_id: d.problem_id,
                        original_id: d.problem_id,
                        source_code_language: language,
                        iscontest: !!this.$route.params.contest_id,
                        description: d.description,
                        original_content: {
                            description: d.description,
                            input: d.input,
                            output: d.output,
                            hint: d.hint
                        },
                        time: parseFloat(d.time_limit),
                        memory: parseInt(d.memory_limit),
                        input: d.input,
                        fill_in_blank_problem: d.fill_in_blank_problem,
                        output: d.output,
                        uploader: d.uploader,
                        sampleinput: d.sample_input,
                        sampleoutput: d.sample_output,
                        test_run_sampleinput: d.sample_input,
                        test_run_sampleoutput: d.sample_output,
                        hint: d.hint,
                        fingerprint: "",
                        fingerprintRaw: "",
                        submit: parseInt(d.submit),
                        accepted: parseInt(d.accepted),
                        source: d.source,
                        show_style: "preview",
                        not_show_toolbar: false,
                        spj: Boolean(parseInt(d.spj)),
                        single_page: false,
                        bodyOnTop: true,
                        isRenderBodyOnTop: false,
                        source_code: sourceCode,
                        language_name: d.language_name,
                        prepend: d.prepend,
                        append: d.append,
                        langmask: d.langmask,
                        isadmin: isadmin,
                        iseditor: iseditor,
                        share: false,
                        selected_language: localStorage.getItem("lastlang") && Boolean(2 ** parseInt(localStorage.getItem("lastlang")!) & (~d.langmask)) ? parseInt(localStorage.getItem("lastlang")!) : Math.log2(~d.langmask & -~d.langmask),
                        language_template: d.language_template,
                        fontSize: 18,
                        hide_warning: true,
                        confirm_text: "",
                        submitDisabled: false,
                        resume_time: 0,
                        finished: false
                    };
                    if (_data.input && _data.input.indexOf(".in") !== -1) {
                        _data.input += "\n\n**(输入文件不需要用户调用文件操作，仅需使用标准输入输出即可)**";
                    }
                    if (_data.output && _data.output.indexOf(".out") !== -1) {
                        _data.output += "\n\n**(输出文件不需要用户调用文件操作，仅需使用标准输入输出即可)**";
                    }
                    if (this.$route.params.problem_id) {
                        _data.problem_id = d.problem_id;
                    }
                    else {
                        _data.problem_id = 1001 + parseInt(this.$route.params.num);
                    }
                    document.title = _data.problem_id + ":" + _data.temp_title;
                    Object.assign(this, _data);
                    problemLangState.available = hasTranslation(_data.problem_i18n);
                    this.temp_title = titleFor(_data.original_title, _data.problem_i18n, problemLangState.mode);
                    this.restoreDraft(sourceCode);
                    $(".not-compile").removeClass("not-compile");
                })
                .catch(({ data }) => {
                    if (data.statement) {
                        toast(data.statement, { type: "error" });
                    }
                    this.contest_mode = data.contest_mode;
                    this.limit = false;
                });
        },

        /**
         * Restore the locally saved draft. Only when the server didn't hand us code (i.e. not viewing
         * a past submission), so an explicit /:solution_id link always shows that submission.
         */
        restoreDraft (serverSource: any): void {
            const key = draftKey(this.$route.params);
            this.draftKey = key;
            const viewingSolution = !!this.$route.params.solution_id;
            this.draftReady = !!key && !viewingSolution;
            if (!this.draftReady || (typeof serverSource === "string" && serverSource.trim()) || (serverSource && typeof serverSource !== "string")) {
                return;
            }
            const draft = loadDraft(key!);
            if (!draft || !draft.code.trim()) {
                return;
            }
            this.source_code = draft.code;
            this.$store.commit("setCodeInfo", { code: draft.code });
            if (!isNaN(draft.language) && draft.language >= 0 && Boolean(2 ** draft.language & (~this.langmask))) {
                this.source_code_language = draft.language;
            }
            toast("已恢复你上次在本题编辑的代码", {
                type: "info",
                duration: 8000,
                action: {
                    label: "清空",
                    onClick: () => {
                        removeDraft(key!);
                        this.source_code = "";
                        this.$store.commit("setCodeInfo", { code: "" });
                    }
                }
            });
        },

        scheduleDraftSave (): void {
            if (this.draftReady) {
                (this as any).draftSaver();
            }
        },

        saveDraftNow (): void {
            if (this.draftReady && this.draftKey) {
                saveDraft(this.draftKey, this.$store.getters.code || "", parseInt(this.$store.getters.language));
            }
        },

        flushDraft (): void {
            const saver = (this as any).draftSaver;
            if (saver) {
                saver.flush();
            }
        },

        /** Ctrl+Enter / Cmd+Enter submits from anywhere on the page, including inside either editor. */
        onSubmitHotkey (e: KeyboardEvent): void {
            if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.isComposing) {
                return;
            }
            if (this.contest_mode || this.limit || !this.original_id) {
                return;
            }
            // Leave modals (test run input, confirm dialog) alone.
            if (document.querySelector(".ui.modal.visible.active")) {
                return;
            }
            e.preventDefault();
            e.stopPropagation();
            if (this.submitDisabled) {
                return;
            }
            this.do_submit();
        },

        escapeParameter (val: any): void {
            for (const i in val) {
                if (Object.prototype.hasOwnProperty.call(val, i) && typeof val[i] === "undefined") {
                    delete val[i];
                }
            }
        },

        markdownInitHandler (thisObj: any, url: string, attribute: string): void {
            const that: any = this;
            // Problem images are referenced from the markdown as ![..](name); skip the request when
            // this section has no image at all (the common case) instead of always firing 4 requests.
            const content = (that.original_content && that.original_content[attribute]) || "";
            if (!/!\[|<img/i.test(content)) {
                return;
            }
            this.axios.get(url).then(({ data }) => {
                if (data.status === "OK") {
                    thisObj.__image = {};
                    _.forEach(data.data, val => {
                        thisObj.__image[val.name] = val.data;
                        that.rendered_original[attribute] = thisObj.render(that.original_content[attribute] || "");
                        that.applyProblemLang();
                    });
                }
            });
        },

        markdownItRender (): void {
            const that: any = this;
            const id = this.original_id;
            const descriptionMarkdownIt = that.descriptionMarkdownIt = markdownIt.newInstance("description", that.original_id);
            const inputMarkdownIt = that.inputMarkdownIt = markdownIt.newInstance("input", that.original_id);
            const outputMarkdownIt = that.outputMarkdownIt = markdownIt.newInstance("output", that.original_id);
            const hintMarkdownIt = that.hintMarkdownIt = markdownIt.newInstance("hint", that.original_id);
            this.markdownInitHandler(descriptionMarkdownIt, `/api/photo/description/${id}`, "description");
            this.markdownInitHandler(inputMarkdownIt, `/api/photo/input/${id}`, "input");
            this.markdownInitHandler(outputMarkdownIt, `/api/photo/output/${id}`, "output");
            this.markdownInitHandler(hintMarkdownIt, `/api/photo/hint/${id}`, "hint");
            Fingerprint2.get((components) => {
                const values = components.map(el => el.value);
                this.fingerprintRaw = Fingerprint2.x64hash128(values.join(""), 31);
                this.axios.get("/api/status/ip")
                    .then((response: { data: any; }) => {
                        const { data } = response;
                        const ip = data.ip;
                        values.push(ip);
                        that.fingerprint = Fingerprint2.x64hash128(values.join(""), 31);
                    });
            });

            this.rendered_original = {
                description: descriptionMarkdownIt.render(this.description || ""),
                input: inputMarkdownIt.render(this.input || ""),
                output: outputMarkdownIt.render(this.output || ""),
                hint: hintMarkdownIt.render(this.hint || "")
            };
            this.applyProblemLang();
        },

        /**
         * 按「中英对照 / 中文 / English」拼出显示的标题和各段题面。译文用原文同一个 markdownIt 实例渲染
         * （与原文同一条渲染路径，题面图片引用也能解析）；没有译文的字段只显示原文。
         */
        applyProblemLang (): void {
            const that: any = this;
            const mode = problemLangState.mode;
            const i18n: ProblemI18n = this.problem_i18n || {};
            this.temp_title = titleFor(this.original_title, i18n, mode);
            for (const field of ["description", "input", "output", "hint"] as const) {
                const md = that[`${field}MarkdownIt`];
                const render = (text?: string) => (text && md ? md.render(text) : undefined);
                const blocks = orderBlocks(this.rendered_original[field] || "",
                    render(i18n.zh && i18n.zh[field]), render(i18n.en && i18n.en[field]), mode);
                that[field] = joinHtmlBlocks(blocks);
            }
        },

        switch_screen (): void {
            this.single_page = !this.single_page;
            document.documentElement.scrollTop = 0;
            let attribute = "";
            if (this.single_page) {
                attribute = "none";
            }
            $(".topmenu").css({
                borderBottom: attribute,
                boxShadow: attribute
            });
        },

        codeTooShort (options: any, next: any): number {
            const ret: number = this.$store.getters.code.length;
            if (ret < 15) {
                this.confirm_text += "<h2><div style=\"text-align: center;\">代码过短</div></h2>";
            }
            if (typeof next === "function") {
                next();
            }
            return ret;
        },

        isCLanguage (options?: any, next?: any): boolean {
            const languageName = require("../../type/index.json").language_name.local;
            const cRegex = /C[A-Za-z0-9]+$/;
            const ret = cRegex.test(languageName[this.$store.getters.language]);
            if (typeof next === "function") {
                next();
            }
            return ret;
        },

        checkCppButInCLanguage (options: any, next: any): boolean {
            const code = this.$store.getters.code;
            const cppRegex = /#include[\s]+?[<"][a-zA-Z]{1,20}[>"]/;
            let ret;
            if ((ret = cppRegex.test(code) && this.isCLanguage())) {
                this.confirm_text += "<h2><div style=\"text-align: center;\">您提交的代码包含C++的头文件，而您选择的语言为C。是否提交?</div></h2>";
            }
            if (typeof next === "function") {
                next();
            }
            return ret;
        },

        initConfirms (options: any, next: any): void {
            this.confirm_text = "";
            if (typeof next === "function") {
                next();
            }
        },

        ModalPopup (options: any, next: any): void {
            if (this.confirm_text && this.confirm_text.length) {
                $modal.modal({
                    offset: 400,
                    onApprove: next
                }).modal("show");
            }
            else {
                next();
            }
        },

        do_submit (): void {
            if (!(this as any).$socket.connected) {
                toast(WEBSOCKET_NOT_READY, { type: "error" });
                return;
            }
            debouncedSubmit.call(this);
        },

        presubmit (): void {
            const that = this;
            const params: any = this.$route.params;
            const submitLanguage = parseInt(this.$store.getters.language);
            if (!this.checkJava(submitLanguage)) {
                return;
            }
            let type = "problem";
            if (!isNaN(params.contest_id)) {
                type = "contest";
            }
            else if (!isNaN(params.topic_id)) {
                type = "topic";
            }
            this.submitDisabled = true;
            this.runKind = "submit";
            this.solutionId = 0;
            this.judgeInfoText = "已提交，等待任务分配";
            this.$nextTick(() => {
                const $progressResult = $("#progress");
                this.setResultBar($progressResult, 0, "active");
            });
            this.startResultFallback();
            const postdata = {
                id: params.problem_id,
                cid: params.contest_id,
                tid: params.topic_id,
                pid: params.num,
                input_text: this.test_run_sampleinput,
                language: submitLanguage,
                source: this.$store.getters.code,
                share: this.$store.getters.share,
                type: type,
                fingerprintRaw: that.fingerprintRaw,
                fingerprint: that.fingerprint,
                userAgent: window.navigator.userAgent
            };
            this.state = 0;
            (this as any).$socket.emit("submit", {
                submission_id: "",
                val: postdata
            });
        },

        error_callback (data: any): void {
            toast(data.statement, { type: "error" });
            this.stopResultFallback();
            this.submitDisabled = false;
            this.resume();
            if (this.runKind === "test") {
                this.testRunInfoText = "";
            }
            else {
                this.judgeInfoText = "";
            }
        },

        /**
         * Safety net for a normal submission: if no final result has reached the page after 15s (e.g. the
         * websocket reconnected while judging), re-enable the buttons and fetch the result over HTTP instead,
         * so the page never stays stuck on a grey button that only a refresh fixes.
         */
        startResultFallback (): void {
            this.stopResultFallback();
            this.resultFallbackTimer = setTimeout(() => {
                if (this.state >= 4) {
                    return;
                }
                this.submitDisabled = false;
                let tries = 0;
                this.resultPollTimer = setInterval(() => {
                    if (this.state >= 4 || ++tries > 30) {
                        this.stopResultFallback();
                        if (this.state < 4 && this.runKind === "submit") {
                            this.judgeInfoText = "还没有拿到判题结果，请稍后到“历史”查看这次提交。";
                        }
                        return;
                    }
                    if (!this.solutionId) {
                        return;
                    }
                    this.axios.get(`/api/solution/info/${this.solutionId}`)
                        .then(({ data }) => {
                            if (data && data.data && `${data.data.solution_id || this.solutionId}` === `${this.solutionId}`) {
                                this.wsresult(data.data);
                                this.wsfs_result(data.data);
                            }
                        })
                        .catch(() => undefined);
                }, 2000);
            }, 15000);
        },

        // Drive the result bar directly instead of through Semantic's progress module. Re-initialising that module on
        // every judge update (progress({ percent })) left the previous instance's transition-end callback bound; with
        // the fast v2 judger the final result arrives while the 40% animation is still running, and that stale
        // callback then reset the state and auto-applied "success" — a wrong answer showed a green bar.
        setResultBar ($bar: any, percent: number, state: "active" | "success" | "error" | "warning"): void {
            $bar.removeClass("active success error warning").addClass(state).attr("data-percent", percent);
            $bar.children(".bar").css("width", `${percent}%`).children(".progress").text(`${percent}%`);
        },
        stopResultFallback (): void {
            if (this.resultFallbackTimer) {
                clearTimeout(this.resultFallbackTimer);
                this.resultFallbackTimer = 0;
            }
            if (this.resultPollTimer) {
                clearInterval(this.resultPollTimer);
                this.resultPollTimer = 0;
            }
        },

        resume (): void {
            if (--this.resume_time <= 0) {
                this.submitDisabled = false;
                clearInterval(handlerInterval);
            }
            else {
                handlerInterval = setTimeout(this.resume, 1000);
            }
        },

        checkJava (submitLanguage: number): boolean {
            let code;
            switch (submitLanguage) {
            case 3:
            case 23:
            case 24:
            case 27:
                code = this.$store.getters.code;
                if (code.indexOf("Main") === -1 || code.indexOf("main") === -1 || code.indexOf("package") !== -1) {
                    toast("Java语言提交时必须使用Main作为主类\n使用static main作为入口函数\n并且不能存在包名(如package helloworld)", { type: "warning" });
                    return false;
                }
                return true;
            default:
                return true;
            }
        },

        pre_test_run (): void {
            debouncedPreTestRun.call(this);
        },

        test_run (): void {
            const that = this;
            const params: any = this.$route.params;
            $("#out").html("样例输出为:\n" + this.sampleoutput);
            if (that.test_run_sampleinput && that.test_run_sampleinput.length > 1000) {
                toast("测试运行输入用例长度不能超过1000字!", { type: "warning" });
                return;
            }
            if (handlerInterval) window.clearInterval(handlerInterval);
            if (this.$store.getters.code.length < 10) {
                toast("too short!", { type: "warning" });
                return;
            }
            let type = "problem";
            if (!isNaN(params.contest_id)) {
                type = "contest";
            }
            else if (!isNaN(params.topic_id)) {
                type = "topic";
            }
            this.hide_warning = true;
            let postdata;
            if (typeof (this as any).$socket === "object") {
                postdata = {
                    id: -Math.abs(parseInt(params.problem_id)) || -Math.abs(this.original_id),
                    cid: -Math.abs(parseInt(params.contest_id)) || null,
                    tid: -Math.abs(parseInt(params.topic_id)) || null,
                    pid: params.num,
                    share: this.share,
                    input_text: this.test_run_sampleinput,
                    language: this.$store.getters.language,
                    source: this.$store.getters.code,
                    type: type,
                    fingerprint: that.fingerprint,
                    fingerprintRaw: that.fingerprintRaw
                };
            }
            this.state = 0;
            this.runKind = "test";
            this.solutionId = 0;
            this.stopResultFallback();
            this.testRunInfoText = "已提交，等待判题";
            this.$nextTick(() => {
                const $testRunProgress = $("#test_run_progress");
                this.setResultBar($testRunProgress, 0, "active");
            });
            (this as any).$socket.emit("submit", {
                submission_id: "",
                val: postdata
            });

            this.submitDisabled = true;
            this.resume_time = 20;
            handlerInterval = setTimeout(that.resume, 1000);
            $("#test_run_modal").modal("set").clickaway();
        },

        submissionDataUpdateByHTTPRequest (solutionId: number): void {
            let prevCancelToken: CancelTokenSource | null = null;
            this.judgeInfoText = "已分配至远程判题机判题";
            const intervalId = setInterval(() => {
                if (prevCancelToken !== null) {
                    prevCancelToken.cancel();
                }
                this.axios.get(`/api/solution/info/${solutionId}`, {
                    cancelToken: (prevCancelToken = (this.axios as any).CancelToken.source()).token
                })
                    .then(response => {
                        if (response && response.data) {
                            const data = response.data;
                            prevCancelToken = null;
                            this.wsresult(data.data);
                            this.wsfs_result(data.data);
                            if (data.data.state > 3) {
                                clearInterval(intervalId);
                            }
                        }
                    })
                    .catch(reason => {
                        if (reason && reason.data && reason.data.statement) {
                            console.warn(reason.data.statement);
                        }
                        else if (reason && reason.data) {
                            console.error(reason.data);
                        }
                        else {
                            console.error(reason);
                        }
                    });
            }, 1000);
        },

        registerSocketListener (): void {
            const sockets = (this as any).sockets;
            sockets.subscribe("judge:solution_id", (data: any) => {
                this.solutionId = data.solution_id;
            });
            sockets.subscribe("result", (data: any) => {
                if (`${data.solution_id}` !== `${this.solutionId}`) {
                    return;
                }
                this.wsresult(data);
                this.wsfs_result(data);
            });
            sockets.subscribe("reject_submit", this.error_callback);
            sockets.subscribe("remoteJudge", (data: any) => {
                this.submissionDataUpdateByHTTPRequest(data.solutionId);
            });
        },

        wsresult (data: any): void {
            // let res = data.split(',');
            const judgeResult = [
                "等待",
                "等待重判",
                "编译中",
                "运行并评判",
                "答案正确",
                "格式错误",
                "答案错误",
                "时间超限",
                "内存超限",
                "输出超限",
                "运行错误",
                "编译错误",
                "编译成功",
                "运行完成",
                "已加入队列",
                "提交被拒绝",
                "系统错误",
                ""
            ];
            const that = this;
            const status = parseInt(data.state);
            if (status < this.state) {
                return;
            }
            this.state = status;
            let compileInfo = data.compile_info;
            const passPoint = data.pass_point;
            const time = data.time;
            const memory = data.memory;
            const sim = data.sim;
            const simSourceID = data.sim_s_id;
            const passRate = (data.pass_rate ? data.pass_rate : 0) * 100;
            const totalPoint = parseInt(data.total_point) || 0;
            const failPoint = parseInt(data.fail_point) || 0;
            // 判题机会跑完所有测试点：pass_point 是通过的个数，不是出错的位置。
            // 新判题机会给出第一个没通过的点（fail_point）；没有时只显示通过几个，不再猜位置
            const failText = (result: string): string => {
                const rate = `通过率:${Math.round(passRate * 10) / 10}%`;
                if (totalPoint <= 0) return `${result} ${rate}`;
                const counts = `通过 ${passPoint}/${totalPoint} 个测试点 ${rate}`;
                return failPoint > 0 ? `在第${failPoint}个测试点发生 ${result} ${counts}` : `${result} ${counts}`;
            };
            const isTestRun = this.runKind === "test";
            const $progressResult = isTestRun ? $("#test_run_progress") : $("#progress");
            const $compileHeader = isTestRun ? $(".test-run-compile") : $("#right-side .compile.header");
            const $warningMessage = isTestRun ? $(".test-run-warning") : $("#right-side .warning.message");
            const setText = (text: string): void => {
                if (isTestRun) {
                    this.testRunInfoText = text;
                }
                else {
                    this.judgeInfoText = text;
                }
            };
            if (this.timeInterval > 0) {
                clearInterval(this.timeInterval);
            }
            if (status > 3) {
                this.stopResultFallback();
                this.submitDisabled = false;
                this.resume();
            }
            else {
                const timeLimit = this.time;
                this.timeInterval = setTimeout(() => {
                    const hint = "超出两倍时限，你的程序可能已经超时。请稍后再来查看结果，或到“历史”查询你的提交。";
                    const current = isTestRun ? this.testRunInfoText : this.judgeInfoText;
                    if (this.state < 4 && !current.includes(hint)) {
                        setText(current + hint);
                    }
                }, timeLimit * 1000 * 2);
            }
            if (status > 4 && status !== 13) {
                $("#right-side").transition("shake");
            }
            if (status === 0) {
                setText(judgeResult[status]);
                // setTimeout("frush_result(" + runner_id + ")", 250);
                this.setResultBar($progressResult, 20, "active");
            }
            else if (status === 2) {
                setText(judgeResult[status]);
                // setTimeout("frush_result(" + runner_id + ")", 250);
                this.setResultBar($progressResult, 40, "active");
            }
            else if (status === 3) {
                setText(`${judgeResult[status]} 已通过测试点:${passPoint}  通过率:${passRate.toString().substring(0, 3)}%`);
                // setTimeout("frush_result(" + runner_id + ")", 250);
                this.setResultBar($progressResult, 40, "active");
            }
            else if (status === 4) {
                // count=0;
                let str = judgeResult[status] + " 内存使用:" + memory + "KB 运行时间:" + time + "ms";
                if (sim && this.showSim) {
                    str += " 触发判重 与运行号: " + simSourceID + "代码重复 重复率:" + sim + "%";
                }
                setText(str);
                this.setResultBar($progressResult, 100, "success");
                const contestID = parseInt(this.$route.params.contest_id);
                if (!isNaN(contestID) && contestID > 1000) {
                    that.axios.get(`/api/contest/rest/${contestID}`)
                        .then(({ data }) => {
                            const json = data.data;
                            for (const i of json) {
                                for (const j in i) {
                                    if (Object.prototype.hasOwnProperty.call(i, j) && i[j] === null) {
                                        i[j] = 0;
                                    }
                                }
                            }

                            setTimeout(function () {
                                $(".mainwindow")
                                    .removeClass("five")
                                    .removeClass("wide")
                                    .removeClass("container")
                                    .removeClass("ui")
                                    .html("")
                                    .animate({ width: 0, borderRadius: 0, padding: 0 });
                            }, 500);
                            let str = "<a class='item'><h3>剩下未完成的题目</h3></a>";
                            if (json.length === 0) {
                                str += "<a class='item'><h2>恭喜AK</h2>";
                            }
                            else {
                                json.sort(function (a: any, b: any) {
                                    if (a.pnum > b.pnum) return 1;
                                    else if (parseInt(a.pnum) === parseInt(b.pnum)) return 0;
                                    else return -1;
                                });
                            }
                            for (const i in json) {
                                if (Object.prototype.hasOwnProperty.call(json, i)) {
                                    str += "<a class='item' href='" + `/contest/problem/${contestID}/${json[i].pnum}` + "'><div class='ui small teal label'>通过:&nbsp;" + json[i].accepted + "</div><div class='ui small label'>提交:&nbsp;" + json[i].submit + "</div>" + json[i].pnum + " . " + json[i].title + "</a>";
                                }
                            }
                            const plainHTML = "<div id=\"next_problem\"><div class=\"ui massive vertical menu\" style=\"position:relative;float:left;margin-left:20px\">" + str + "</div></div>";
                            const $acMenu = $(".ui.massive.vertical.menu");
                            if ($acMenu.length === 0) {
                                $("#total_control").append(plainHTML);
                            }
                            else {
                                $acMenu.html(str).fadeIn();
                            }
                        });
                }
            }
            else if (status === 5 || status === 6) {
                setText(failText(judgeResult[status]));
                this.setResultBar($progressResult, 100, "error");
            }
            else if (status === 13) {
                if (typeof compileInfo !== "undefined") compileInfo = this.nl2br(compileInfo);
                else compileInfo = "";
                setText(`${judgeResult[status]} 内存使用:${memory}KB 运行时间:${time}ms`);
                compileInfo = compileInfo.split(" ").join("&nbsp;");
                if (compileInfo && compileInfo.trim().length > 0) {
                    $compileHeader.html("<br>" + compileInfo);
                    $warningMessage.show();
                }
                this.setResultBar($progressResult, 100, "warning");
            }
            else {
                if (typeof compileInfo !== "undefined") compileInfo = "<br>" + this.convertHTML(compileInfo);
                else compileInfo = "";
                setText(status === 11 ? judgeResult[status] : failText(judgeResult[status]));
                if (compileInfo.length > 0) {
                    $compileHeader.html(compileInfo);
                    $warningMessage.show();
                }
                this.setResultBar($progressResult, 100, "warning");
            }
        },

        wsfs_result (data: any): void {
            if (typeof data === "undefined" || data === null) {
                console.warn("Function wsfs_result receive illegal data");
                return;
            }
            const state = data.state;
            const testRunResult = data.test_run_result;
            const compileInfo = data.compile_info;
            // let compileInfo = this.convertHTML(data["compile_info"]);
            if (state >= 4) {
                if (testRunResult || compileInfo) {
                    $("#out").text("运行结果:\n" + (testRunResult || "") + (compileInfo || ""));
                }
            }
        },

        nl2br (str: string, is_xhtml?: boolean): string {
            const breakTag = (is_xhtml || typeof is_xhtml === "undefined") ? "<br />" : "<br>";
            return (str + "").replace(/([^>\r\n]?)(\r\n|\n\r|\r|\n)/g, "$1" + breakTag + "$2");
        }
    }
});
</script>

<style>
    /* 中英对照：题面里的第二块与第一块之间留出分隔（块由 v-html 插入，须为全局样式） */
    .problem-i18n-block + .problem-i18n-block {
        margin-top: 0.8em;
        padding-top: 0.8em;
        border-top: 1px dashed rgba(127, 127, 127, 0.35);
    }
</style>

<style scoped>
    .ui.modal {
        top: 3%;
    }

    script {
        display: none;
    }

    .not-compile {
        display: none;
    }

    .sample_input {
        color: #ad1457;
    }

    .sample_output {
        color: #ad1457;
    }

    .following.bar.title.light.fixed {
        top: 40px;
        transition: top 0.4s;
    }

    .following.bar.title {
        top: 60px;
        transition: top 0.4s;
    }

    .ui.vertical.center.aligned.grid {
        padding-top: 1em;
        padding-bottom: 2em;
    }

    .row.no.padding {
        padding-top: 0em;
        padding-bottom: 0em;
    }

    .main.submit.layout img {
        display: block;
        margin-left: auto;
        margin-right: auto;
    }
    div {
        transition: all 0.5s;
    }

    .code {
        width: 50%;
        white-space: pre-wrap;
        border: solid lightgrey 1px
    }
</style>
