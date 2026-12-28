<template>
  <header class="mix-header">
    <component :is="to ? RouterLink : 'div'" :to="to" class="mix-logo">MIXPLA</component>
    <slot />
  </header>
</template>

<script setup lang="ts">
// The logo row and page margins shared by the homepage and the DJ directory.
import { RouterLink } from 'vue-router'

defineProps<{ to?: string }>()
</script>

<style>
@font-face {
  font-family: 'Kaylon';
  src: url('/src/assets/fonts/kaylonbold.otf') format('opentype');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}

.mix-page {
  padding: 24px clamp(16px, 4vw, 48px);
}

.mix-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-bottom: 16px;
}

.mix-logo {
  font-family: 'Kaylon', 'Inter', sans-serif;
  font-weight: 700;
  letter-spacing: 0.24em;
  line-height: 1.6;
  font-size: clamp(1.1rem, 2vw, 1.6rem);
  color: #c0c0c0;
  padding: 0;
  text-decoration: none;
}
</style>
