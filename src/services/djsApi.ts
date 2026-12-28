import { appConfig } from '@/config/appConfig'

export interface DjAnimation {
  from?: { x?: number; y?: number; scale?: number; rotate?: number; opacity?: number; blur?: number }
  order?: string
  stagger?: number
  duration?: number
  ease?: string
  loop?: string
  pen?: boolean
}

export interface DjLook {
  font?: string | null
  color?: string | null
  speed?: number
  animation?: DjAnimation
}

export interface PublicDj {
  look?: DjLook | null
  slugName: string
  name: string
  description: string
  languages: string[]
  labels: string[]
}

const endpoint = appConfig.datanestServer + '/public/djs'

// Anonymous requests must never start the dashboard login flow.
export async function fetchDjs(signal: AbortSignal): Promise<PublicDj[]> {
  const all: PublicDj[] = []
  for (let page = 1; ; page++) {
    const res = await fetch(endpoint + '?size=100&page=' + page, { signal, credentials: 'omit' })
    if (!res.ok) throw new Error('DJ directory unavailable')
    const data: { entries: PublicDj[]; hasMore: boolean } = await res.json()
    all.push(...data.entries)
    if (!data.hasMore) return all
  }
}
