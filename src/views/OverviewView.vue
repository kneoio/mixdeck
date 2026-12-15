<template>
  <div class="overview">
    <PageHeader :title="t('overview.title')" :count="brandsStore.brands.length" />

    <div class="overview-list">
      <h3 class="overview-section-title">{{ t('overview.radio_stream') }}</h3>
      <NCard
        v-for="brand in brandsStore.brands"
        :key="brand.slugName"
        class="brand-card"
        :style="brand.color ? { '--brand-color': brand.color } : undefined"
      >
        <template #header>
          <div class="brand-head">
            <span class="brand-name" @click="goPlaylist(brand)">{{ brandLabel(brand) }}</span>
            <span v-if="dashboardSnapshotReceived" class="brand-status">{{ ledState(brand).label }}</span>
          </div>
        </template>

        <template v-if="brand.mixplaUrl" #header-extra>
          <div class="brand-url">
            <a :href="brand.mixplaUrl" target="_blank" rel="noopener noreferrer" class="brand-url-link">{{ brand.mixplaUrl }}</a>
            <button
              class="copy-btn"
              :class="{ 'copy-btn--done': copiedId === brand.slugName }"
              :title="t('dashboard.copy_url')"
              @click="copyUrl(brand)"
            >
              <svg v-if="copiedId !== brand.slugName" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <svg v-else width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <button
              class="copy-btn"
              title="Go to station"
              @click="openBrandUrl(brand)"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6"/><path d="M10 14L21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
            </button>
          </div>
        </template>

        <div v-if="!dashboardSnapshotReceived" class="brand-card-loading">
          <GsapLoader :size="32" />
        </div>
        <AivoxCard
          v-else-if="brand.slugName"
          :brand-slug="brand.slugName"
          :timezone="brand.timeZone"
          :status="brand.status"
          :show-take-over="canUseDjMode"
          :take-over-disabled="djBrand === brand.slugName || !isAlive(brand)"
          @take-over="djBrand = brand.slugName ?? null"
        />
        <DjPanel
          v-if="canUseDjMode && brand.slugName && djBrand === brand.slugName"
          :brand-slug="brand.slugName"
          @close="djBrand = null"
        />

        <!--
        <NCollapse v-if="brand.slugName" class="agenda-collapse">
          <NCollapseItem :title="t('agenda.title')" :name="brand.slugName">
            <AgendaCard :brand-slug="brand.slugName" :alive="isAlive(brand)" />
          </NCollapseItem>
        </NCollapse>
        -->
      </NCard>

      <p v-if="!brandsStore.brands.length" class="overview-empty">{{ t('overview.radio_none_running') }}</p>

    </div>
  </div>
</template>

<script setup lang="ts">
import { defineAsyncComponent, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { NCard, NCollapse, NCollapseItem } from 'naive-ui'
import { canUseDjMode } from '@/config/features'
import { useBrandsStore, type Brand, type BrandStatus } from '@/stores/brands'
import aivoxApiService, { type AivoxDashboardStreamEntry } from '@/services/aivoxApi'
import { authService } from '@/services/auth'
import PageHeader from '@/components/PageHeader.vue'
import AivoxCard from '@/components/AivoxCard.vue'
import AgendaCard from '@/components/AgendaCard.vue'
import GsapLoader from '@/components/GsapLoader.vue'
const DjPanel = defineAsyncComponent(() => import('@/components/dj/DjPanel.vue'))

const { t } = useI18n()
const router = useRouter()
const brandsStore = useBrandsStore()

const brandLabel = (brand: Brand) =>
  brand.localizedName?.['en'] || brand.title || brand.slugName || brand.slugName

function isAlive(brand: Brand): boolean {
  return brandsStore.streamingStates[brand.slugName ?? ''] ?? false
}

function ledState(brand: Brand): { active: boolean; color: string; label: string } {
  const slug = brand.slugName ?? ''
  const liveState = brandsStore.streamingStates[slug]
  const status = radioStatuses[slug] ?? brand.status
  const isOnline = liveState === true || (liveState === undefined && status === 'ON_LINE')
  const isWarmingUp = status === 'WARMING_UP'
  const isIdle = liveState === false
    ? status === 'IDLE'
    : (liveState === undefined && status === 'IDLE')
  if (isOnline) return { active: true, color: '#00FF3C', label: t('overview.online') }
  if (isWarmingUp) return { active: true, color: '#FFD600', label: t('overview.ots_status_warming_up') }
  if (isIdle) return { active: true, color: '#FFD600', label: t('overview.idle') }
  return { active: false, color: '#00FF3C', label: t('overview.offline') }
}

/** Slug of the station whose card currently has DJ Mode expanded. */
const djBrand = ref<string | null>(null)

function goPlaylist(brand: Brand) {
  router.push({ path: '/playlist', query: { brand: brand.slugName } })
}

const copiedId = ref<string | null>(null)
function copyUrl(brand: Brand) {
  if (!brand.mixplaUrl) return
  navigator.clipboard.writeText(brand.mixplaUrl)
  copiedId.value = brand.slugName ?? null
  setTimeout(() => { copiedId.value = null }, 2000)
}

const dashboardSnapshotReceived = ref(false)
const radioStatuses = reactive<Record<string, BrandStatus>>({})

/** Entry is present, meaning aivox reports this slug as currently in the pool. */
function applyDashboardEntry(entry: AivoxDashboardStreamEntry) {
  if (entry.type !== 'RADIO') return
  brandsStore.setStreamingState(entry.brand, entry.heartbeat)
  if (entry.status) radioStatuses[entry.brand] = entry.status as BrandStatus
  if (entry.heartbeat) brandsStore.pulseHeartbeat(entry.brand)
  brandsStore.setBufferState(entry.brand, entry.buffer)
  brandsStore.setLastDjJoin(entry.brand, entry.lastDjJoin ?? null)
}

function applyDashboardSnapshot(entries: AivoxDashboardStreamEntry[]) {
  const present = new Set(entries.map(e => e.brand))
  for (const brand of brandsStore.brands) {
    if (brand.slugName && !present.has(brand.slugName)) {
      brandsStore.setStreamingState(brand.slugName, false)
      brandsStore.setBufferState(brand.slugName, null)
      brandsStore.setLastDjJoin(brand.slugName, null)
      delete radioStatuses[brand.slugName]
    }
  }
  entries.forEach(applyDashboardEntry)
}

const DASHBOARD_STALE_MS = 15000

let dashboardSocket: WebSocket | null = null
let dashboardReconnectTimer: ReturnType<typeof setTimeout> | null = null
let dashboardReconnectAttempts = 0
let dashboardWatchdogTimer: ReturnType<typeof setInterval> | null = null
let dashboardLastMessageAt = 0

function teardownDashboardSocket(socket: WebSocket | null) {
  if (!socket) return
  socket.onopen = null
  socket.onmessage = null
  socket.onerror = null
  socket.onclose = null
  socket.close()
}

function scheduleDashboardReconnect() {
  if (dashboardReconnectTimer) return
  dashboardReconnectAttempts++
  const delay = Math.min(1000 * 2 ** dashboardReconnectAttempts, 15000)
  dashboardReconnectTimer = setTimeout(() => {
    dashboardReconnectTimer = null
    connectDashboardSocket()
  }, delay)
}

function connectDashboardSocket() {
  teardownDashboardSocket(dashboardSocket)
  dashboardSocket = null
  if (dashboardReconnectTimer) { clearTimeout(dashboardReconnectTimer); dashboardReconnectTimer = null }
  const url = aivoxApiService.dashboardStreamUrl()
  if (!url) {
    scheduleDashboardReconnect()
    return
  }
  const socket = new WebSocket(url)
  dashboardSocket = socket
  const openedAt = Date.now()
  dashboardLastMessageAt = openedAt
  socket.onopen = () => { dashboardReconnectAttempts = 0; dashboardLastMessageAt = Date.now() }
  socket.onmessage = (event) => {
    dashboardLastMessageAt = Date.now()
    try {
      const entries = JSON.parse(event.data as string) as AivoxDashboardStreamEntry[]
      if (Array.isArray(entries)) applyDashboardSnapshot(entries)
      dashboardSnapshotReceived.value = true
    } catch { /* ignore malformed frame */ }
  }
  socket.onerror = () => { socket.close() }
  socket.onclose = () => {
    if (dashboardSocket !== socket) return
    dashboardSocket = null
    const likelyAuthRejection = Date.now() - openedAt < 1000
    if (likelyAuthRejection) {
      // Fast closes also happen while the backend restarts — only refresh if the token is actually due.
      authService.ensureValidToken().finally(() => scheduleDashboardReconnect())
    } else {
      scheduleDashboardReconnect()
    }
  }
}

/** A backend restart doesn't always deliver a clean close/error frame to an open socket, so watch for silence and force a reconnect. */
function startDashboardWatchdog() {
  stopDashboardWatchdog()
  dashboardWatchdogTimer = setInterval(() => {
    if (dashboardSocket && Date.now() - dashboardLastMessageAt > DASHBOARD_STALE_MS) {
      connectDashboardSocket()
    }
  }, 5000)
}

function stopDashboardWatchdog() {
  if (dashboardWatchdogTimer) { clearInterval(dashboardWatchdogTimer); dashboardWatchdogTimer = null }
}

function stopDashboardSocket() {
  stopDashboardWatchdog()
  if (dashboardReconnectTimer) { clearTimeout(dashboardReconnectTimer); dashboardReconnectTimer = null }
  teardownDashboardSocket(dashboardSocket)
  dashboardSocket = null
}

function openBrandUrl(brand: Brand) {
  if (!brand.mixplaUrl) return
  window.open(brand.mixplaUrl, '_blank', 'noopener,noreferrer')
}

onMounted(() => {
  connectDashboardSocket()
  startDashboardWatchdog()
})

onBeforeUnmount(() => {
  stopDashboardSocket()
})
</script>

<style scoped>
.overview {
  width: 100%;
}
.overview-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.overview-section-title {
  margin: 8px 0 0;
  font-size: 0.85rem;
  font-weight: 600;
  opacity: 0.6;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.brand-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.brand-name {
  font-weight: 600;
  cursor: pointer;
}
.brand-name:hover {
  color: var(--vt-c-primary);
}
.brand-status {
  font-size: 9px;
  opacity: 0.55;
  text-transform: uppercase;
  letter-spacing: 0.07em;
}
.brand-status--live {
  opacity: 1;
  font-weight: 600;
  color: rgba(0, 255, 60, 0.95);
  border: 1px solid rgba(0, 255, 60, 0.5);
  border-radius: 3px;
  box-shadow: 0 0 7px 2px rgba(0, 255, 60, 0.3);
  animation: brand-status-glow 1.6s ease-in-out infinite;
}
.brand-status--live :deep(.orbit-badge--live),
.brand-status--live.orbit-badge--live {
  padding: 0 4px;
}
.brand-status--pill {
  display: inline-block;
  opacity: 1;
  font-weight: 600;
  color: rgba(160, 160, 160, 0.9);
  border: 1px solid rgba(128, 128, 128, 0.5);
  border-radius: 3px;
  padding: 0px 4px;
}
@keyframes brand-status-glow {
  0%, 100% { box-shadow: 0 0 7px 2px rgba(0, 255, 60, 0.25); }
  50% { box-shadow: 0 0 10px 3px rgba(0, 255, 60, 0.45); }
}
.brand-url {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.brand-url-link {
  font-size: 0.78rem;
  opacity: 0.6;
  color: inherit;
  text-decoration: none;
  border-bottom: 1px dashed currentColor;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.brand-url-link:hover {
  opacity: 1;
}
.copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: 1px solid rgba(128, 128, 128, 0.3);
  border-radius: 4px;
  padding: 2px 5px;
  cursor: pointer;
  color: inherit;
  opacity: 0.5;
  transition: opacity 0.2s, color 0.2s, border-color 0.2s;
  line-height: 1;
  flex-shrink: 0;
}
.copy-btn:hover {
  opacity: 1;
}
.copy-btn--done {
  color: #4caf50;
  border-color: rgba(76, 175, 80, 0.4);
  opacity: 1;
}
@media (max-width: 768px) {
  .brand-url-link {
    display: none;
  }
  .brand-name {
    word-break: keep-all;
    white-space: nowrap;
  }
}
.agenda-collapse {
  margin-top: 12px;
}
.brand-card :deep(.n-card__content) {
  padding-top: 8px;
}
.brand-card {
  border-color: var(--brand-color);
}
.brand-card-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 52px;
  padding: 8px 0;
}
.overview-empty {
  text-align: center;
  opacity: 0.5;
  font-size: 13px;
  padding: 20px 0;
}
</style>
