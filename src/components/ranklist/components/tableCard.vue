<template>
    <div class="ui bottom attached segment">
        <table style="width:100%" class="ui padded borderless selectable table">
            <thead>
            <tr>
                <th width="7%" class="center head">{{$t("rank")}}</th>
                <th width="10%" class="center head"><b>{{$t("user_id")}}</b></th>
                <th width="5%"></th>
                <th width="15%"><b>{{$t("nick")}}</b></th>
                <th width="53%" class="center head">{{$t("biography")}}</th>
                <th width="10%" class="center head" style="text-align: center"><b>{{$t("accept")}}</b></th>
            </tr>
            </thead>
            <tbody>
            <tr :key="key" v-for="(row,key,index) in contentPayload">
                <td class="center head">{{page*50+key+1}}</td>
                <td class="center head">
                    <router-link :to="`/user/${row.user_id}`">
                        {{row.user_id}}
                    </router-link>
                </td>
                <td>
                    <v-gravatar :hostname="$store.getters.gravatarCDN" :original-src="getAvatarURL(row)" class="ui avatar image" :email="row.email" :hash="row.email_hash" style="object-fit: cover;"></v-gravatar>
                </td>
                <td>
                    {{convertHTML(row.nick)}}
                </td>
                <td class="center head" v-html="row.biography"></td>
                <td class="center head" style="text-align: center">
                    <router-link :to="`/status?user_id=${row.user_id}&jresult=4`">{{row.solved || 0}}</router-link>
                </td>
            </tr>
            </tbody>
        </table>
    </div>
</template>

<script lang="ts">
import avatarMixin from "../../../mixin/avatarMixin";
import { Component, Mixins, Prop, Watch } from "vue-property-decorator";
import MarkdownWorkerMixin from "@/mixin/MarkdownWorkerMixin";
const renderedRows: WeakSet<object> = new WeakSet();

@Component
export default class TableCard extends Mixins(avatarMixin, MarkdownWorkerMixin) {
    @Prop({ default: () => [] }) content!: any[];
    @Prop({ default: 0 }) page!: number;
    contentPayload: any[] = [];

    @Watch("content")
    onContentChanged (val: any[]) {
        this.contentPayload = val;
        val.forEach(async (e: any) => {
            // the same row objects can come back in a later update; render each biography only once
            if (e && e.biography && !renderedRows.has(e)) {
                renderedRows.add(e);
                e.biography = await this.renderRawUserAsync(e.biography || "");
            }
        });
    }

    convertHTML (str: string) {
        const doc = document.createElement("div");
        doc.innerHTML = str;
        return doc.innerText;
    }
}
</script>

<style scoped>

</style>
