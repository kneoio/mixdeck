<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import DjName from '@/components/dj/DjName.vue'
import DjsBackground from '@/components/dj/DjsBackground.vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { fetchDjs, type PublicDj } from '@/services/djsApi'
import { useAuthStore } from '@/stores/auth'

const { t, locale } = useI18n()
const route = useRoute()
const auth = useAuthStore()
const slug = computed(() => String(route.params.slugName || ''))
const directory = ref<PublicDj[]>([])
const loading = ref(true)
const failed = ref(false)
const retry = ref(0)
const search = ref('')
const language = ref('')
const label = ref('')
const visible = ref(12)
const languageNames = computed(() => new Intl.DisplayNames([locale.value], { type: 'language' }))
function languageName(tag: string) {
  try { return languageNames.value.of(tag.replace(/_/g, '-')) || tag } catch { return tag }
}
const languages = computed(() => [...new Set(directory.value.flatMap(d => d.languages))]
  .sort((a, b) => languageName(a).localeCompare(languageName(b))))
const labels = computed(() => [...new Set(directory.value.flatMap(d => d.labels))].sort())
const results = computed(() => {
  const term = search.value.trim().toLowerCase()
  return directory.value.filter(d => (!language.value || d.languages.includes(language.value))
    && (!label.value || d.labels.includes(label.value))
    && [d.name, d.slugName, d.description, ...d.labels].some(text => text.toLowerCase().includes(term)))
})
watch([search, language, label], () => { visible.value = 12 })
const expanded = ref('')
const missing = ref(false)
watch([slug, directory], async ([key, rows]) => {
  if (loading.value || failed.value) return
  const index = rows.findIndex(dj => dj.slugName === key)
  missing.value = !!key && index < 0
  expanded.value = index < 0 ? '' : key
  if (index >= 0) {
    visible.value = Math.max(visible.value, index + 1)
    await nextTick()
    document.getElementById('dj-' + key)?.scrollIntoView({ block: 'center' })
  }
})
watch(retry, async (_, __, cleanup) => {
  const controller = new AbortController()
  cleanup(() => controller.abort())
  loading.value = true
  failed.value = false
  try {
    const rows = await fetchDjs(controller.signal)
    if (!controller.signal.aborted) directory.value = rows
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}, { immediate: true })

function accent(dj?: PublicDj) {
  const color = dj?.look?.color || ''
  return /^#[0-9a-f]{6}$/i.test(color) ? color : '#76eddf'
}
const colors = computed(() => directory.value.map(accent))

// The page takes the color of the DJ in hand: hovered, opened, or mid-screen on a touch device.
const hovered = ref('')
const centered = ref('')
const turn = ref(0)
const active = computed(() => directory.value.find(d => d.slugName === (hovered.value || expanded.value || centered.value)))
const focus = computed(() => active.value ? accent(active.value) : '')
const glow = computed(() => focus.value || colors.value[turn.value % (colors.value.length || 1)] || '#76eddf')

const cards = ref<HTMLElement[]>([])
let observer: IntersectionObserver | undefined
let timer = 0
watch(cards, (list) => {
  observer?.disconnect()
  list.forEach(el => observer?.observe(el))
}, { deep: true, flush: 'post' })
onMounted(() => {
  timer = window.setInterval(() => turn.value++, 2600)
  if (!window.matchMedia('(hover: none)').matches) return
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const key = (entry.target as HTMLElement).dataset.slug || ''
      if (entry.isIntersecting) centered.value = key
      else if (centered.value === key) centered.value = ''
    }
  }, { rootMargin: '-40% 0px -56% 0px' })
  cards.value.forEach(el => observer!.observe(el))
})
onBeforeUnmount(() => {
  clearInterval(timer)
  observer?.disconnect()
})

async function toggle(key: string) {
  expanded.value = expanded.value === key ? '' : key
  await nextTick()
  if (expanded.value) document.getElementById('dj-' + key)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}
</script>

<template>
  <div class="directory" :style="{ '--glow': glow }">
    <DjsBackground :colors="colors" :focus="focus" />
    <nav>
      <RouterLink class="logo" to="/">MIXPLA</RouterLink>
      <RouterLink v-if="auth.isAuthenticated" class="portal" to="/mixdeck">{{ t('djs.portal') }} ↗</RouterLink>
    </nav>
    <main>
      <header class="hero">
        <h1>{{ t('djs.title') }}</h1>
      </header>
      <div class="filters">
        <input v-model="search" type="search" :placeholder="t('djs.search')" :aria-label="t('djs.search')" />
        <select v-model="language" :aria-label="t('djs.languages')">
          <option value="">{{ t('djs.languages') }}</option>
          <option v-for="tag in languages" :key="tag" :value="tag">{{ languageName(tag) }}</option>
        </select>
        <select v-if="labels.length" v-model="label" :aria-label="t('djs.labels')">
          <option value="">{{ t('djs.labels') }}</option>
          <option v-for="tag in labels" :key="tag">{{ tag }}</option>
        </select>
      </div>
      <p v-if="missing" class="notice" role="status">{{ t('djs.missing') }}</p>
      <p v-if="loading" class="notice" role="status">{{ t('djs.loading') }}</p>
      <div v-else-if="failed" class="notice" role="alert">
        <p>{{ t('djs.failed') }}</p>
        <button class="neon" @click="retry++">{{ t('djs.retry') }}</button>
      </div>
      <div v-else-if="!results.length" class="notice" role="status">
        <p>{{ t('djs.empty') }}</p>
        <button v-if="directory.length" class="neon" @click="search = language = label = ''">{{ t('djs.clear') }}</button>
      </div>
      <template v-else>
        <div class="wall">
          <article v-for="dj in results.slice(0, visible)" :key="dj.slugName" :id="'dj-' + dj.slugName"
            ref="cards" :data-slug="dj.slugName" class="card"
            :class="{ expanded: expanded === dj.slugName, lit: active?.slugName === dj.slugName }"
            :style="{ '--accent': accent(dj), '--len': Math.max(6, dj.name.length) }"
            @pointerenter="$event.pointerType === 'mouse' && (hovered = dj.slugName)"
            @pointerleave="hovered = ''">
            <h2><DjName :key="String(expanded === dj.slugName)" :name="dj.name" v-bind="dj.look || {}" :color="accent(dj)" /></h2>
            <div class="equalizer" aria-hidden="true">
              <i v-for="n in 16" :key="n" :style="{ animationDuration: `${0.7 + (n * 7 % 11) / 12}s`, animationDelay: `${-(n * 5 % 13) / 7}s` }" />
            </div>
            <div class="tags">{{ dj.languages.map(languageName).join(' · ') }}</div>
            <p v-if="expanded !== dj.slugName && dj.description" class="excerpt">{{ dj.description }}</p>
            <div :id="'profile-' + dj.slugName" v-show="expanded === dj.slugName" class="details">
              <p v-if="dj.description">{{ dj.description }}</p>
            </div>
            <div class="labels"><span v-for="tag in dj.labels" :key="tag">{{ tag }}</span></div>
            <button type="button" class="toggle" :aria-expanded="expanded === dj.slugName"
              :aria-controls="'profile-' + dj.slugName" @click="toggle(dj.slugName)">
              {{ expanded === dj.slugName ? t('djs.close') : t('djs.profile') }}
              <span aria-hidden="true">{{ expanded === dj.slugName ? '−' : '+' }}</span>
            </button>
          </article>
        </div>
        <button v-if="visible < results.length" class="neon more" @click="visible += 12">{{ t('djs.more') }}</button>
      </template>
    </main>
  </div>
</template>

<style scoped>
:global(html:has(.directory)), :global(body:has(.directory)) { background: #050505; }
.directory { background: #050505; color: #f5f5f5; min-height: 100dvh; padding: 0 clamp(12px, 4vw, 48px) 64px; overflow-wrap: anywhere; }
nav, main { position: relative; max-width: 1200px; margin: auto; }
nav { display: flex; justify-content: center; align-items: center; padding: 24px 0 8px; }
a { color: inherit; text-decoration: none; }
.logo { font: 700 clamp(1.1rem, 2vw, 1.6rem) Kaylon, sans-serif; letter-spacing: .24em; color: #c0c0c0; }
.portal { position: absolute; inset-inline-end: 0; font: 600 14px Goldman, sans-serif; color: #70f4ea; }
.hero { display: flex; align-items: center; justify-content: center; min-height: min(38vh, 340px); text-align: center; }
h1, h2 { font-family: Goldman, sans-serif; line-height: 1.1; margin: 0; }
h1 { font-size: clamp(40px, 9vw, 112px); color: #fff; transition: text-shadow 1.2s;
  text-shadow: 0 0 6px var(--glow), 0 0 18px var(--glow), 0 0 42px var(--glow), 0 0 90px var(--glow), 0 2px 3px #000; }
.filters { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin-bottom: 32px; }
input, select, button { font: inherit; color: inherit; min-width: 0; }
input, select, .neon { background: #050505d9; border: 1px solid color-mix(in srgb, var(--glow) 70%, #000); border-radius: 999px; padding: 11px 18px; transition: border-color .6s, box-shadow .6s;
  box-shadow: 0 0 10px color-mix(in srgb, var(--glow) 35%, transparent), inset 0 0 8px color-mix(in srgb, var(--glow) 25%, transparent); }
input { flex: 0 1 360px; }
select { flex: 0 1 200px; }
:focus-visible { outline: 2px solid var(--accent, var(--glow)); outline-offset: 2px; }
.neon { cursor: pointer; font-weight: 700; letter-spacing: .08em; }
.more { display: block; margin: 36px auto 0; padding: 14px 34px; }
.notice { text-align: center; text-shadow: 0 0 6px #000; }
.wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); grid-auto-flow: dense; gap: 20px; }
.card { container-type: inline-size; position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; min-width: 0; padding: 24px 14px 14px; border-radius: 18px; scroll-margin: 16px;
  border: 1px solid color-mix(in srgb, var(--accent) 55%, #000);
  background: radial-gradient(120% 80% at 50% 0, color-mix(in srgb, var(--accent) 24%, transparent), transparent 70%), #07070ae0;
  box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 28%, transparent);
  transition: transform .25s ease; }
.card::before { content: ''; position: absolute; inset: -1px; border-radius: inherit; border: 2px solid var(--accent); opacity: 0; pointer-events: none; transition: opacity .25s;
  box-shadow: 0 0 10px var(--accent), 0 0 30px var(--accent), inset 0 0 22px color-mix(in srgb, var(--accent) 55%, transparent); }
.card.lit, .card:focus-within { transform: translateY(-4px); }
.card.lit::before, .card:focus-within::before, .card.expanded::before { opacity: 1; }
h2 { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 62px; white-space: nowrap; font-size: clamp(14px, 105cqi / var(--len), 38px); }
.equalizer { display: flex; align-items: flex-end; justify-content: center; gap: 3px; height: 30px; width: 100%; margin: 12px 0; }
.equalizer i { flex: 0 1 6px; height: 100%; border-radius: 3px; background: var(--accent); box-shadow: 0 0 6px var(--accent); transform-origin: bottom; transform: scaleY(.2); animation: bounce 1s ease-in-out infinite alternate; }
.card:not(.lit, .expanded) .equalizer { opacity: .55; }
@keyframes bounce { from { transform: scaleY(.12); } to { transform: scaleY(1); } }
.tags { color: #e0e0e0; font-size: .85rem; }
p { color: #cfced8; line-height: 1.6; }
.excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.labels { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin: auto 0 0; padding: 12px 0; }
.labels span { padding: 2px 10px; border-radius: 999px; font-size: .75rem; border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent); }
.toggle { cursor: pointer; background: none; border: 0; padding: 4px; font-size: .85rem; font-weight: 700; letter-spacing: .08em; color: color-mix(in srgb, var(--accent) 75%, #fff); }
.card:not(.expanded) .toggle::after { content: ''; position: absolute; inset: 0; border-radius: 18px; }
.card.expanded { grid-column: 1 / -1; padding-block: 44px 24px; }
.expanded h2 { min-height: 110px; font-size: clamp(24px, 105cqi / var(--len), 96px); }
.expanded .equalizer { height: 64px; max-width: 520px; }
.details { max-width: 60ch; }
.details p { white-space: pre-line; }
@media (max-width: 580px) {
  .hero { min-height: 30vh; }
  .filters { gap: 10px; }
  input { flex-basis: 100%; }
  select { flex: 1 1 40%; }
  .wall { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .equalizer i { animation: none; transform: scaleY(.5); }
  .card, .card::before, h1 { transition: none; }
}
</style>
