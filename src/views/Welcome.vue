<template>
  <n-config-provider :theme="darkTheme">
    <div class="welcome-page">
      <header>
        <div class="logo">MIXPLA</div>
        <router-link to="/help" :title="t('welcome.cta_help_hint')">{{ t('welcome.cta_help') }}</router-link>
      </header>

      <main>
        <h1>
          {{ t('welcome.motto_line1') }}
          <span>{{ t('welcome.motto_line2') }}</span>
        </h1>
        <div class="turntable" aria-hidden="true">
          <div class="record">
            <div class="dial">
              <div class="glass">
                <img src="/city.png" alt="" />
              </div>
            </div>
          </div>
        </div>
        <div class="controls">
          <n-button class="listen" tag="a" href="https://mixpla.online" target="_blank" rel="noopener noreferrer"
            :bordered="false" :title="t('welcome.cta_mixplay_hint')">
            <n-icon :component="Play" size="21" />
            {{ t('welcome.cta_mixplay') }}
          </n-button>
          <div class="links">
            <router-link v-for="item in links" :key="item.to" :to="item.to">
              <strong>{{ t(item.label) }} ↗</strong>
              <span>{{ t(item.hint) }}</span>
            </router-link>
          </div>
        </div>
      </main>

      <footer>
        <span class="status">{{ t('welcome.footer_status') }}</span>
        <span>© Mixpla</span>
        <router-link to="/privacy">{{ t('welcome.footer_privacy') }}</router-link>
      </footer>
    </div>
  </n-config-provider>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { NButton, NConfigProvider, NIcon, darkTheme } from 'naive-ui'
import { Play } from '@vicons/ionicons5'

const { t } = useI18n()
const links = [
  { to: '/mixdeck', label: 'welcome.cta_portal', hint: 'welcome.cta_portal_hint' },
  { to: '/submission', label: 'welcome.cta_submit', hint: 'welcome.cta_submit_hint' },
]
</script>

<style scoped>
@font-face {
  font-family: Kaylon;
  src: url('/src/assets/fonts/kaylonbold.otf') format('opentype');
  font-weight: 700;
  font-display: swap;
}

:global(#app:has(.welcome-page)) {
  background: #08090d;
}

.welcome-page {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  padding: 0 max(6vw, (100vw - 1380px) / 2);
  background: radial-gradient(ellipse at 75% 45%, #222039, transparent 53%), #08090d;
  color: #faf9ff;
  font-family: Inter, system-ui, sans-serif;
  overflow: clip;
}

header, footer, .links {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  flex-wrap: wrap;
}

header, footer {
  padding: 1.5rem 0;
  font-size: .9rem;
}

header {
  justify-content: space-between;
}

.logo {
  font: 700 1.55rem Kaylon, sans-serif;
  letter-spacing: .22em;
}

.welcome-page a:not(.listen) {
  padding: 0;
  color: inherit;
  background: none;
}

.welcome-page a:not(.listen):hover {
  color: #ff955d;
}

main {
  flex: 1;
  display: grid;
  grid-template-columns: 48% 52%;
  align-content: center;
  padding: 2rem 0;
}

h1 {
  align-self: end;
  font-size: clamp(2.5rem, 4.45vw, 4.5rem);
  line-height: 1.09;
  letter-spacing: -.055em;
  font-weight: 650;
  text-wrap: balance;
  margin: 0;
}

h1 span {
  font-weight: inherit;
  display: block;
  color: #bcaaff;
}

.controls {
  margin-top: 2.4rem;
}

.listen.n-button {
  background: linear-gradient(#ffab75, #ff8044);
  color: #201008;
  font-size: 1rem;
  font-weight: 700;
  min-height: 54px;
  height: auto;
  padding: .9rem 1.65rem;
  border-radius: 2rem;
  box-shadow: inset 0 1px #ffdebf, 0 3px #a7431c, 0 10px 32px #ff661c29;
}

.listen:hover {
  filter: brightness(1.1);
}

.listen:focus-visible {
  outline: 2px solid white;
  outline-offset: 6px;
}

.listen .n-icon {
  margin-inline-end: .65rem;
}

.links {
  margin-top: 3rem;
  align-items: flex-start;
}

.links a {
  display: grid;
  gap: .25rem;
  max-width: 46%;
  font-size: 1rem;
}

.links strong {
  font-weight: 600;
}

.links span, footer {
  color: #a4a4b7;
  font-size: .85rem;
}

footer {
  border-top: 1px solid #ffffff1a;
}

.status {
  margin-inline-end: auto;
  color: #8ddec2;
}

.turntable {
  grid-area: 1 / 2 / 3 / 3;
  align-self: center;
  position: relative;
  aspect-ratio: 1;
  perspective: 1300px;
}

.turntable::before {
  content: '';
  position: absolute;
  inset: 92% 6% -3%;
  background: radial-gradient(ellipse, #000 10%, transparent 68%);
  filter: blur(9px);
}

.record, .dial, .glass {
  position: absolute;
  border-radius: 50%;
  transform-style: preserve-3d;
}

.record {
  inset: 4%;
  transform: rotateX(12deg) rotateY(-24deg) rotateZ(-10deg);
  background:
    repeating-radial-gradient(circle closest-side, #0005 0 1px, #ffffff0a 1px 2px, transparent 2px 4px),
    conic-gradient(from 25deg, #090a11, #393450 12%, #0c0d15 19%, #07070b 30%, #686184 44%, #14131e 51%, #060609 63%, #2f2941 70%, #10121e 76%, #767a99 87%, #090a11);
  box-shadow: inset 0 0 0 3px #14141e, inset 0 0 0 5px #ffffff38,
    0 0 0 1px #9795ad, -4px 3px #343444, -9px 6px #10101a, -10px 7px #55546a,
    -24px 32px 55px #000b;
}

.record::before {
  content: '';
  position: absolute;
  inset: 3%;
  border-radius: 50%;
  background: repeating-conic-gradient(#ece6ff99 0 .28deg, transparent .28deg 3deg);
  mask: radial-gradient(closest-side, transparent 96%, black 96.5%);
}

.dial {
  inset: 14%;
  background: conic-gradient(#757990, #171821 18%, #575467, #12121a 45%, #ada5c8 68%, #212130 81%, #757990);
  box-shadow: 0 0 0 3px #020208, -6px 6px 14px #000c, inset 0 0 2px white;
  transform: translateZ(10px);
}

.glass {
  inset: 4%;
  overflow: hidden;
  background: #04040a;
  box-shadow: 0 0 0 2px #090912, 0 0 0 3px #b3a5ff88;
}

.glass img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: rotate(10deg) scale(1.04);
}

.glass::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(140deg, #d3ddff42, transparent 39%, #788aff08 68%, #ca95ff33);
  box-shadow: inset -6px 10px 24px #000e, inset 3px -4px 8px #87baff55;
}

@media (max-width: 800px) {
  main {
    grid-template-columns: 100%;
    justify-items: center;
    text-align: center;
    padding: 1rem 0 2rem;
  }

  h1 {
    font-size: clamp(1.9rem, 7.7vw, 3.2rem);
  }

  .turntable {
    grid-area: auto;
    width: min(80vw, 40dvh, 400px);
    margin: 1rem 0;
  }

  .controls {
    margin-top: 0;
  }

  .links {
    margin-top: 2rem;
    justify-content: center;
    gap: 1rem;
  }

  footer {
    gap: .75rem;
    font-size: .75rem;
  }
}
</style>
