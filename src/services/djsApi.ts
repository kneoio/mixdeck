import { appConfig } from '@/config/appConfig'

export interface PublicDj {
  slugName: string
  name: string
  description: string
  languages: string[]
  labels: string[]
}

const endpoint = appConfig.datanestServer + '/public/djs'

// Anonymous requests must never start the dashboard login flow.
export async function fetchDjs(slug: string, signal: AbortSignal): Promise<PublicDj[]> {
  if (slug) {
    if (!/^[\p{L}\p{N}_-]+$/u.test(slug)) return []
    const res = await fetch(endpoint + '/' + encodeURIComponent(slug), { signal, credentials: 'omit' })
    if (res.status === 404) return []
    if (!res.ok) throw new Error('DJ unavailable')
    return [await res.json()]
  }
  const all: PublicDj[] = []
  for (let page = 1; ; page++) {
    const res = await fetch(endpoint + '?size=100&page=' + page, { signal, credentials: 'omit' })
    if (!res.ok) throw new Error('DJ directory unavailable')
    const data: { entries: PublicDj[]; hasMore: boolean } = await res.json()
    all.push(...data.entries)
    if (!data.hasMore) return all
  }
}
