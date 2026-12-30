import { ApiClient, type PagedResult } from './base'
import { appConfig } from '@/config/appConfig'
import type { SubscriptionProductEntry, UserSubscriptionDTO } from './coreApi'

export interface PlanChangePreview {
  /** No paid subscription yet: Stripe's payment page shows the price. */
  checkout: boolean
  /** Charged to the saved card now, in cents. */
  amountDue?: number
  /** Value of the change in cents; negative is credit towards later payments. */
  total?: number
  currency?: string
  prorationDate?: number
}

export interface ChangePlanResult {
  checkoutUrl?: string
  changed?: boolean
  /** The charge did not go through: pay on this page and the plan changes. */
  paymentUrl?: string
}

export interface BillingLinks {
  portalUrl: string
  invoiceUrl?: string
}

class NivaroApiService extends ApiClient {
  constructor() {
    super(appConfig.nivaroServer)
  }

  async getSubscriptionProducts(page = 1, pageSize = 10): Promise<PagedResult<SubscriptionProductEntry>> {
    const res = await this.request<unknown>('/subscriptions/products')
    const entries: SubscriptionProductEntry[] = Array.isArray(res) ? res : []
    return { entries, count: entries.length, pageNum: page, maxPage: 1, pageSize }
  }

  async getCurrentUserSubscription(sync = false): Promise<UserSubscriptionDTO | null> {
    try {
      return await this.request<UserSubscriptionDTO>(`/subscriptions/current${sync ? '?sync=true' : ''}`)
    } catch (error) {
      if (error instanceof Error && error.message.includes('404')) {
        return null
      }
      throw error
    }
  }

  // Free -> paid returns a checkoutUrl to redirect to; paid -> paid switches directly, or returns a
  // paymentUrl when the card was declined or needs authentication.
  async previewPlanChange(planIdentifier: string): Promise<PlanChangePreview> {
    return this.request<PlanChangePreview>('/subscriptions/current/preview', {
      method: 'POST',
      body: JSON.stringify({ plan: planIdentifier }),
    })
  }

  // prorationDate comes from the preview, so the charge matches the amount that was shown.
  async changePlan(planIdentifier: string, prorationDate?: number): Promise<ChangePlanResult> {
    return this.request<ChangePlanResult>('/subscriptions/current', {
      method: 'PATCH',
      body: JSON.stringify({ plan: planIdentifier, prorationDate }),
    })
  }

  async cancelSubscription(): Promise<UserSubscriptionDTO> {
    return this.request<UserSubscriptionDTO>('/subscriptions/current', { method: 'DELETE' })
  }

  async resumeSubscription(): Promise<UserSubscriptionDTO> {
    return this.request<UserSubscriptionDTO>('/subscriptions/current/resume', { method: 'POST' })
  }

  async getBillingLinks(): Promise<BillingLinks> {
    return this.request<BillingLinks>('/subscriptions/current/portal', { method: 'POST' })
  }

  async redeemPromoCode(code: string): Promise<UserSubscriptionDTO> {
    return this.request<UserSubscriptionDTO>('/subscriptions/redeem-promo', {
      method: 'POST',
      body: JSON.stringify({ code }),
    })
  }
}

export const nivaroApiService = new NivaroApiService()
export default nivaroApiService
