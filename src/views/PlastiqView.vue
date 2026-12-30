<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckmarkOutline, CopyOutline } from '@vicons/ionicons5'
import MixHeader from '@/components/MixHeader.vue'
import DjsBackground from '@/components/dj/DjsBackground.vue'
import goldenHour from '@/assets/skins/golden-hour.json'
import blueHour from '@/assets/skins/blue-hour.json'
import airyBubbles from '@/assets/skins/airy-bubbles.json'
import rocketOrbit from '@/assets/skins/rocket-orbit.json'
import skillText from '@/assets/plastiq-skin-skill.md?raw'

const { t } = useI18n()
const skins = [goldenHour, blueHour, airyBubbles, rocketOrbit]
const colors = skins.map(skin => skin.tokens.colors.accent)

// As on the DJs page, the page takes the color of the card under the pointer.
const hovered = ref('')
const turn = ref(0)
const glow = computed(() => hovered.value || colors[turn.value % colors.length]!)
let timer = 0
onMounted(() => { timer = window.setInterval(() => turn.value++, 2600) })
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(copiedTimer)
})

function download(skin: (typeof skins)[number]) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(skin)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${skin.name}.json`
  link.click()
  URL.revokeObjectURL(url)
}

const open = ref(false)
const copied = ref(false)
let copiedTimer = 0
async function copySkill() {
  try {
    await navigator.clipboard.writeText(skillText)
    copied.value = true
  } catch {
    return
  }
  clearTimeout(copiedTimer)
  copiedTimer = window.setTimeout(() => (copied.value = false), 1600)
}
</script>

<template>
  <div class="plastiq mix-page" :style="{ '--glow': glow }">
    <DjsBackground :colors="colors" :focus="hovered" />
    <MixHeader to="/" />
    <main>
      <h1>Plastiq</h1>
      <div class="wall">
        <article v-for="skin in skins" :key="skin.name" class="card skin"
          :style="{ '--accent': skin.tokens.colors.accent, '--bg': skin.tokens.colors.background,
            '--surface': skin.tokens.colors.surface, '--text': skin.tokens.colors.text,
            '--muted': skin.tokens.colors.mutedText, '--len': Math.max(6, skin.name.length) }"
          @pointerenter="$event.pointerType === 'mouse' && (hovered = skin.tokens.colors.accent)"
          @pointerleave="hovered = ''">
          <h2>{{ skin.name }}</h2>
          <div class="swatches" aria-hidden="true"><span /><span /><span /><span /></div>
          <button type="button" class="copy" @click="download(skin)">{{ t('help.download_json') }}</button>
        </article>
        <article class="card skill">
          <button type="button" class="toggle" :aria-expanded="open" @click="open = !open">
            {{ open ? '▾' : '▸' }} {{ t('plastiq.build') }}
          </button>
          <pre v-if="open" dir="ltr">{{ skillText }}</pre>
          <button type="button" class="copy" :aria-label="copied ? t('help.copied') : t('help.copy_code')" @click="copySkill">
            <component :is="copied ? CheckmarkOutline : CopyOutline" aria-hidden="true" />
          </button>
        </article>
      </div>
    </main>
  </div>
</template>

<style scoped>
/* The wall and cards of the DJs page. */
:global(html:has(.plastiq)), :global(body:has(.plastiq)) { background: #050505; }
.plastiq { background: #050505; color: #f5f5f5; min-height: 100dvh; overflow-wrap: anywhere; }
main { position: relative; max-width: 1088px; margin: 0 auto; }
h1, h2 { font-family: Goldman, sans-serif; line-height: 1.1; margin: 0; }
h1 { padding: 24px 0 14px; font-size: clamp(22px, 3vw, 34px); color: #fff; transition: text-shadow 1.2s;
  text-shadow: 0 0 4px var(--glow), 0 0 12px var(--glow), 0 0 26px var(--glow), 0 2px 3px #000; }
button { font: inherit; color: inherit; min-width: 0; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 8px; }
.card { container-type: inline-size; position: relative; display: flex; flex-direction: column; align-items: flex-start; min-width: 0; padding: 8px 6px; border-radius: 3px;
  border: 1px solid color-mix(in srgb, var(--accent) 55%, #000);
  box-shadow: 0 0 14px color-mix(in srgb, var(--accent) 28%, transparent);
  transition: transform .25s ease; }
.card::before { content: ''; position: absolute; inset: -1px; border-radius: inherit; border: 2px solid var(--accent); opacity: 0; pointer-events: none; transition: opacity .25s;
  box-shadow: 0 0 10px var(--accent), 0 0 30px var(--accent), inset 0 0 22px color-mix(in srgb, var(--accent) 55%, transparent); }
.skin:hover, .skin:focus-within { transform: translateY(-4px); }
.skin:hover::before, .skin:focus-within::before { opacity: 1; }
h2 { display: flex; align-items: center; width: 100%; min-height: 30px; white-space: nowrap; font-size: clamp(11px, 95cqi / var(--len), 22px); }
.copy { cursor: pointer; padding: 3px 8px; font-size: .68rem; font-weight: 700; letter-spacing: .08em; color: #fff; border: 1px solid var(--accent); border-radius: 3px; background: color-mix(in srgb, var(--accent) 22%, #000); box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 45%, transparent); }

.copy svg { display: block; width: 14px; height: 14px; }

/* A skin's card is painted in the skin's own colors. */
.skin { background: var(--bg); color: var(--text); }
.swatches { display: flex; gap: 4px; margin: 14px 0 20px; }
.swatches span { width: 18px; height: 18px; border-radius: 3px; border: 1px solid var(--muted); background: var(--accent); }
.swatches span:nth-child(2) { background: var(--text); }
.swatches span:nth-child(3) { background: var(--muted); }
.swatches span:nth-child(4) { background: var(--surface); }
.skin .copy { margin-top: auto; color: var(--bg); background: var(--accent); }

.skill { --accent: #76eddf; grid-column: 1 / -1; gap: 8px; background: #07070ae0; }
.toggle { cursor: pointer; padding: 0; border: 0; background: none; text-align: start; font: 700 18px/1.4 Goldman, sans-serif; }
pre { width: 100%; max-height: 50vh; overflow: auto; margin: 0; white-space: pre-wrap; text-align: left; font-size: .72rem; line-height: 1.45; color: #cfced8; }

@media (max-width: 580px) {
  .wall { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
}
@media (prefers-reduced-motion: reduce) {
  .card, .card::before, h1 { transition: none; }
}
</style>
