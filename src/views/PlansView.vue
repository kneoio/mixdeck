<template>
  <div>
    <PageHeader :title="t('plans.title')" :subtitle="t('plans.subtitle')" />

    <ActionBar>
      <GsapButton @click="router.push('/profile')"><span>{{ t('common.close') }}</span></GsapButton>
    </ActionBar>

    <GsapSpin :show="subscriptionProductsStore.loading">
      <div v-if="cards.length" style="display: flex; gap: 24px; flex-wrap: wrap; align-items: stretch;">
        <NCard
          v-for="card in cards"
          :key="card.id"
          :class="{ 'plan-glow': card.id === justUpgradedId }"
          :style="card.subscribed ? 'flex: 1; min-width: 240px; max-width: 320px; border: 1px solid var(--vt-c-primary); display: flex; flex-direction: column;' : 'flex: 1; min-width: 240px; max-width: 320px; display: flex; flex-direction: column;'"
          content-style="display: flex; flex-direction: column; flex: 1;"
        >
          <div style="margin-bottom: 16px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <div style="font-size: 18px; font-weight: 700;">{{ card.name }}</div>
              <NTag v-if="card.subscribed" class="current-plan-badge" :class="{ 'plan-glow-badge': card.id === justUpgradedId }" type="success" size="small">{{ t('plans.current') }}</NTag>
              <NTag v-if="card.subscribed && userSubscriptionStore.redeemed" class="current-plan-badge" type="warning" size="small">{{ t('plans.redeemed') }}</NTag>
              <NTag v-if="card.subscribed && cancelDate" class="current-plan-badge" type="error" size="small">{{ t('plans.cancelled_badge') }}</NTag>
            </div>
            <div style="font-size: 28px; font-weight: 800; margin: 8px 0;">
              €{{ card.price }} <span style="font-size: 14px; font-weight: 400; opacity: 0.5;">/ mo</span>
            </div>
            <div style="font-size: 13px; opacity: 0.55;">{{ card.description }}</div>
            <NAlert v-if="card.subscribed && overdue" type="error" :show-icon="false" style="margin-top: 12px; font-size: 13px;">
              {{ t('plans.payment_overdue') }}
              <div style="margin-top: 8px;">
                <GsapButton type="primary" size="small" :disabled="openingBilling" @click="openBilling(true)"><span>{{ t('plans.pay_now') }}</span></GsapButton>
              </div>
            </NAlert>
            <NAlert v-if="card.subscribed && cancelDate" type="warning" :show-icon="false" style="margin-top: 12px; font-size: 13px;">
              {{ t('plans.cancel_scheduled', { date: cancelDate }) }}
              <div style="margin-top: 8px;">
                <GsapButton type="primary" size="small" :disabled="resuming" @click="resume"><span>{{ t('plans.keep_plan') }}</span></GsapButton>
              </div>
            </NAlert>
          </div>
          <NDivider style="margin: 0 0 16px;" />
          <ul style="list-style: none; padding: 0; margin: 0 0 24px; display: flex; flex-direction: column; gap: 10px; font-size: 13px; flex: 1;">
            <li v-for="feature in card.features" :key="feature">✓ {{ feature }}</li>
          </ul>
          <div v-if="!card.subscribed && (card.identifier === PRO_IDENTIFIER || card.identifier === PLUS_IDENTIFIER)" style="margin-top: -8px; margin-bottom: 16px; display: flex; gap: 16px;">
            <NInput v-model:value="promoCodes[card.identifier]" size="small" clearable :placeholder="t('plans.promo_placeholder')" @keyup.enter="redeemPromo(card.identifier)" />
            <GsapButton type="error" size="small" :disabled="!promoCodes[card.identifier] || redeeming" @click="redeemPromo(card.identifier)">
              <span>{{ redeeming ? t('plans.processing') : t('plans.promo_apply') }}</span>
            </GsapButton>
          </div>
          <GsapButton v-if="card.subscribed && hasStripeCustomer" block :disabled="openingBilling" style="margin-bottom: 8px;" @click="openBilling(false)">
            <span>{{ t('plans.update_card') }}</span>
          </GsapButton>
          <GsapButton
            block
            :disabled="card.subscribed || !!cancelDate || subscribing === card.identifier"
            :type="card.action === 'upgrade' ? 'primary' : 'default'"
            @click="subscribe(card)"
          >
            <span>{{ subscribing === card.identifier ? t('plans.processing') : card.subscribed ? t('plans.current') : card.action === 'upgrade' ? t('plans.upgrade') : t('plans.downgrade') }}</span>
          </GsapButton>
        </NCard>
      </div>
      <NEmpty v-else :description="t('common.no_data')" />
    </GsapSpin>

    <p class="support-line">{{ t('plans.support_hint') }} <a class="support-link" href="mailto:support@mixpla.io">support@mixpla.io</a></p>

    <NModal
      :show="!!pendingChange"
      preset="card"
      class="plan-confirm"
      :title="pendingChange ? t('plans.confirm_title', { plan: pendingChange.planName }) : ''"
      style="width: min(440px, 92vw); border-radius: 0;"
      @update:show="pendingChange = null"
    >
      <p v-for="line in pendingChange?.lines" :key="line" style="margin: 0 0 10px;">{{ line }}</p>
      <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 20px;">
        <GsapButton class="square" @click="pendingChange = null"><span>{{ t('plans.confirm_back') }}</span></GsapButton>
        <GsapButton class="square" type="primary" @click="confirmChange"><span>{{ t('plans.confirm_yes') }}</span></GsapButton>
      </div>
    </NModal>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { NAlert, NCard, NDivider, NEmpty, NInput, NModal, NTag, useMessage } from 'naive-ui'
import GsapButton from '@/components/GsapButton.vue'
import GsapSpin from '@/components/GsapSpin.vue'
import PageHeader from '@/components/PageHeader.vue'
import ActionBar from '@/components/ActionBar.vue'
import { useSubscriptionProductsStore } from '@/stores/subscriptionProducts'
import { useUserSubscriptionStore } from '@/stores/userSubscription'
import nivaroApiService, { type PlanChangePreview } from '@/services/nivaroApi'
import { getErrorMessage } from '@/utils/errorHandler'

interface SubscriptionProductViewEntry {
  id: string
  identifier: string
  name: string
  description: string
  price: number
  maxStations?: number
  maxSongs?: number
  stripePriceId?: string
  stripeProductId?: string
  active?: boolean
  subscribed?: boolean
}

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const message = useMessage()
const subscriptionProductsStore = useSubscriptionProductsStore()
const userSubscriptionStore = useUserSubscriptionStore()
const subscribing = ref<string | null>(null)
const pendingChange = ref<{ identifier: string; planName: string; price: number; lines: string[]; prorationDate?: number } | null>(null)
const justUpgradedId = ref<string | null>(null)
const redeeming = ref(false)
const resuming = ref(false)
const openingBilling = ref(false)
const PRO_IDENTIFIER = 'mixpla_pro'
const PLUS_IDENTIFIER = 'mixpla_plus'
const promoCodes = reactive<Record<string, string>>({
  [PRO_IDENTIFIER]: '',
  [PLUS_IDENTIFIER]: '',
})

/** The description is plain text; older products hold JSON with the text under `name`. */
function descriptionText(raw: string | undefined): string {
  const trimmed = raw?.trim()
  if (!trimmed?.startsWith('{')) return trimmed ?? ''
  try {
    return (JSON.parse(trimmed) as { name?: string }).name ?? ''
  } catch {
    return trimmed
  }
}

const cancelDate = computed(() => {
  const cancelAt = userSubscriptionStore.subscription?.cancelAt
  if (!cancelAt) return null
  return new Date(cancelAt).toLocaleDateString(locale.value, { year: 'numeric', month: 'long', day: 'numeric' })
})

const overdue = computed(() => userSubscriptionStore.subscriptionStatus === 'past_due')
// Promo and hand-granted plans have no Stripe customer, so they have no card to manage.
const hasStripeCustomer = computed(() => !!userSubscriptionStore.subscription?.stripeCustomerId?.startsWith('cus_'))

const cards = computed(() => {
  const subscriptionType = userSubscriptionStore.subscriptionType
  // Backend reports the free tier as subscriptionType "free" (or unset), which doesn't
  // match the "mixpla_free" product identifier.
  const isOnFreePlan = !subscriptionType || subscriptionType === 'free'

  const mapped = (subscriptionProductsStore.products as SubscriptionProductViewEntry[])
    .map((entry) => {
      const name = entry.name || entry.identifier
      const features: string[] = []
      if (entry.maxStations !== undefined) features.push(`${t('plans.feat_max_stations')}: ${entry.maxStations}`)
      if (entry.maxSongs !== undefined) features.push(`${t('plans.feat_max_songs')}: ${entry.maxSongs.toLocaleString()}`)

      return {
        id: entry.id,
        identifier: entry.identifier,
        name,
        price: entry.price,
        description: descriptionText(entry.description),
        features,
        subscribed: entry.identifier === subscriptionType || (isOnFreePlan && entry.identifier === 'mixpla_free'),
      }
    })

  const currentPrice = mapped.find((c) => c.subscribed)?.price ?? 0

  return mapped.map((card) => ({
    ...card,
    action: card.price > currentPrice ? 'upgrade' : 'downgrade',
  }))
})

onMounted(async () => {
  try {
    // Stripe redirects here after checkout; force-sync in case the webhook hasn't landed yet.
    await userSubscriptionStore.refresh(true)
    await subscriptionProductsStore.loadProducts()

    if (route.query.upgraded) {
      const subscribedCard = cards.value.find((c) => c.subscribed)
      if (subscribedCard) {
        justUpgradedId.value = subscribedCard.id
        setTimeout(() => { justUpgradedId.value = null }, 1800)
      }
      router.replace({ query: {} })
    }
  } catch {
    // server unavailable — empty state shown
  }
})

function money(amount: number, currency = 'eur'): string {
  return new Intl.NumberFormat(locale.value, { style: 'currency', currency }).format(amount)
}

function changeLines(preview: PlanChangePreview, price: number): string[] {
  const currency = preview.currency
  const due = preview.amountDue ?? 0
  const total = preview.total ?? 0
  const lines = [due > 0 ? t('plans.confirm_charge', { amount: money(due / 100, currency) }) : t('plans.confirm_no_charge')]
  if (total < 0) lines.push(t('plans.confirm_credit', { amount: money(-total / 100, currency) }))
  else if (total > due) lines.push(t('plans.confirm_credit_used', { amount: money((total - due) / 100, currency) }))
  lines.push(t('plans.confirm_monthly', { price: money(price, currency) }))
  return lines
}

// Going to Free keeps the paid period, except for promo plans and overdue payments, which end at once.
function freeLines(): string[] {
  const periodEnd = userSubscriptionStore.subscription?.currentPeriodEnd
  if (!periodEnd || !hasStripeCustomer.value || userSubscriptionStore.redeemed || overdue.value) {
    return [t('plans.confirm_free_now')]
  }
  const date = new Date(periodEnd).toLocaleDateString(locale.value, { year: 'numeric', month: 'long', day: 'numeric' })
  return [t('plans.confirm_free_later', { date })]
}

async function subscribe(card: { identifier: string; name: string; price: number }) {
  const change = { identifier: card.identifier, planName: card.name, price: card.price }
  if (card.price === 0) {
    pendingChange.value = { ...change, lines: freeLines() }
    return
  }
  subscribing.value = card.identifier
  try {
    const preview = await nivaroApiService.previewPlanChange(card.identifier)
    if (preview.checkout) {
      await applyChange(card.identifier, card.price)
      return
    }
    pendingChange.value = { ...change, lines: changeLines(preview, card.price), prorationDate: preview.prorationDate }
    subscribing.value = null
  } catch (error) {
    message.error(getErrorMessage(error))
    subscribing.value = null
  }
}

async function confirmChange() {
  const change = pendingChange.value
  if (!change) return
  pendingChange.value = null
  await applyChange(change.identifier, change.price, change.prorationDate)
}

async function applyChange(planIdentifier: string, price: number, prorationDate?: number) {
  subscribing.value = planIdentifier
  try {
    if (price === 0) {
      const subscription = await nivaroApiService.cancelSubscription()
      userSubscriptionStore.setSubscription(subscription)
    } else {
      const result = await nivaroApiService.changePlan(planIdentifier, prorationDate)
      const redirectUrl = result.checkoutUrl ?? result.paymentUrl
      if (redirectUrl) {
        window.location.href = redirectUrl
        return
      }
      await userSubscriptionStore.refresh()
    }
    await subscriptionProductsStore.loadProducts()
    message.success(cancelDate.value ? t('plans.cancel_success', { date: cancelDate.value }) : t('plans.subscribe_success'))
  } catch (error) {
    message.error(getErrorMessage(error))
  } finally {
    subscribing.value = null
  }
}

async function resume() {
  resuming.value = true
  try {
    userSubscriptionStore.setSubscription(await nivaroApiService.resumeSubscription())
    message.success(t('plans.subscribe_success'))
  } catch (error) {
    message.error(getErrorMessage(error))
  } finally {
    resuming.value = false
  }
}

async function openBilling(payInvoice: boolean) {
  openingBilling.value = true
  try {
    const links = await nivaroApiService.getBillingLinks()
    window.location.href = (payInvoice && links.invoiceUrl) || links.portalUrl
  } catch (error) {
    message.error(getErrorMessage(error))
  } finally {
    openingBilling.value = false
  }
}

async function redeemPromo(planIdentifier: string) {
  const code = promoCodes[planIdentifier]
  if (!code) return
  redeeming.value = true
  try {
    const subscription = await nivaroApiService.redeemPromoCode(code.trim())
    userSubscriptionStore.setSubscription(subscription)
    await subscriptionProductsStore.loadProducts(undefined, undefined, true)
    promoCodes[planIdentifier] = ''
    message.success(t('plans.promo_success'))
  } catch (error) {
    message.error(getErrorMessage(error))
  } finally {
    redeeming.value = false
  }
}
</script>

<style scoped>
.support-line {
  margin-top: 24px;
  font-size: 13px;
  opacity: 0.6;
}

.support-link {
  color: inherit;
}

.square,
.square :deep(*) {
  border-radius: 0 !important;
}

@keyframes plan-glow-pulse {
  0% { box-shadow: 0 0 0 0 rgba(124, 58, 237, 0); }
  30% { box-shadow: 0 0 22px 4px rgba(124, 58, 237, 0.55); }
  100% { box-shadow: 0 0 0 0 rgba(124, 58, 237, 0); }
}

.plan-glow {
  animation: plan-glow-pulse 1.6s ease-out;
}

@keyframes plan-glow-badge-pulse {
  0% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); }
  30% { box-shadow: 0 0 10px 3px rgba(34, 197, 94, 0.7); }
  100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); }
}

.plan-glow-badge {
  animation: plan-glow-badge-pulse 1.6s ease-out;
}

.current-plan-badge {
  border-radius: 3px !important;
}
</style>
