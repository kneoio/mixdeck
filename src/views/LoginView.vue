<template>
  <!-- n-layout paints the themed background; a plain div would leak the white body through. -->
  <n-layout
    class="login-page"
    content-style="min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px;"
  >
    <div class="login-panel">
      <div class="login-brand">MIXPLA</div>
      <h1 class="login-title">{{ step === 'email' ? t('auth.email_title') : t('auth.code_title') }}</h1>
      <p class="login-subtitle">
        <template v-if="step === 'email'">{{ t('auth.email_subtitle') }}</template>
        <template v-else>{{ t('auth.code_subtitle', { email }) }}</template>
      </p>

      <template v-if="step === 'email'">
      <form class="login-form" @submit.prevent="onRequestCode">
        <n-input
          v-model:value="email"
          type="text"
          inputmode="email"
          autocomplete="email"
          size="large"
          autofocus
          :placeholder="t('auth.email_placeholder')"
          :disabled="loading"
          @update:value="clearError"
        />
        <p class="login-error" :class="{ 'login-error--visible': !!error }">{{ error || ' ' }}</p>
        <GsapButton type="primary" :disabled="loading || !email.trim()" block>
          <span>{{ loading ? t('auth.sending') : t('auth.continue') }}</span>
        </GsapButton>

        <div class="login-links">
          <button type="button" class="login-link" :disabled="loading" @click="goHome">
            {{ t('auth.back_home') }}
          </button>
        </div>
      </form>

      <!-- Outside the form: GsapButton renders a submit button, which would send the email code. -->
      <div v-if="passkeySupported" class="login-passkey">
        <GsapButton type="default" :disabled="loading" block @click="onPasskeyLogin">
          <span>{{ loading ? t('auth.passkey_signing_in') : t('auth.passkey_sign_in') }}</span>
        </GsapButton>
      </div>
      </template>

      <form v-else class="login-form" @submit.prevent="onVerifyCode">
        <n-input-otp
          ref="otpRef"
          :value="codeDigits"
          :length="6"
          size="large"
          block
          :allow-input="isDigit"
          :disabled="loading || codeLocked"
          @update:value="onCodeUpdate"
          @finish="onCodeFinish"
        />
        <p class="login-error" :class="{ 'login-error--visible': !!error }">{{ error || ' ' }}</p>
        <GsapButton
          type="primary"
          :disabled="loading || codeLocked || code.trim().length !== 6"
          block
        >
          <span>{{ loading ? t('auth.verifying') : t('auth.continue') }}</span>
        </GsapButton>

        <div class="login-links">
          <button type="button" class="login-link" :disabled="loading || resending" @click="onResend">
            {{ resending ? t('auth.sending') : t('auth.resend_code') }}
          </button>
          <button type="button" class="login-link" :disabled="loading || resending" @click="goBack">
            {{ t('auth.change_email') }}
          </button>
          <button type="button" class="login-link" :disabled="loading || resending" @click="goHome">
            {{ t('auth.back_home') }}
          </button>
        </div>
        <p class="login-support">{{ t('auth.support_hint') }} <a class="support-link" href="mailto:support@mixpla.io">support@mixpla.io</a></p>
      </form>
    </div>
  </n-layout>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { NInput, NInputOtp, NLayout } from 'naive-ui'
import type { InputOtpInst } from 'naive-ui'
import GsapButton from '@/components/GsapButton.vue'
import authService, { AuthRequestError, passkeyErrorKind } from '@/services/auth'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const step = ref<'email' | 'code'>('email')
const email = ref('')
const code = ref('')
const error = ref('')
const loading = ref(false)
const resending = ref(false)
const failCount = ref(0)
const codeLocked = ref(false)
const passkeySupported = authService.supportsPasskeys()
const otpRef = ref<InputOtpInst | null>(null)

onUnmounted(() => authService.cancelPasskeyCeremony())

// Already signed in (back button onto /login, or logged in from another tab) — go straight through.
watch(
  () => authStore.isAuthenticated,
  (authenticated) => {
    if (authenticated) void router.replace(redirectTarget())
  },
  { immediate: true },
)

/** Only same-origin absolute paths are honoured, so ?redirect= can't bounce elsewhere. */
function redirectTarget(): string {
  const fromQuery = route.query.redirect
  const raw = Array.isArray(fromQuery) ? fromQuery[0] : fromQuery
  if (typeof raw === 'string' && raw.startsWith('/') && !raw.startsWith('//')) return raw
  return authStore.loginRedirectUri || '/mixdeck'
}

function clearError() {
  error.value = ''
}

function resetCodeStep() {
  code.value = ''
  failCount.value = 0
  codeLocked.value = false
  error.value = ''
}

const codeDigits = computed(() => Array.from({ length: 6 }, (_, i) => code.value[i] ?? ''))

function isDigit(char: string): boolean {
  return /^\d$/.test(char)
}

function onCodeUpdate(value: string[]) {
  code.value = value.join('').replace(/\D/g, '').slice(0, 6)
  clearError()
}

function onCodeFinish(value: string[]) {
  code.value = value.join('')
  void onVerifyCode()
}

function focusCode() {
  void nextTick(() => otpRef.value?.focusOnChar(0))
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function genericRequestError(err: unknown): string {
  if (err instanceof AuthRequestError) {
    if (err.status === 400) return t('auth.error_email')
    return t('auth.error_send_failed')
  }
  return t('auth.error_send_failed')
}

async function onRequestCode() {
  const trimmed = email.value.trim()
  if (!isValidEmail(trimmed)) {
    error.value = t('auth.error_email')
    return
  }

  loading.value = true
  error.value = ''
  try {
    email.value = trimmed
    await authService.requestOtp(trimmed)
    resetCodeStep()
    step.value = 'code'
    focusCode()
  } catch (err) {
    error.value = genericRequestError(err)
  } finally {
    loading.value = false
  }
}

async function onVerifyCode() {
  if (codeLocked.value) return
  const otp = code.value.trim()
  if (otp.length !== 6) {
    error.value = t('auth.error_code_invalid')
    return
  }

  loading.value = true
  error.value = ''
  try {
    await authService.verifyOtp(email.value.trim(), otp)
    const target = redirectTarget()
    authStore.onLoginSuccess()
    await router.replace(target)
  } catch {
    failCount.value += 1
    // Never retry the same code — clear the field after any failure.
    code.value = ''
    if (failCount.value >= authService.maxOtpFailures) {
      codeLocked.value = true
      error.value = t('auth.error_code_exhausted')
    } else {
      error.value = t('auth.error_code_invalid')
    }
  } finally {
    loading.value = false
    if (!codeLocked.value) focusCode()
  }
}

async function onPasskeyLogin() {
  const typed = email.value.trim()
  loading.value = true
  error.value = ''
  try {
    await authService.loginWithPasskey(isValidEmail(typed) ? typed : undefined)
    const target = redirectTarget()
    authStore.onLoginSuccess()
    await router.replace(target)
  } catch (err) {
    // Dismissing the browser's passkey prompt is not an error worth showing.
    if (passkeyErrorKind(err) !== 'cancelled') error.value = t('auth.passkey_failed')
  } finally {
    loading.value = false
  }
}

async function onResend() {
  resending.value = true
  error.value = ''
  try {
    await authService.requestOtp(email.value.trim())
    resetCodeStep()
  } catch (err) {
    error.value = genericRequestError(err)
  } finally {
    resending.value = false
  }
}

function goBack() {
  step.value = 'email'
  resetCodeStep()
}

function goHome() {
  void router.push('/')
}
</script>

<style scoped>
.login-support {
  margin: 16px 0 0;
  text-align: center;
  font-size: 13px;
  opacity: 0.6;
}

.login-support .support-link {
  color: inherit;
}

.login-page {
  min-height: 100vh;
  width: 100%;
}

.login-panel {
  width: min(400px, 100%);
}

.login-brand {
  font-family: 'Oxanium', sans-serif;
  font-weight: 700;
  font-size: 13px;
  letter-spacing: 0.14em;
  opacity: 0.55;
  margin-bottom: 18px;
}

.login-title {
  margin: 0 0 8px;
  font-size: 22px;
  font-weight: 650;
  line-height: 1.25;
}

.login-subtitle {
  margin: 0 0 22px;
  font-size: 14px;
  line-height: 1.45;
  opacity: 0.65;
  word-break: break-word;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.login-passkey {
  margin-top: 12px;
}

.login-error {
  min-height: 1.35em;
  margin: 2px 0 10px;
  font-size: 13px;
  color: #ff2d95;
  opacity: 0;
}

.login-error--visible {
  opacity: 1;
}

.login-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: 12px;
  margin-top: 14px;
}

.login-paste {
  background: none;
  border: none;
  padding: 0 2px;
  font: inherit;
  font-size: 12px;
  color: inherit;
  opacity: 0.55;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
  white-space: nowrap;
}

.login-paste:hover:not(:disabled) {
  opacity: 1;
}

.login-paste:disabled {
  opacity: 0.3;
  cursor: default;
}

.login-link {
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  font-size: 13px;
  color: inherit;
  opacity: 0.65;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.login-link:hover:not(:disabled) {
  opacity: 1;
}

.login-link:disabled {
  opacity: 0.35;
  cursor: default;
}
</style>
