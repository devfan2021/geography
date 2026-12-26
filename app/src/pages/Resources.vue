<script setup lang="ts">
import { resourceGroups } from '@/content'
import { useProgress } from '@/stores/progress'

const store = useProgress()
const total = resourceGroups.reduce((s, g) => s + g.items.length, 0)
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <div class="eyebrow">资料中心</div>
        <h1>原版资料库 · 共 {{ total }} 份 PDF</h1>
        <div class="sub">核心考点、培优卷、期末真题、模拟卷、考题猜想、考点串讲与速记清单都在这里；点击即可在站内阅读器打开（支持目录、全文搜索、缩放与断点续读）。</div>
      </div>
      <a class="btn" href="/resource/7%E4%B8%8A/" target="_blank">直接打开资源目录</a>
    </div>

    <div class="card tight mb-16" style="background: var(--gold-soft); border-color: #e6d2a8">
      <div class="small" style="color:#6d4a12">
        <b>阅读提示：</b>电子教科书（约 470 MB）与图册（约 245 MB）体积较大，请通过本地服务 <span class="mono">./serve.sh</span> 启动网站后再打开，阅读器会按需分片读取；直接双击 HTML（file://）无法分片加载。
      </div>
    </div>

    <section v-for="g in resourceGroups" :key="g.id">
      <div class="res-group-title">{{ g.title }}</div>
      <div class="small muted mb-12">{{ g.desc }}</div>
      <div class="grid grid-2">
        <router-link v-for="item in g.items" :key="item.rel" class="res-item" :to="`/reader?rel=${encodeURIComponent(item.rel)}`">
          <span class="res-ico">PDF</span>
          <div class="grow">
            <div class="rname">{{ item.name }}</div>
            <div class="rmeta">{{ item.tag }} · {{ item.size }} MB<template v-if="store.reader[item.rel]"> · 上次读到 P{{ store.reader[item.rel].page }}</template></div>
            <div class="tiny muted" style="margin-top:2px">{{ item.desc }}</div>
          </div>
          <span class="btn btn-sm">阅读 →</span>
        </router-link>
      </div>
    </section>
  </div>
</template>
