<template>
    <div class="ui mini basic buttons problem-lang-toggle" v-if="state.available" role="group" aria-label="题面语言">
        <button
            v-for="m in modes"
            :key="m.value"
            type="button"
            class="ui button"
            :class="{ active: state.mode === m.value }"
            :aria-pressed="state.mode === m.value ? 'true' : 'false'"
            @click="choose(m.value)">{{ m.label }}</button>
    </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { PROBLEM_LANG_MODES, ProblemLangMode, problemLangState, setProblemLangMode } from "@/lib/problemI18n";

/** 题面「中英对照 / 中文 / English」切换；当前题目没有译文时不显示 */
export default defineComponent({
    name: "ProblemLangToggle",
    data () {
        return {
            state: problemLangState,
            modes: PROBLEM_LANG_MODES
        };
    },
    methods: {
        choose (mode: ProblemLangMode): void {
            setProblemLangMode(mode);
        }
    }
});
</script>

<style scoped>
    .problem-lang-toggle {
        vertical-align: middle;
        margin: 4px 0 4px 8px !important;
    }
</style>
