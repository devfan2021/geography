<script setup lang="ts">
import { computed } from 'vue'
const props = withDefaults(defineProps<{ value: number; label?: string; size?: number; color?: string }>(), {
  label: '', size: 108, color: '#1f6f5c',
})
const r = 44, c = 2 * Math.PI * r
const pct = computed(() => Math.max(0, Math.min(100, props.value || 0)))
const offset = computed(() => c * (1 - pct.value / 100))
</script>

<template>
  <div class="ring-wrap" :style="{ width: size + 'px', height: size + 'px', flexBasis: size + 'px' }">
    <svg :width="size" :height="size" viewBox="0 0 108 108">
      <circle cx="54" cy="54" :r="r" fill="none" stroke="#e7dfcd" stroke-width="9" />
      <circle cx="54" cy="54" :r="r" fill="none" :stroke="color" stroke-width="9" stroke-linecap="round"
        :stroke-dasharray="c" :stroke-dashoffset="offset" style="transition: stroke-dashoffset .6s ease" />
    </svg>
    <div class="ring-center">
      <div>
        {{ Math.round(pct) }}%
        <small v-if="label">{{ label }}</small>
      </div>
    </div>
  </div>
</template>
