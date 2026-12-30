<template>
  <div class="help-page">
    <div class="side-label neon-motto">{{ t('help.eyebrow') }}</div>

    <header class="nav">
      <div class="nav-left">
        <div class="logo" role="link" tabindex="0" @click="goHome" @keydown.enter="goHome">MIXPLA</div>
        <div class="side-label-mobile neon-motto">{{ t('help.eyebrow') }}</div>
      </div>
      <div class="nav-meta">
        <span class="status-dot" :class="connected ? 'online' : 'offline'" />
        <span class="status-label">{{ connected ? t('help.connected') : t('help.connecting') }}</span>
      </div>
    </header>

    <section class="help-shell">
      <div class="help-header">
        <div class="help-header-text">
          <h1>
            <span class="help-title-name">{{ t('help.title_name') }}</span>
          </h1>
          <p class="help-subtitle">{{ t('help.subtitle') }}</p>
        </div>
        <button
          type="button"
          class="help-copy-btn"
          :disabled="messages.length === 0"
          :title="t('help.copy_last_json')"
          @click="copyLastMessages"
        >
          <NIcon :component="CopyOutline" size="14" />
          <span v-if="copied" class="help-copy-tooltip">{{ t('help.copied') }}</span>
        </button>
      </div>

      <div ref="messagesEl" class="help-messages" role="log" aria-live="polite" @click="onCodeAction">
        <div v-if="messages.length === 0 && !processing" class="help-empty">
          <p class="empty-welcome">{{ t('help.empty_welcome') }}</p>
          <div class="suggestions">
            <button
              v-for="(prompt, i) in suggestedPrompts"
              :key="i"
              type="button"
              class="suggestion"
              :disabled="!connected || isBusy"
              @click="sendSuggested(prompt)"
            >
              {{ prompt }}
            </button>
          </div>
        </div>

        <div
          v-for="msg in messages"
          :key="msg.id"
          class="help-msg"
          :class="msg.type"
        >
          <span class="help-msg-user">{{ msg.username }}</span>
          <div class="help-msg-bubble" v-html="renderContent(msg)" />
        </div>

        <div v-if="processing" class="help-msg PROCESSING">
          <span class="help-msg-user">system</span>
          <div class="help-msg-bubble">
            <span class="processing-dot" />
            {{ processing }}
          </div>
        </div>
      </div>

      <div class="help-composer">
        <n-input
          ref="composerRef"
          v-model:value="draft"
          type="textarea"
          :placeholder="connected ? t('help.placeholder') : t('help.connecting')"
          :disabled="!connected"
          :maxlength="HELP_CONTENT_MAX_LENGTH"
          :autosize="{ minRows: 1, maxRows: 5 }"
          @keydown="onComposerKeydown"
        />
        <GsapButton type="primary" size="large" :disabled="!canSend" @click="sendDraft">
          <span>{{ t('help.send') }}</span>
        </GsapButton>
      </div>
    </section>

    <footer class="footer">
      <div class="copyright">© Mixpla</div>
      <a class="back-link" href="#" @click.prevent="goHome">{{ t('help.back_home') }}</a>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import MarkdownIt from 'markdown-it'
import { NIcon, NInput, useMessage, type InputInst } from 'naive-ui'
import { CopyOutline } from '@vicons/ionicons5'
import GsapButton from '@/components/GsapButton.vue'
import { HELP_CONTENT_MAX_LENGTH, useHelpChatStore, type HelpChatMessage } from '@/stores/helpChat'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const authStore = useAuthStore()
const helpStore = useHelpChatStore()

/** Help is public but reachable from the dashboard — send members back to the
 *  deck they left, and anonymous visitors to the public landing page. */
function goHome() {
  router.push(authStore.isAuthenticated ? '/mixdeck' : '/')
}
const { messages, connected, processing, isBusy } = storeToRefs(helpStore)
const messageApi = useMessage()

const md = new MarkdownIt({ linkify: true, breaks: true })

/** A JSON block gets Copy, and Download once it is whole — a skin is loaded from a file. */
const renderFence = md.renderer.rules.fence!
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const block = renderFence(tokens, idx, options, env, self)
  const token = tokens[idx]!
  if (token.info.trim() !== 'json') return block
  const button = (action: string, label: string) =>
    `<button type="button" class="help-code-btn" data-action="${action}">${escapeHtml(label)}</button>`
  const download = parseJson(token.content) ? button('download', t('help.download_json')) : ''
  return `<div class="help-code">${block}<div class="help-code-actions">${button('copy', t('help.copy_code'))}${download}</div></div>`
}

function parseJson(text: string): { name?: unknown } | null {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

async function onCodeAction(e: MouseEvent) {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('.help-code-btn')
  const code = button?.closest('.help-code')?.querySelector('code')?.textContent
  if (!button || !code) return
  if (button.dataset.action === 'download') {
    const name = parseJson(code)?.name
    const url = URL.createObjectURL(new Blob([code], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${typeof name === 'string' && name ? name : 'mixpla'}.json`
    link.click()
    URL.revokeObjectURL(url)
    return
  }
  try {
    await navigator.clipboard.writeText(code)
    messageApi.success(t('help.copied'))
  } catch {
    messageApi.error(t('help.copy_failed'))
  }
}
const draft = ref('')
const messagesEl = ref<HTMLElement | null>(null)
const composerRef = ref<InputInst | null>(null)
const copied = ref(false)

const suggestedPrompts = computed(() => [
  t('help.suggestion_1'),
  t('help.suggestion_2'),
  t('help.suggestion_3'),
])

const canSend = computed(() => connected.value && !isBusy.value && !!draft.value.trim())

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderContent(msg: HelpChatMessage): string {
  if (msg.type === 'ERROR' || msg.type === 'SYSTEM' || msg.type === 'USER') {
    return escapeHtml(msg.content)
  }
  return md.render(msg.content || '')
}

function scrollToBottom() {
  nextTick(() => {
    const el = messagesEl.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

watch(messages, () => scrollToBottom(), { deep: true })
watch(processing, () => scrollToBottom())
watch(
  () => helpStore.streamingMessageId,
  () => scrollToBottom(),
)

function focusComposer() {
  nextTick(() => {
    composerRef.value?.focus()
  })
}

watch(isBusy, (busy, wasBusy) => {
  if (wasBusy && !busy) focusComposer()
})

watch(connected, (ok) => {
  if (ok) focusComposer()
})

watch(
  () => messages.value.filter((m) => m.type === 'ERROR').length,
  (count, prev) => {
    if (count > (prev ?? 0)) {
      const last = [...messages.value].reverse().find((m) => m.type === 'ERROR')
      if (last) messageApi.error(last.content)
    }
  },
)

async function copyLastMessages() {
  const lastFive = messages.value.slice(-5)
  if (lastFive.length === 0) return
  try {
    await navigator.clipboard.writeText(JSON.stringify(lastFive, null, 2))
    copied.value = true
    window.setTimeout(() => { copied.value = false }, 1500)
  } catch {
    messageApi.error(t('help.copy_failed'))
  }
}

function sendDraft() {
  const text = draft.value.trim()
  if (!text) return
  if (helpStore.send(text)) {
    draft.value = ''
    focusComposer()
  }
}

function sendSuggested(prompt: string) {
  if (helpStore.send(prompt)) {
    draft.value = ''
    focusComposer()
  }
}

function onComposerKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendDraft()
  }
}

onMounted(() => {
  helpStore.connect()
  focusComposer()
})

onBeforeUnmount(() => {
  helpStore.disconnect()
})
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');

@font-face {
  font-family: 'Kaylon';
  src: url('/src/assets/fonts/kaylonbold.otf') format('opentype');
  font-weight: 700;
  font-style: normal;
  font-display: swap;
}

:global(body) {
  background: #050505;
}

.help-page {
  height: 100vh;
  height: 100dvh;
  max-height: 100vh;
  max-height: 100dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-sizing: border-box;
  background: #050505;
  color: #f5f5f5;
  font-family: 'Inter', sans-serif;
  padding: 16px clamp(16px, 4vw, 64px) 12px;
}

.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 12px;
  flex-shrink: 0;
}

.nav-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.logo {
  font-family: 'Kaylon', 'Inter', sans-serif;
  font-weight: 700;
  letter-spacing: 0.24em;
  font-size: clamp(1.1rem, 2vw, 1.6rem);
  color: #c0c0c0;
  cursor: pointer;
}

.side-label {
  position: fixed;
  left: 16px;
  top: 50%;
  transform: translateY(-50%) rotate(-90deg);
  transform-origin: center center;
  font-size: 0.75rem;
  letter-spacing: 0.4em;
  text-transform: uppercase;
  white-space: nowrap;
  pointer-events: none;
  z-index: 1;
}

.side-label-mobile {
  display: none;
}

@media (max-width: 768px) {
  .side-label {
    display: none;
  }

  .side-label-mobile {
    display: inline-block;
    font-size: 0.7rem;
    letter-spacing: 0.25em;
    text-transform: uppercase;
    white-space: nowrap;
  }
}

.nav-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #888;
  font-size: 0.8rem;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #555;
}

.status-dot.online {
  background: #68ffba;
  box-shadow: 0 0 8px rgba(104, 255, 186, 0.5);
}

.status-dot.offline {
  background: #ff6b6b;
}

.help-shell {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-width: 820px;
  width: 100%;
  margin: 0 auto;
  border: 1px solid #1f1f1f;
  border-radius: 12px;
  background: linear-gradient(180deg, #0f0f0f 0%, #0a0a0a 100%);
  overflow: hidden;
}

.help-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 12px;
  border-bottom: 1px solid #1a1a1a;
  flex-shrink: 0;
}

.help-header-text {
  min-width: 0;
}

.help-copy-btn {
  position: relative;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-top: 2px;
  padding: 0;
  border: 1px solid #2a2a2a;
  border-radius: 6px;
  background: #141414;
  color: #888;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.help-copy-btn:hover:not(:disabled) {
  border-color: #ff7a18;
  color: #ddd;
  background: #1a1210;
}

.help-copy-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.help-copy-tooltip {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  white-space: nowrap;
  font-size: 0.7rem;
  color: #68ffba;
  pointer-events: none;
}

.neon-motto {
  text-shadow: 0 0 5px #ffa500, 0 0 15px #ffa500, 0 0 20px #ffa500, 0 0 40px #ffa500, 0 0 60px #ff0000, 0 0 10px #ff8d00, 0 0 98px #ff0000;
  color: #fff6a9;
  animation: blink 12s infinite;
}

.help-header h1 {
  margin: 0;
  font-size: clamp(0.8rem, 1.4vw, 0.95rem);
  font-weight: 500;
  line-height: 1.3;
}

.help-title-name {
  color: #fff6a9;
  font-weight: 700;
  letter-spacing: 0.02em;
  text-shadow: 0 0 8px rgba(255, 165, 0, 0.45);
}

.help-subtitle {
  margin: 4px 0 0;
  font-size: 0.7rem;
  color: #666;
  font-weight: 400;
  letter-spacing: 0.02em;
}

.help-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.help-empty {
  margin: auto 0;
  text-align: center;
  padding: 24px 8px;
}

.empty-welcome {
  color: #b0b0b0;
  margin: 0 0 20px;
  font-size: 0.95rem;
}

.suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}

.suggestion {
  background: #141414;
  border: 1px solid #2a2a2a;
  color: #ddd;
  border-radius: 8px;
  padding: 10px 14px;
  font-size: 0.85rem;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.suggestion:hover:not(:disabled) {
  border-color: #ff7a18;
  background: #1a1210;
}

.suggestion:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.help-msg {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: min(85%, 560px);
}

.help-msg.USER {
  align-self: flex-end;
  align-items: flex-end;
}

.help-msg.BOT,
.help-msg.ERROR,
.help-msg.SYSTEM,
.help-msg.PROCESSING {
  align-self: flex-start;
  align-items: flex-start;
}

.help-msg-user {
  font-size: 0.7rem;
  color: #666;
  letter-spacing: 0.04em;
  text-transform: lowercase;
}

.help-msg-bubble {
  font-size: 0.92rem;
  line-height: 1.45;
  padding: 10px 14px;
  border-radius: 14px;
  word-break: break-word;
  white-space: pre-wrap;
}

.help-msg.USER .help-msg-bubble {
  background: linear-gradient(120deg, #ff7a18, #af002d 70%);
  color: #fff;
  border-bottom-right-radius: 4px;
  white-space: pre-wrap;
}

.help-msg.BOT .help-msg-bubble {
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.88);
  border-bottom-left-radius: 4px;
  white-space: normal;
}

.help-msg.ERROR .help-msg-bubble {
  background: rgba(255, 71, 87, 0.12);
  color: #ff6b6b;
  border-bottom-left-radius: 4px;
}

.help-msg.PROCESSING .help-msg-bubble {
  background: transparent;
  color: rgba(255, 255, 255, 0.4);
  font-size: 0.8rem;
  font-style: italic;
  padding: 4px 6px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.processing-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ff7a18;
  opacity: 0.7;
  animation: blink 1.4s ease-in-out infinite;
  flex-shrink: 0;
}

.help-msg-bubble :deep(p) {
  margin: 0 0 6px;
}

.help-msg-bubble :deep(p:last-child) {
  margin-bottom: 0;
}

.help-msg-bubble :deep(ul),
.help-msg-bubble :deep(ol) {
  margin: 4px 0;
  padding-left: 18px;
}

.help-msg-bubble :deep(code) {
  font-family: ui-monospace, monospace;
  font-size: 0.85em;
  background: rgba(0, 0, 0, 0.35);
  padding: 1px 4px;
  border-radius: 3px;
}

.help-msg-bubble :deep(pre) {
  max-height: 220px;
  overflow: auto;
  margin: 6px 0;
  padding: 10px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.35);
  white-space: pre-wrap;
  word-break: break-all;
}

.help-msg-bubble :deep(pre code) {
  padding: 0;
  background: none;
}

.help-msg-bubble :deep(.help-code-actions) {
  display: flex;
  gap: 8px;
  margin-bottom: 6px;
}

.help-msg-bubble :deep(.help-code-btn) {
  padding: 6px 12px;
  border: 1px solid #2a2a2a;
  border-radius: 6px;
  background: #141414;
  color: #ddd;
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}

.help-msg-bubble :deep(.help-code-btn:hover) {
  border-color: #ff7a18;
  background: #1a1210;
}

.help-msg-bubble :deep(a) {
  color: #58d6ff;
}

.help-composer {
  display: flex;
  gap: 10px;
  align-items: flex-end;
  padding: 14px 16px calc(14px + env(safe-area-inset-bottom));
  border-top: 1px solid #1a1a1a;
  background: #0c0c0c;
  flex-shrink: 0;
}

.help-composer :deep(.n-input) {
  flex: 1;
}

.footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px solid #1a1a1a;
  color: #444;
  font-size: 0.8rem;
  flex-shrink: 0;
}

.back-link {
  color: #888;
  text-decoration: none;
}

.back-link:hover {
  color: #ccc;
}

@keyframes blink {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 1; }
}

@media (max-width: 640px) {
  .help-page {
    padding: 12px 12px 8px;
  }

  .help-messages {
    padding: 14px;
  }

  .help-msg {
    max-width: 92%;
  }

  .help-composer {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
