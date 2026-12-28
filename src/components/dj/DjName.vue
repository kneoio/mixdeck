<script setup lang="ts">
// Writes a DJ's name the way the Plastiq player does (lib/skin/elements/dj_letters.dart).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { DjAnimation } from '@/services/djsApi'

const props = defineProps<{
  name: string
  font?: string | null
  color?: string | null
  speed?: number
  animation?: DjAnimation | null
}>()

const root = ref<HTMLElement>()
const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
const visible = ref(false)
const playing = ref(false)
let observer: IntersectionObserver | undefined

function clamp(value: unknown, usual: number, min: number, max: number) {
  return typeof value === 'number' && isFinite(value) ? Math.min(max, Math.max(min, value)) : usual
}

const recipe = computed(() => {
  const a = props.animation
  if (!a) return null
  const from = a.from || {}
  return {
    x: clamp(from.x, 0, -100, 100),
    y: clamp(from.y, 0, -100, 100),
    scale: clamp(from.scale, 1, 0, 4),
    rotate: clamp(from.rotate, 0, -360, 360),
    opacity: clamp(from.opacity, 1, 0, 1),
    blur: clamp(from.blur, 0, 0, 20),
    order: a.order || 'left',
    stagger: clamp(a.stagger, 110, 0, 500),
    duration: clamp(a.duration, 0, 0, 3000),
    ease: a.ease || 'out',
    loop: a.loop || 'shine',
    pen: a.pen === true,
  }
})

const curves: Record<string, (t: number) => number> = {
  linear: t => t,
  out: t => 1 - (1 - t) ** 3,
  inOut: t => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  back: t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  bounce: t => {
    if (t < 1 / 2.75) return 7.5625 * t * t
    if (t < 2 / 2.75) return 7.5625 * (t - 1.5 / 2.75) ** 2 + 0.75
    if (t < 2.5 / 2.75) return 7.5625 * (t - 2.25 / 2.75) ** 2 + 0.9375
    return 7.5625 * (t - 2.625 / 2.75) ** 2 + 0.984375
  },
  elastic: t => t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t - 0.1) * 5 * Math.PI) + 1,
  flicker: t => t === 1 ? 1 : [0, 1, 0, 0.8, 0.1, 1, 0, 0.5][Math.floor(t * 8)],
}

// The player lightens a color that is hard to read on its skin; this preview is a dark one.
function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const ink = computed(() => {
  const hex = /^#?([0-9a-f]{6})/i.exec(props.color || '')?.[1] || '76eddf'
  const own = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))
  const back = luminance([16, 16, 16])
  let rgb = own
  for (let i = 1; i <= 20 && (luminance(rgb) + 0.05) / (back + 0.05) < 4.5; i++) {
    rgb = own.map(v => Math.round(v + (255 - v) * i / 20))
  }
  return `rgb(${rgb.join(',')})`
})

// Hebrew and Arabic names arrive whole, since their letters join and run from the right.
const letters = computed(() => {
  const full = props.name
  return /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(full) ? [full] : [...full]
})
const turns = ref<number[]>([])
const elapsed = ref(0)

let frame = 0

function replay() {
  cancelAnimationFrame(frame)
  playing.value = visible.value && !!recipe.value && !motion.matches
  if (!playing.value) return
  const n = letters.value.length
  const order = recipe.value?.order
  const list = [...Array(n).keys()]
  if (order === 'right') list.reverse()
  if (order === 'center') list.forEach((_, i) => list[i] = Math.floor(Math.abs(i - (n - 1) / 2)))
  if (order === 'random') {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[list[i], list[j]] = [list[j], list[i]]
    }
  }
  turns.value = list
  const start = performance.now()
  const tick = (time: number) => {
    elapsed.value = Math.max(0, time - start) * (props.speed || 1)
    if (elapsed.value < length.value) frame = requestAnimationFrame(tick)
  }
  tick(start)
}

const length = computed(() => {
  const r = recipe.value
  return r ? Math.max(0, ...turns.value) * r.stagger + Math.max(r.duration, r.stagger) : 0
})

const styles = computed(() => {
  const r = recipe.value
  return letters.value.map((_, i) => {
    if (!r || !playing.value || elapsed.value >= length.value) return {}
    const since = elapsed.value - (turns.value[i] || 0) * r.stagger
    const t = since < 0 ? 0 : r.duration === 0 ? 1 : Math.min(since / r.duration, 1)
    const p = curves[r.ease]?.(t) ?? curves.out(t)
    const left = 1 - p
    return {
      transform: `translate(${r.x * left}px, ${r.y * left}px) rotate(${r.rotate * left}deg) scale(${Math.max(0, r.scale + (1 - r.scale) * p)})`,
      opacity: since < 0 ? 0 : Math.min(1, Math.max(0, r.opacity + (1 - r.opacity) * p)),
      filter: r.blur * left > 0.1 ? `blur(${r.blur * left}px)` : 'none',
    }
  })
})

const pen = computed(() => {
  const r = recipe.value
  if (!playing.value || !r?.pen || elapsed.value >= length.value) return -1
  let at = -1
  turns.value.forEach((turn, i) => {
    if (turn * r.stagger <= elapsed.value && (at < 0 || turn > turns.value[at])) at = i
  })
  return at
})

const loop = computed(() => playing.value && elapsed.value >= length.value ? recipe.value?.loop : null)
watch(() => [visible.value, props.name, props.speed, props.animation], replay)
onMounted(() => {
  motion.addEventListener('change', replay)
  observer = new IntersectionObserver(([entry]) => { visible.value = entry.isIntersecting })
  observer.observe(root.value!)
})
onBeforeUnmount(() => {
  motion.removeEventListener('change', replay)
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <span ref="root" class="name" :class="{ shine: loop === 'shine', wave: loop === 'wave' }"
    :style="{ fontFamily: `'${font || (animation ? 'Doto' : 'Goldman')}', Conthrax, sans-serif`, color: ink }">
    <span v-if="!animation" dir="auto">{{ name }}</span>
    <template v-else>
      <span class="sr-only">{{ name }}</span>
      <span v-for="(letter, i) in letters" :key="i" aria-hidden="true" class="letter"
        :style="[styles[i], { animationDelay: `${-i * 153}ms` }]">{{ letter === ' ' ? '\u00a0' : letter }}<i v-if="pen === i" class="pen" /></span>
    </template>
  </span>
</template>

<style scoped>
.name { display: block; font-weight: 800; text-shadow: 0 0 12px color-mix(in srgb, currentColor 40%, transparent); }
.letter { display: inline-block; position: relative; max-width: 100%; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.pen { position: absolute; right: -2px; bottom: 6px; width: 6px; height: 6px; border-radius: 50%; background: currentColor; box-shadow: 0 0 8px currentColor; }
.shine { animation: shine 1.6s linear infinite; }
.wave .letter { animation: wave 1.6s ease-in-out infinite; }
@keyframes shine { 50% { filter: brightness(1.8); } }
@keyframes wave { 25% { translate: 0 3px; } 75% { translate: 0 -3px; } }
</style>
