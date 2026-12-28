<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import DjName from '@/components/dj/DjName.vue'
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

// Decorative record sleeves, with a stable accent for each DJ.
function accent(name: string) {
  const palette = ['#76eddf', '#ff96cd', '#ffa477', '#b9a2ff', '#d2f977']
  const hash = [...name].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0)
  return palette[hash % palette.length]
}
</script>

<template>
  <div class="directory">
    <nav>
      <RouterLink class="logo" to="/">MIXPLA</RouterLink>
      <RouterLink v-if="auth.isAuthenticated" to="/mixdeck">{{ t('djs.portal') }} ↗</RouterLink>
    </nav>
    <main>
      <h1>{{ t('djs.title') }}</h1>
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
      <p v-if="missing" role="status">{{ t('djs.missing') }}</p>
      <p v-if="loading" role="status">{{ t('djs.loading') }}</p>
      <div v-else-if="failed" role="alert">
        <p>{{ t('djs.failed') }}</p>
        <button @click="retry++">{{ t('djs.retry') }}</button>
      </div>
      <div v-else-if="!results.length" role="status">
        <p>{{ t('djs.empty') }}</p>
        <button v-if="directory.length" @click="search = language = label = ''">{{ t('djs.clear') }}</button>
      </div>
      <template v-else>
        <div class="gallery">
          <article v-for="dj in results.slice(0, visible)" :key="dj.slugName" :id="'dj-' + dj.slugName"
            class="card" :class="{ expanded: expanded === dj.slugName }"
            :style="{ '--accent': accent(dj.slugName) }">
            <div class="sleeve">
              <span aria-hidden="true" class="vinyl"></span>
              <h2><DjName :key="String(expanded === dj.slugName)" :name="dj.name" v-bind="dj.look || {}" :color="dj.look?.color || accent(dj.slugName)" /></h2>
            </div>
            <div class="tags">{{ dj.languages.map(languageName).join(' · ') }}</div>
            <p v-if="expanded !== dj.slugName" class="excerpt">{{ dj.description }}</p>
            <div :id="'profile-' + dj.slugName" v-show="expanded === dj.slugName" class="details">
              <p v-if="dj.description">{{ dj.description }}</p>
              <span v-if="dj.languages.length">{{ t('djs.spoken') }} · {{ dj.languages.join(', ') }}</span>
            </div>
            <div class="labels"><span v-for="tag in dj.labels" :key="tag">{{ tag }}</span></div>
            <button type="button" class="toggle" :aria-expanded="expanded === dj.slugName"
              :aria-controls="'profile-' + dj.slugName"
              @click="expanded = expanded === dj.slugName ? '' : dj.slugName">
              {{ expanded === dj.slugName ? t('djs.close') : t('djs.profile') }}
              <span aria-hidden="true">{{ expanded === dj.slugName ? '−' : '+' }}</span>
            </button>
          </article>
        </div>
        <button v-if="visible < results.length" @click="visible += 12">{{ t('djs.more') }}</button>
      </template>
    </main>
  </div>
</template>

<style scoped>
.directory { background: #0c0c12; color: #faf9ff; min-height: 100dvh; padding: 0 6vw 64px; overflow-wrap: anywhere; }
nav, main { max-width: 1152px; margin: auto; }
nav { display: flex; justify-content: space-between; align-items: center; padding: 26px 0; border-bottom: 1px solid #ffffff24; }
a { color: inherit; text-decoration: none; }
.logo { font: bold 20px Kaylon, sans-serif; letter-spacing: .24em; }
h1, h2 { font-family: Goldman, sans-serif; line-height: 1.1; }
h1 { margin: 52px 0 28px; font-size: clamp(36px, 6vw, 72px); }
.filters { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 32px; }
input, select, button { background: #191921; color: inherit; border: 1px solid #ffffff35; border-radius: 9px; padding: 12px 16px; font: inherit; min-width: 0; }
input { flex: 3 1 270px; }
select { flex: 1 1 140px; }
button { cursor: pointer; margin: 24px auto; display: block; }
.gallery { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 310px), 1fr)); gap: 22px; }
.card { display: flex; flex-direction: column; padding: 20px; background: #16161f; border: 1px solid #ffffff1a; border-radius: 16px; overflow: hidden; }
.card.expanded, .card:focus-within { border-color: var(--accent); }
.sleeve { position: relative; display: flex; align-items: end; overflow: hidden; background: var(--accent); margin: -20px -20px 20px; min-height: 150px; }
.vinyl { position: absolute; width: 220px; aspect-ratio: 1; border-radius: 50%; inset-inline-end: -50px; top: -64px; background: radial-gradient(circle, #12121a 2%, var(--accent) 2% 19%, transparent 20%), repeating-radial-gradient(#13121b 0 3px,#282637 4px 5px); }
h2 { position: relative; font-size: 28px; background: #101010; margin: 0 0 12px; padding: 12px 20px; max-width: 100%; }
.tags, .toggle { color: var(--accent, #76eddf); font-weight: 600; }
p { color: #c2c1cf; line-height: 1.6; font-size: 16px; }
.excerpt { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.labels { display: flex; flex-wrap: wrap; gap: 6px; margin: auto 0 16px; }
.labels span { padding: 3px 9px; border-radius: 6px; background: #282833; }
.toggle { background: none; border: 0; border-top: 1px solid #ffffff24; border-radius: 0; display: flex; justify-content: space-between; margin: 0; padding: 14px 0 0; }
.details { margin-bottom: 16px; }
.details p { white-space: pre-line; }
.details span { display: block; color: #cccbd9; }
@media (max-width: 580px) { input { flex-basis: 100%; } .filters { gap: 8px; } }
</style>
