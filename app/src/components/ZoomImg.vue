<script setup lang="ts">
import { ref } from 'vue'
defineProps<{ src: string; alt?: string; cls?: string }>()
const open = ref(false)
</script>

<template>
  <img :src="src" :alt="alt || '题目配图'" :class="cls" loading="lazy" @click.stop="open = true" />
  <Teleport to="body">
    <div v-if="open" class="lightbox" @click="open = false">
      <img :src="src" :alt="alt || '题目配图'" />
    </div>
  </Teleport>
</template>
