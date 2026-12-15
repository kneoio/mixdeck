<template>
  <NConfigProvider
    :theme="naiveTheme"
    :theme-overrides="themeOverrides"
    :locale="naiveLocale"
    :date-locale="naiveDateLocale"
  >
    <NLoadingBarProvider :theme-overrides="{
    colorLoading: '#eff605',
    colorError: '#f10505'
  }">
      <NMessageProvider>
        <NGlobalStyle/>
        <div v-if="showBootOverlay" class="app-boot-overlay" :class="{ 'app-boot-overlay--dark': themeStore.isDark }">
          <GsapLoader :size="48"/>
        </div>
        <div v-if="routeLoadFailed" class="app-load-failed">
          <p>This page couldn't load. Please reload.</p>
          <NButton type="primary" @click="reloadPage">Reload</NButton>
        </div>
        <RouterView v-else/>
      </NMessageProvider>
    </NLoadingBarProvider>
  </NConfigProvider>
</template>

<script setup lang="ts">
import { RouterView } from 'vue-router'
import { NMessageProvider, NLoadingBarProvider, NGlobalStyle, NConfigProvider, NButton } from 'naive-ui'
import GsapLoader from '@/components/GsapLoader.vue'
import { darkTheme, type GlobalThemeOverrides } from 'naive-ui'
import {
  enUS, deDE, esAR, frFR, jaJP, ptBR, ruRU, ukUA, arDZ,
  dateEnUS, dateDeDE, dateEsAR, dateFrFR, dateJaJP, datePtBR, dateRuRU, dateUkUA, dateArDZ,
  type NLocale, type NDateLocale,
} from 'naive-ui'
import { useServiceWorker } from '@/composables/useServiceWorker'
import { useThemeStore } from '@/stores/theme'
import { useAuthStore } from '@/stores/auth'
import { useUserSubscriptionStore } from '@/stores/userSubscription'
import { isRouteResolving, routeLoadFailed } from '@/router'
import { onMounted, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { applyDirection, type SupportedLocale } from '@/i18n'

useServiceWorker()
const themeStore = useThemeStore()
const authStore = useAuthStore()
const userSubscriptionStore = useUserSubscriptionStore()
const { locale } = useI18n()

const themeOverrides = computed<GlobalThemeOverrides>(() => {
  const accent = themeStore.accentPalette
  // In dark mode use the lighter derived shade as the primary so it stays legible.
  const primary = themeStore.isDark ? accent.light : accent.base
  return {
  common: {
    fontFamily: "'Oxanium', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    primaryColor: primary,
    primaryColorHover: accent.hover,
    primaryColorPressed: accent.pressed,
    primaryColorSuppl: primary,
    errorColor: '#FF2D95',
    errorColorHover: '#ff5aaa',
    errorColorPressed: '#e0207f',
    errorColorSuppl: '#FF2D95',
    ...(themeStore.isDark ? {textColorDisabled: 'rgba(255,255,255,0.38)'} : {}),
  },
  Input: {
    caretColor: themeStore.isDark ? '#eff605' : accent.base,
  },
  Button: {
    textColorPrimary: '#ffffff',
    textColorHoverPrimary: '#ffffff',
    textColorPressedPrimary: '#ffffff',
    textColorFocusPrimary: '#ffffff',
    textColorError: '#ffffff',
    textColorHoverError: '#ffffff',
    textColorPressedError: '#ffffff',
    textColorFocusError: '#ffffff',
  },
  ...(themeStore.isDark ? {
    Select: {
      optionTextColorActive: '#ffffff',
      optionCheckColor: accent.hover,
    },
    InternalSelectMenu: {
      optionTextColorActive: '#ffffff',
      optionCheckColor: accent.hover,
    },
  } : {}),
  }
})

const naiveTheme = computed(() => themeStore.isDark ? darkTheme : null)

// Shown while a protected route is waiting on auth init / lazy chunk load.
// Public routes render immediately and are unaffected (isRouteResolving stays false for them).
const showBootOverlay = computed(() => isRouteResolving.value)

function reloadPage() {
  window.location.reload()
}

const naiveLocaleMap: Record<SupportedLocale, NLocale> = {
  en: enUS,
  de: deDE,
  es: esAR,
  fr: frFR,
  ja: jaJP,
  pt: ptBR,
  ru: ruRU,
  uk: ukUA,
  ar: arDZ,
  // Fallback to English where Naive UI doesn't provide built-in locales.
  hi: enUS,
  kk: enUS,
  ka: enUS,
  no: enUS,
  ko: enUS,
}

const naiveDateLocaleMap: Record<SupportedLocale, NDateLocale> = {
  en: dateEnUS,
  de: dateDeDE,
  es: dateEsAR,
  fr: dateFrFR,
  ja: dateJaJP,
  pt: datePtBR,
  ru: dateRuRU,
  uk: dateUkUA,
  ar: dateArDZ,
  hi: dateEnUS,
  kk: dateEnUS,
  ka: dateEnUS,
  no: dateEnUS,
  ko: dateEnUS,
}

const naiveLocale = computed(() => naiveLocaleMap[locale.value as SupportedLocale] ?? enUS)
const naiveDateLocale = computed(() => naiveDateLocaleMap[locale.value as SupportedLocale] ?? dateEnUS)

watch(locale, (val) => applyDirection(val as SupportedLocale), { immediate: true })

watch(() => authStore.isAuthenticated, (isAuthenticated) => {
  if (isAuthenticated) {
    void userSubscriptionStore.loadCurrentSubscription()
  } else {
    userSubscriptionStore.reset()
  }
}, { immediate: true })

onMounted(() => {
  themeStore.initializeTheme()
})
</script>

<style scoped>
.app-boot-overlay {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #ffffff;
}

.app-boot-overlay--dark {
  background: #181818;
}

.app-load-failed {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}

.n-loading-bar-container {
  height: 6px !important;
  overflow: visible !important;
}

.n-loading-bar {
  height: 100%;
  box-shadow:
      0 0 6px #ecc711,
      0 0 12px #ecc711,
      0 0 20px #ff8d00;
}
</style>
