<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { gsap } from 'gsap'
import {
  NSpace, NForm, NFormItem, NInput, NSelect, NTreeSelect, NDynamicTags,
  NTabs, NTabPane, NUpload, NProgress, NTag, NButton, NPopover, NPopselect, NTree, NScrollbar, NEmpty, NIcon, NDatePicker, useMessage,
} from 'naive-ui'
import { CheckmarkCircle, ArrowUpOutline, ArrowDownOutline, CopyOutline, RefreshOutline } from '@vicons/ionicons5'
import GsapButton from '@/components/GsapButton.vue'
import type { UploadCustomRequestOptions } from 'naive-ui'
import FormWrapper from '@/components/FormWrapper.vue'
import AudioMiniPlayer from '@/components/AudioMiniPlayer.vue'
import LedIndicator from '@/components/LedIndicator.vue'
import ShareDialog from '@/components/forms/ShareDialog.vue'
import { useSoundFragmentsStore, FRAGMENT_TYPE_VALUES } from '@/stores/soundFragments'
import { useAudioPlayerStore } from '@/stores/audioPlayer'
import { useBrandsStore } from '@/stores/brands'
import { useUserSubscriptionStore } from '@/stores/userSubscription'
import { useDictionaryStore } from '@/stores/dictionary'
import type { Label } from '@/stores/labels'
import datanestApiService from '@/services/datanestApi'
import { useRoute, useRouter } from 'vue-router'
import { handleApiError } from '@/utils/notificationService'
import { normalizeIdList, toGenreTreeOptions } from '@/utils/genreTree'

const { t } = useI18n()

const fragmentTypeOptions = computed(() =>
  FRAGMENT_TYPE_VALUES.map(v => ({
    label: t(`fragmentForm.type_${v.toLowerCase()}`),
    value: v,
  }))
)

const route = useRoute()
const router = useRouter()
const store = useSoundFragmentsStore()
const brandsStore = useBrandsStore()
const userSubscriptionStore = useUserSubscriptionStore()
const dictionaryStore = useDictionaryStore()
const audioPlayer = useAudioPlayerStore()
const message = useMessage()


const brandSlug = computed(() => route.params.slug as string)
const isEditing = computed(() => !!route.params.fragmentId && route.params.fragmentId !== 'new')
const fragmentSlug = computed(() => (isEditing.value ? String(route.params.fragmentId) : ''))
const loading = ref(false)
const showShareDialog = ref(false)
const activeTab = ref('properties')
const isTabChangeFromValidation = ref(false)
const isMobile = ref(false)

const titleFieldRef = ref<HTMLElement | null>(null)
const artistFieldRef = ref<HTMLElement | null>(null)
const genresFieldRef = ref<HTMLElement | null>(null)
const audioFileFieldRef = ref<HTMLElement | null>(null)
const streamUrlFieldRef = ref<HTMLElement | null>(null)

type ValidationField = 'title' | 'artist' | 'genres' | 'audioFile' | 'streamUrl'

const fieldErrors = ref<Record<ValidationField, string>>({
  title: '',
  artist: '',
  genres: '',
  audioFile: '',
  streamUrl: '',
})

const regDate = ref('')
const lastModifiedDate = ref('')
const likes = ref(0)
const dislikes = ref(0)
const rawAddInfo = ref<Record<string, any> | null>(null)

const MOOD_THRESHOLD = 0.5
const DANCEABLE_THRESHOLD = 0.6

function tempoBand(bpm: number): string {
  if (bpm < 70) return 'slow'
  if (bpm < 100) return 'mid-tempo'
  if (bpm < 130) return 'upbeat'
  return 'fast'
}

function dominantMoods(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return ''
  const present = Object.entries(raw as Record<string, unknown>)
    .map(([name, score]) => ({ name, score: Number(score) }))
    .filter(m => !Number.isNaN(m.score) && m.score >= MOOD_THRESHOLD)
  present.sort((a, b) => b.score - a.score)
  return present.map(m => m.name).join('/')
}

function genreParts(entry: any): { category: string; name: string } {
  const g = entry?.genre
  if (typeof g !== 'string') return { category: '', name: '' }
  const sep = g.lastIndexOf('---')
  return sep >= 0
    ? { category: g.slice(0, sep).trim(), name: g.slice(sep + 3).trim() }
    : { category: '', name: g.trim() }
}

function formatPercent(score: number): string {
  return `${(score * 100).toFixed(1)}%`
}

const GENRE_COLORS = ['#7C3AED', '#2563eb', '#0d9488', '#ca8a04', '#db2777', '#65a30d', '#c2410c', '#4f46e5']

/** All detected genres (not just the top one/two used for the vibe phrase), sorted strongest first. */
function allGenres(raw: unknown): { name: string; category: string; percent: string; width: number; color: string }[] {
  if (!Array.isArray(raw)) return []
  const parsed = raw
    .map(entry => ({ ...genreParts(entry), score: Number(entry?.score) }))
    .filter(g => g.name && !Number.isNaN(g.score))
    .sort((a, b) => b.score - a.score)
  const nameCounts = new Map<string, number>()
  parsed.forEach(g => nameCounts.set(g.name, (nameCounts.get(g.name) ?? 0) + 1))
  const total = parsed.reduce((sum, g) => sum + g.score, 0)
  return parsed.map((g, i) => {
    const showCategory = (nameCounts.get(g.name) ?? 0) > 1 && !!g.category
    const normalized = total > 0 ? g.score / total : 0
    return {
      name: g.name,
      category: showCategory ? g.category : '',
      percent: formatPercent(normalized),
      width: normalized * 100,
      color: GENRE_COLORS[i % GENRE_COLORS.length],
    }
  })
}

/** Mirrors com.semantyca.jesoos.service.live.scripting.AddInfoInterpreter's DJ-relevant vibe fields. */
const tempoBpm = computed(() => {
  const bpm = Number(rawAddInfo.value?.bpm)
  if (rawAddInfo.value?.bpm === undefined || rawAddInfo.value?.bpm === null || Number.isNaN(bpm)) return null
  return bpm
})

const tempoInfo = computed(() => {
  const bpm = tempoBpm.value
  if (bpm === null) return ''
  return `${tempoBand(bpm)} (${Math.round(bpm)} BPM)`
})

const keyInfo = computed(() => {
  const key = rawAddInfo.value?.key
  const scale = rawAddInfo.value?.scale
  const parts = [
    typeof key === 'string' && key.trim() ? key.trim() : '',
    typeof scale === 'string' && scale.trim() ? scale.trim() : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' ') : ''
})

const moodInfo = computed(() => dominantMoods(rawAddInfo.value?.moods))

const genreRows = computed(() => allGenres(rawAddInfo.value?.top_genres))

// A segment's width comes from its score, so narrow genres clip their label. Only those get a
// tooltip - measured after render rather than guessed, since it depends on the rendered font.
const genreBarRef = ref<HTMLElement | null>(null)
const clippedGenres = ref(new Set<string>())

function updateGenreClipping() {
  const el = genreBarRef.value
  if (!el) return
  const clipped = new Set<string>()
  el.querySelectorAll<HTMLElement>('.add-info-genre-bar__label').forEach(label => {
    const name = label.dataset.genre
    if (name && label.scrollWidth > label.clientWidth) clipped.add(name)
  })
  clippedGenres.value = clipped
}

const isDanceable = computed(() => {
  const d = Number(rawAddInfo.value?.danceability)
  return !Number.isNaN(d) && d >= DANCEABLE_THRESHOLD
})
const hasDanceabilityData = computed(() => rawAddInfo.value?.danceability !== undefined && rawAddInfo.value?.danceability !== null)

const isAiGenerated = computed(() => rawAddInfo.value?.ai_generated_metadata_check?.suspected_ai_generated === true)
const hasAiCheckData = computed(() => !!rawAddInfo.value?.ai_generated_metadata_check)

const hasVibeInfo = computed(() =>
  !!(tempoInfo.value || keyInfo.value || moodInfo.value || genreRows.value.length || hasDanceabilityData.value || hasAiCheckData.value)
)

interface SharedWithEntry {
  targetBrand: string
  status?: number
  shared?: boolean
  stationPlay?: boolean
}
const sharedWith = ref<SharedWithEntry[]>([])

/** Shares sent to people by email, shown next to the station shares. */
const personShares = ref<SharedWithEntry[]>([])

async function loadPersonShares() {
  if (!fragmentSlug.value) return
  try {
    const shares = await datanestApiService.getSentShares(fragmentSlug.value)
    personShares.value = shares.map(s => ({ targetBrand: s.email, status: s.status, stationPlay: s.allowStationPlay }))
  } catch {
    // the sharing tab still lists station shares
  }
}

const activeSharedWith = computed(() =>
  [...personShares.value, ...sharedWith.value].filter(e => e.targetBrand)
)

// 506=PENDING, 500=ACCEPTED, 501=REJECTED (same enum as ReceivedView). Rejected is shown muted/
// neutral here rather than as an alarming red tag - the sharer just needs to know it wasn't taken
// up, not feel like something went wrong.
function sharedWithStatusInfo(entry: SharedWithEntry) {
  if (entry.status === 506) return { text: t('playlistView.status_pending'), type: 'warning' as const }
  if (entry.status === 501) return { text: t('fragmentForm.sharing_status_not_accepted'), type: 'default' as const }
  return { text: t('playlistView.status_accepted'), type: 'success' as const }
}

function normalizeSharedWith(raw: unknown): SharedWithEntry[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((e: any) => ({
      targetBrand: String(e?.targetBrand ?? '').trim(),
      status: typeof e?.status === 'number' ? e.status : undefined,
      shared: typeof e?.shared === 'boolean' ? e.shared : undefined,
    }))
    .filter(e => e.targetBrand)
}

// File upload state
const existingUrl = ref('')
const existingFileName = ref('')
const isOpusPreview = ref(false)
const isPlayerPlaying = computed(() => {
  const id = fragmentSlug.value || existingUrl.value
  return !!id && audioPlayer.isTrackPlaying(id)
})
const uploadProgress = ref(0)
const isUploading = ref(false)
const uploadedFileNames = ref<string[]>([])  // newly uploaded during this session

const formData = ref({
  type: 'SONG' as string,
  title: '',
  artist: '',
  album: '',
  description: '',
  genres: [] as string[],
  labels: [] as string[],
  representedInBrands: brandSlug.value ? [brandSlug.value] : [] as string[],
  expiresAt: '' as string | null,
  length: null as number | null,
  source: 'USER_UPLOAD' as string,
  streamUrl: '' as string,
  playCode: '' as string,
  playCodeExpiresAt: null as string | null,
})

const sourceOptions = computed(() => [
  { label: t('fragmentForm.source_user_upload'), value: 'USER_UPLOAD' },
  { label: t('fragmentForm.source_stream'), value: 'STREAM' },
])

const genreTreeOptions = computed(() => toGenreTreeOptions(dictionaryStore.genres))
const genreSearchQuery = ref('')

function findGenreLabel(nodes: { label: string; key: string; children?: any[] }[], id: string): string | undefined {
  for (const node of nodes) {
    if (node.key === id) return node.label
    if (node.children) {
      const found = findGenreLabel(node.children, id)
      if (found) return found
    }
  }
  return undefined
}

function genreLabelById(id: string) {
  return findGenreLabel(genreTreeOptions.value, id) || id
}

function removeGenre(id: string) {
  formData.value.genres = formData.value.genres.filter(x => x !== id)
}

const LABEL_CATEGORY = 'sound_fragment'
const labelCatalog = ref<Map<string, Label>>(new Map())

// Free-text tags the user is adding this session — resolved into real personal labels
// server-side as part of the SoundFragment save call, not created eagerly.
const customTags = ref<string[]>([])

const existingLabelChips = computed(() =>
  formData.value.labels
    .map(id => labelCatalog.value.get(id))
    .filter((l): l is Label => !!l)
)

function labelDisplayText(l: Label) {
  const name = l.localizedName?.en || l.identifier
  return l.owner === null ? `🔒 ${name}` : name
}

const labelDisplayTags = computed(() => [
  ...existingLabelChips.value.map(labelDisplayText),
  ...customTags.value,
])

const availableLabelOptions = computed(() =>
  Array.from(labelCatalog.value.values())
    .filter(l => !formData.value.labels.includes(l.id))
    .map(l => ({ label: labelDisplayText(l), value: l.id }))
)

const labelSearchQuery = ref('')
const labelPickerShow = ref(false)
const labelSearchInputRef = ref<{ focus: () => void } | null>(null)
const genreSearchInputRef = ref<{ focus: () => void } | null>(null)
const genrePickerShow = ref(false)

const filteredAvailableLabelOptions = computed(() => {
  const q = labelSearchQuery.value.trim().toLowerCase()
  if (!q) return availableLabelOptions.value
  return availableLabelOptions.value.filter(o => o.label.toLowerCase().includes(q))
})

function focusSearchInput(input: { focus: () => void } | null | undefined) {
  nextTick(() => input?.focus())
}

function onLabelPickerShow(show: boolean) {
  labelPickerShow.value = show
  if (show) focusSearchInput(labelSearchInputRef.value)
}

function onGenrePickerShow(show: boolean) {
  genrePickerShow.value = show
  if (show) focusSearchInput(genreSearchInputRef.value)
}

function addExistingLabel(id: string | null) {
  if (id && !formData.value.labels.includes(id)) {
    formData.value.labels.push(id)
  }
  labelSearchQuery.value = ''
  labelPickerShow.value = false
}

async function loadLabelCatalog() {
  const result = await datanestApiService.getPagedDictionary<Label>(`/labels/only/category/${LABEL_CATEGORY}`, 1, 500)
  labelCatalog.value = new Map(result.entries.map(l => [l.id, l]))
}

function removeExistingLabel(id: string) {
  formData.value.labels = formData.value.labels.filter(x => x !== id)
}

function findExistingLabelByDisplayTag(tag: string) {
  return existingLabelChips.value.find(l => labelDisplayText(l) === tag)
}

function handleNewLabelInput(tags: string[]) {
  const trimmed = tags[0]?.trim()
  if (trimmed) customTags.value.push(trimmed)
}

function handleLabelTagsChange(newTags: string[]) {
  const previous = labelDisplayTags.value
  const removed = previous.filter(tag => !newTags.includes(tag))
  const added = newTags.filter(tag => !previous.includes(tag))

  for (const tag of removed) {
    const existing = findExistingLabelByDisplayTag(tag)
    if (existing) {
      if (existing.owner !== null) removeExistingLabel(existing.id)
      continue
    }
    customTags.value = customTags.value.filter(t => t !== tag)
  }

  for (const tag of added) {
    const trimmed = tag.trim()
    if (trimmed) customTags.value.push(trimmed)
  }
}

const isProPlan = computed(() => !!userSubscriptionStore.subscriptionType?.toUpperCase().endsWith('PRO'))

const brandOptions = computed(() =>
  brandsStore.brands.map(b => ({
    label: b.localizedName?.['en'] || b.title || b.slugName || '',
    value: b.slugName!,
  }))
)

const availableBrandOptions = computed(() =>
  brandOptions.value.filter(o => !formData.value.representedInBrands.includes(o.value))
)

function brandLabelById(id: string) {
  return brandOptions.value.find(o => o.value === id)?.label || id
}

function isKnownBrand(id: string) {
  return brandOptions.value.some(o => o.value === id)
}

const boostByBrand = ref<Record<string, number>>({})

function clampBoost(n: number) {
  return Math.min(2, Math.max(-1, Math.trunc(n)))
}

function parseBoosts(raw: unknown, brands: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const id of brands) out[id] = 0
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const n = typeof v === 'number' ? v : Number(v)
    if (!Number.isFinite(n)) continue
    out[k] = clampBoost(n)
  }
  return out
}

function assignedBoosts(): Record<string, number> {
  const out: Record<string, number> = {}
  for (const id of formData.value.representedInBrands) out[id] = brandBoost(id)
  return out
}

function brandBoost(id: string) {
  return boostByBrand.value[id] ?? 0
}

function boostUpColor(id: string) {
  const b = brandBoost(id)
  if (b >= 2) return '#888'
  if (b >= 1) return '#22c55e'
  return '#888'
}

function boostDownColor(id: string) {
  return '#888'
}

function boostCaption(id: string) {
  const b = brandBoost(id)
  if (b >= 2) return t('fragmentForm.boost_super')
  if (b >= 1) return t('fragmentForm.boost_boost')
  if (b <= -1) return t('fragmentForm.boost_quarantine')
  return t('fragmentForm.boost_nothing')
}

function boostCaptionColor(id: string) {
  const b = brandBoost(id)
  if (b >= 2) return '#f59e0b'
  if (b >= 1) return '#22c55e'
  if (b <= -1) return '#ef4444'
  return '#888'
}

function changeBrandBoost(id: string, delta: number, e: MouseEvent) {
  e.stopPropagation()
  e.preventDefault()
  if (!isKnownBrand(id)) return
  const cur = brandBoost(id)
  const next = clampBoost(cur + delta)
  if (next === cur) return
  boostByBrand.value = { ...boostByBrand.value, [id]: next }
}

function removeBrand(id: string) {
  if (!isKnownBrand(id)) return
  formData.value.representedInBrands = formData.value.representedInBrands.filter(x => x !== id)
  const nextBoost = { ...boostByBrand.value }
  delete nextBoost[id]
  boostByBrand.value = nextBoost
}

function addBrand(id: string | null) {
  if (id && !formData.value.representedInBrands.includes(id)) {
    formData.value.representedInBrands.push(id)
    if (boostByBrand.value[id] == null) {
      boostByBrand.value = { ...boostByBrand.value, [id]: 0 }
    }
  }
}

const returnToRoute = computed(() => {
  const value = route.query.returnTo
  return typeof value === 'string' && value ? value : null
})
const isSharedRoute = computed(() => route.path.startsWith('/shared'))
const backRoute = computed(() => returnToRoute.value ?? (isSharedRoute.value ? '/shared' : (brandSlug.value ? `/playlist?brand=${encodeURIComponent(brandSlug.value)}` : '/playlist')))
const formLabelPlacement = computed(() => (isMobile.value ? 'top' : 'left'))

const playCodeExpiresAtValue = computed(() => {
  const v = formData.value.playCodeExpiresAt
  if (!v) return null
  const t = Date.parse(v)
  return Number.isNaN(t) ? null : t
})

function onPlayCodeExpiresAtChange(v: number | null) {
  formData.value.playCodeExpiresAt = v == null ? null : new Date(v).toISOString()
}

function setPlayCodeExpiresIn(unit: 'week' | 'month') {
  const d = new Date()
  if (unit === 'week') d.setDate(d.getDate() + 7)
  else d.setMonth(d.getMonth() + 1)
  formData.value.playCodeExpiresAt = d.toISOString()
}

function generatePlayCode() {
  const slug = fragmentSlug.value.trim()
  if (!slug) return
  formData.value.playCode = slug.slice(0, 64)
}

async function copyPlayCode() {
  const code = formData.value.playCode
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
    message.success(t('fragmentForm.play_code_copied'))
  } catch {
    message.error(t('help.copy_failed'))
  }
}

function buildFragmentInfoText(): string {
  const lines: string[] = []
  const title = formData.value.title.trim()
  const artist = formData.value.artist.trim()
  const name = [title, artist].filter(Boolean).join(' - ')
  if (name) lines.push(name)

  const genres = formData.value.genres.map(genreLabelById).filter(Boolean)
  if (genres.length) lines.push(`${t('fragmentForm.genres')}: ${genres.join(', ')}`)

  const labels = labelDisplayTags.value
    .map(tag => tag.replace(/^🔒\s*/, '').trim())
    .filter(Boolean)
  if (labels.length) lines.push(`${t('fragmentForm.labels')}: ${labels.join(', ')}`)

  const vibeParts: string[] = []
  if (tempoInfo.value) vibeParts.push(tempoInfo.value)
  if (keyInfo.value) vibeParts.push(keyInfo.value)
  if (moodInfo.value) vibeParts.push(moodInfo.value)
  if (hasDanceabilityData.value) {
    vibeParts.push(isDanceable.value ? 'Danceable' : t('fragmentForm.add_info_not_danceable'))
  }
  if (genreRows.value.length) {
    vibeParts.push(
      genreRows.value
        .map(g => (g.category ? `${g.category} · ${g.name}` : g.name))
        .join(', ')
    )
  }
  if (vibeParts.length) lines.push(`${t('fragmentForm.add_info_vibe')}: ${vibeParts.join(' · ')}`)

  const desc = formData.value.description.trim()
  if (desc) {
    lines.push('')
    lines.push(`${t('fragmentForm.description')}:`)
    lines.push(desc)
  }

  const playCode = formData.value.playCode.trim()
  if (playCode) lines.push(`${t('fragmentForm.play_code')}: ${playCode}`)

  return lines.join('\n').trim()
}

async function copyFragmentInfo() {
  const text = buildFragmentInfoText()
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    message.success(t('fragmentForm.info_copied'))
  } catch {
    message.error(t('help.copy_failed'))
  }
}

function updateIsMobile() {
  isMobile.value = window.innerWidth <= 768
}

function handleResize() {
  updateIsMobile()
  updateGenreClipping()
}

const formTitle = computed(() => {
  const title = formData.value.title.trim()
  const artist = formData.value.artist.trim()
  if (title || artist) {
    return [title, artist].filter(Boolean).join(' - ')
  }
  if (!isEditing.value) return ''
  return t('fragmentForm.edit_title')
})

const formSubtitle = computed(() =>
  isEditing.value ? t('fragmentForm.edit_subtitle') : t('fragmentForm.create_subtitle')
)

function getFieldRef(field: ValidationField) {
  if (field === 'title') return titleFieldRef.value
  if (field === 'artist') return artistFieldRef.value
  if (field === 'genres') return genresFieldRef.value
  if (field === 'streamUrl') return streamUrlFieldRef.value
  return audioFileFieldRef.value
}

function getFieldLabel(field: ValidationField) {
  if (field === 'title') return t('fragmentForm.title')
  if (field === 'artist') return t('fragmentForm.artist')
  if (field === 'genres') return t('fragmentForm.genres')
  if (field === 'streamUrl') return t('fragmentForm.stream_url')
  return t('fragmentForm.audio_file')
}

function clearFieldError(field: ValidationField) {
  if (!fieldErrors.value[field]) return
  fieldErrors.value[field] = ''
  const target = getFieldRef(field)
  if (target) {
    gsap.to(target, {
      borderLeftColor: 'rgba(255,77,79,0)',
      duration: 0.2,
      ease: 'power1.out',
    })
  }
}

function clearAllFieldErrors() {
  const allFields: ValidationField[] = ['title', 'artist', 'genres', 'audioFile', 'streamUrl']
  for (const field of allFields) {
    clearFieldError(field)
  }
}

async function showFieldError(field: ValidationField, customMessage?: string) {
  fieldErrors.value[field] = customMessage ?? t('common.required_field', { field: getFieldLabel(field) })
  await nextTick()
  const target = getFieldRef(field)
  if (!target) return
  gsap.killTweensOf(target)
  gsap.fromTo(
    target,
    { borderLeftColor: 'rgba(255,77,79,0)' },
    { borderLeftColor: 'rgba(255,77,79,0.95)', duration: 0.24, repeat: 1, yoyo: true, ease: 'power1.out' }
  )
}

async function validateBeforeSave() {
  const invalidFields: ValidationField[] = []
  const isStream = formData.value.source === 'STREAM'

  if (!formData.value.title.trim()) invalidFields.push('title')
  if (!formData.value.artist.trim()) invalidFields.push('artist')
  if (!Array.isArray(formData.value.genres) || !formData.value.genres.length) invalidFields.push('genres')
  if (isStream) {
    if (!formData.value.streamUrl.trim()) invalidFields.push('streamUrl')
  } else {
    if (!existingUrl.value && !uploadedFileNames.value.length) invalidFields.push('audioFile')
  }

  const allFields: ValidationField[] = ['title', 'artist', 'genres', 'audioFile', 'streamUrl']
  for (const field of allFields) {
    if (!invalidFields.includes(field)) clearFieldError(field)
  }

  if (!invalidFields.length) return true

  isTabChangeFromValidation.value = true
  activeTab.value = 'properties'
  await nextTick()
  isTabChangeFromValidation.value = false
  await Promise.all(invalidFields.map(field => showFieldError(field)))
  return false
}


async function handleFileCapture({ file, onFinish, onError }: UploadCustomRequestOptions) {
  const chosen = file.file
  if (!chosen) { onFinish?.(); return }

  isUploading.value = true
  uploadProgress.value = 1

  try {
    // Use existing ID or "temp" — server links temp uploads on save via newlyUploaded
    const fragmentId = (route.params.fragmentId as string) || 'temp'
    const res = await datanestApiService.uploadFragmentFile(fragmentId, chosen, (p) => { uploadProgress.value = p })

    uploadedFileNames.value.push(chosen.name)

    // Apply metadata returned by server (title, artist, album, length, genres)
    const meta = res?.metadata ?? res?.payload?.metadata
    if (meta) {
      if (meta.title && !formData.value.title) formData.value.title = meta.title
      if (meta.artist && !formData.value.artist) formData.value.artist = meta.artist
      if (meta.album && !formData.value.album) formData.value.album = meta.album
      if (meta.length && formData.value.length == null) formData.value.length = meta.length
    }

    onFinish?.()
  } catch (e: any) {
    handleApiError(e, message)
    onError?.()
  } finally {
    isUploading.value = false
  }
}

async function handleSave() {
  if (isUploading.value) {
    message.warning(t('fragmentForm.wait_upload'))
    return
  }
  const valid = await validateBeforeSave()
  if (!valid) return
  try {
    loading.value = true
    const id = isEditing.value ? (route.params.fragmentId as string) : null
    const payload: any = {
      ...formData.value,
      playCode: formData.value.playCode,
      playCodeExpiresAt: formData.value.playCodeExpiresAt || null,
      customTags: customTags.value,
    }
    if (uploadedFileNames.value.length) payload.newlyUploaded = uploadedFileNames.value
    if (payload.representedInBrands) {
      payload.brands = payload.representedInBrands
      payload.boosts = assignedBoosts()
      delete payload.representedInBrands
    }
    const saved = await store.saveFragment(id, payload)
    formData.value.labels = saved.labels || []
    customTags.value = []
    message.success(t('fragmentForm.saved'))
    router.push(backRoute.value)
  } catch (error: any) {
    handleApiError(error, message)
  } finally {
    loading.value = false
  }
}

function navigateBack() {
  router.push(backRoute.value)
}

async function reloadSharedWith() {
  if (!fragmentSlug.value) return
  await loadPersonShares()
  try {
    const frag = (isSharedRoute.value || route.path.startsWith('/sound-library/archived'))
      ? await datanestApiService.getSharedFragment(fragmentSlug.value)
      : await store.fetchFragment(fragmentSlug.value)
    sharedWith.value = normalizeSharedWith(frag.sharedWith)
  } catch {
    // keep existing sharing list
  }
}

function openShareDialog() {
  if (!fragmentSlug.value) return
  showShareDialog.value = true
}

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})

onMounted(async () => {
  updateIsMobile()
  void loadPersonShares()
  window.addEventListener('resize', handleResize)
  try {
    loading.value = true

    await Promise.all([
      dictionaryStore.loadGenres(),
      loadLabelCatalog(),
    ])

    if (!isEditing.value) {
      if (!brandsStore.brands.length) await brandsStore.loadBrands()
      const all = brandOptions.value.map(o => o.value).filter(Boolean)
      formData.value.representedInBrands = Array.from(new Set([...formData.value.representedInBrands, ...all]))
      boostByBrand.value = parseBoosts(null, formData.value.representedInBrands)
    }

    if (isEditing.value) {
      const frag = (isSharedRoute.value || route.path.startsWith('/sound-library/archived'))
        ? await datanestApiService.getSharedFragment(route.params.fragmentId as string)
        : await store.fetchFragment(route.params.fragmentId as string)
      formData.value = {
        type: frag.type || 'SONG',
        title: frag.title || '',
        artist: frag.artist || '',
        album: frag.album || '',
        description: frag.description || '',
        genres: normalizeIdList(frag.genres),
        labels: frag.labels || [],
        representedInBrands: frag.representedInBrands || [],
        expiresAt: frag.expiresAt || null,
        length: typeof frag.length === 'number'
          ? frag.length
          : (typeof frag.length === 'string' ? parseInt(frag.length) || null : null),
        source: frag.source || 'USER_UPLOAD',
        streamUrl: frag.streamUrl || '',
        playCode: frag.playCode || '',
        playCodeExpiresAt: frag.playCodeExpiresAt || null,
      }
      regDate.value = frag.regDate || ''
      lastModifiedDate.value = frag.lastModifiedDate || ''
      likes.value = frag.likes ?? 0
      dislikes.value = frag.dislikes ?? 0
      sharedWith.value = normalizeSharedWith(frag.sharedWith)
      rawAddInfo.value = frag.addInfo && typeof frag.addInfo === 'object' ? frag.addInfo : null
      boostByBrand.value = parseBoosts(frag.boosts, formData.value.representedInBrands)
      const opusFile = frag.uploadedFiles?.find((f: any) => f.type === 'opus')
      isOpusPreview.value = !!opusFile
      const f0 = opusFile || frag.uploadedFiles?.[0]
      const fileUrl = f0 ? datanestApiService.soundFragmentFileUrl(fragmentSlug.value, f0.id) : (frag.url || '')
      existingUrl.value = fileUrl
      existingFileName.value = frag.uploadedFiles?.find((f: any) => f.type === 'original')?.name || f0?.name || fileUrl.split('/').pop()?.split('?')[0] || ''
    }
  } catch (error: any) {
    message.error(error?.message || t('fragmentForm.load_failed'))
    if (isEditing.value) navigateBack()
  } finally {
    loading.value = false
  }
})

watch(() => formData.value.title, (value) => {
  if (value.trim()) clearFieldError('title')
})

watch(() => formData.value.artist, (value) => {
  if (value.trim()) clearFieldError('artist')
})

watch(() => formData.value.genres, (value) => {
  if (Array.isArray(value) && value.length) clearFieldError('genres')
}, { deep: true })

watch(uploadedFileNames, (value) => {
  if (value.length || existingUrl.value) clearFieldError('audioFile')
}, { deep: true })

watch(existingUrl, (value) => {
  if (value || uploadedFileNames.value.length) clearFieldError('audioFile')
})

watch(() => formData.value.streamUrl, (value) => {
  if (value.trim()) clearFieldError('streamUrl')
})

watch(() => formData.value.source, () => {
  clearFieldError('audioFile')
  clearFieldError('streamUrl')
})

watch(activeTab, () => {
  if (isTabChangeFromValidation.value) return
  clearAllFieldErrors()
})

// The bar only exists once its tab is rendered, so measure after that switch (and after data loads).
watch([activeTab, genreRows], async () => {
  if (activeTab.value !== 'addInfo') return
  await nextTick()
  updateGenreClipping()
})
</script>

<template>
  <FormWrapper
    :title="formTitle"
    :subtitle="formSubtitle"
    :loading="loading"
  >
    <template v-if="isEditing" #title-after>
      <span class="opus-badge" :class="{ 'opus-badge--dislikes': dislikes > 0 }" style="margin-left:10px">-{{ dislikes }}</span>
      <span class="opus-badge" :class="{ 'opus-badge--likes': likes > 0 }" style="margin-left:4px">+{{ likes }}</span>
    </template>
    <template #header-actions>
      <div v-if="regDate" style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;font-size:12px;opacity:0.5;line-height:1.4;">
        <span>Created: {{ regDate }}</span>
        <span v-if="lastModifiedDate !== regDate">Modified: {{ lastModifiedDate }}</span>
      </div>
    </template>

    <template #actions>
      <div class="gsap-row">
        <GsapButton @click="navigateBack"><span>{{ t('common.close') }}</span></GsapButton>
        <GsapButton
          v-if="isEditing"
          type="success"
          :disabled="loading"
          @click="openShareDialog"
        >
          <span>{{ t('playlistView.share_dialog_submit') }}</span>
        </GsapButton>
        <GsapButton type="primary" @click="handleSave"><span>{{ t('common.save') }}</span></GsapButton>
        <GsapButton :disabled="loading" @click="copyFragmentInfo">
          <span>{{ t('fragmentForm.copy_info') }}</span>
        </GsapButton>
      </div>
    </template>

    <NTabs v-model:value="activeTab">
      <NTabPane name="properties" :tab="t('fragmentForm.tab_properties')">
        <NForm :label-placement="formLabelPlacement" label-width="120" :disabled="loading || isUploading">

          <NFormItem :label="t('fragmentForm.type')">
            <div class="field-stack">
              <div class="field-error-shell">
                <NSelect v-model:value="formData.type" :options="fragmentTypeOptions" style="width: 200px" disabled />
              </div>
              <div class="field-error-label"></div>
            </div>
          </NFormItem>


          <NFormItem :label="t('fragmentForm.title')">
            <div class="field-stack">
              <div
                ref="titleFieldRef"
                class="field-error-shell"
                :class="{ 'field-error-shell--active': !!fieldErrors.title }"
              >
                <NInput v-model:value="formData.title" style="width: 100%" />
              </div>
              <div class="field-error-label" :class="{ 'field-error-label--visible': !!fieldErrors.title }">
                {{ fieldErrors.title || '\u00A0' }}
              </div>
            </div>
          </NFormItem>

          <NFormItem :label="t('fragmentForm.artist')">
            <div class="field-stack">
              <div
                ref="artistFieldRef"
                class="field-error-shell"
                :class="{ 'field-error-shell--active': !!fieldErrors.artist }"
              >
                <NInput v-model:value="formData.artist" style="width: 100%" />
              </div>
              <div class="field-error-label" :class="{ 'field-error-label--visible': !!fieldErrors.artist }">
                {{ fieldErrors.artist || '\u00A0' }}
              </div>
            </div>
          </NFormItem>

          <NFormItem :label="t('fragmentForm.album')">
            <div class="field-stack">
              <div class="field-error-shell">
                <NInput v-model:value="formData.album" style="width: 100%" />
              </div>
              <div class="field-error-label"></div>
            </div>
          </NFormItem>

          <NFormItem :label="t('fragmentForm.genres')">
            <div class="field-stack">
              <div
                ref="genresFieldRef"
                class="field-error-shell"
                :class="{ 'field-error-shell--active': !!fieldErrors.genres }"
              >
                <NSpace size="small" align="center" style="width: 100%">
                  <NTag v-for="id in formData.genres" :key="id" closable @close="removeGenre(id)">
                    {{ genreLabelById(id) }}
                  </NTag>
                  <NPopover trigger="click" placement="bottom-start" style="padding: 8px; width: 240px"
                    :show="genrePickerShow" @update:show="onGenrePickerShow">
                    <template #trigger>
                      <NButton dashed size="small">+</NButton>
                    </template>
                    <NInput ref="genreSearchInputRef" v-model:value="genreSearchQuery" placeholder="Search genres" size="small"
                      clearable style="margin-bottom: 8px" />
                    <NScrollbar style="max-height: 240px">
                      <NTree
                        :data="genreTreeOptions"
                        checkable
                        :checked-keys="formData.genres"
                        :pattern="genreSearchQuery"
                        :show-irrelevant-nodes="false"
                        key-field="key"
                        label-field="label"
                        style="min-width: 220px"
                        @update:checked-keys="formData.genres = $event"
                      />
                    </NScrollbar>
                  </NPopover>
                </NSpace>
              </div>
              <div class="field-error-label" :class="{ 'field-error-label--visible': !!fieldErrors.genres }">
                {{ fieldErrors.genres || ' ' }}
              </div>
            </div>
          </NFormItem>

          <NFormItem :label="t('fragmentForm.labels')">
            <div class="field-stack">
              <div class="field-error-shell">
                <NSpace size="small" align="center" style="width: 100%" wrap>
                  <NTag v-for="(tag, i) in labelDisplayTags" :key="i" :closable="!tag.startsWith('🔒 ')"
                    @close="handleLabelTagsChange(labelDisplayTags.filter((_, idx) => idx !== i))">
                    {{ tag }}
                  </NTag>
                  <NPopover trigger="click" placement="bottom-start" style="padding: 8px; width: 220px"
                    :show="labelPickerShow" @update:show="onLabelPickerShow">
                    <template #trigger>
                      <NButton dashed size="small">+</NButton>
                    </template>
                    <NInput ref="labelSearchInputRef" v-model:value="labelSearchQuery" placeholder="Search labels" size="small"
                      clearable style="margin-bottom: 8px" />
                    <NScrollbar style="max-height: 240px">
                      <div v-for="option in filteredAvailableLabelOptions" :key="option.value"
                        class="label-option-item" @click="addExistingLabel(option.value)">
                        {{ option.label }}
                      </div>
                      <NEmpty v-if="!filteredAvailableLabelOptions.length" size="small" style="padding: 8px 0" />
                    </NScrollbar>
                  </NPopover>
                  <NDynamicTags :value="[]" @update:value="handleNewLabelInput">
                    <template #trigger="{ activate, disabled }">
                      <NButton dashed size="small" :disabled="disabled" @click="activate">New Label</NButton>
                    </template>
                  </NDynamicTags>
                </NSpace>
              </div>
              <div class="field-error-label"></div>
            </div>
          </NFormItem>

          <NFormItem v-if="isProPlan" :label="t('fragmentForm.assign_to')">
            <div class="field-stack">
              <div class="field-error-shell">
                <NSpace size="small" align="center" style="width: 100%">
                  <NTag
                    v-for="id in formData.representedInBrands"
                    :key="id"
                    :class="{ 'brand-tag--inaccessible': !isKnownBrand(id) }"
                    :closable="isKnownBrand(id)"
                    @close="removeBrand(id)"
                  >
                    <span class="brand-tag-inner">
                      <span>{{ brandLabelById(id) }}</span>
                      <NButton
                        text
                        size="tiny"
                        :disabled="brandBoost(id) >= 2"
                        @click="changeBrandBoost(id, 1, $event)"
                        @mousedown.stop
                      >
                        <template #icon><NIcon :component="ArrowUpOutline" :size="14" :color="boostUpColor(id)" /></template>
                      </NButton>
                      <span class="brand-boost-caption" :style="{ color: boostCaptionColor(id) }">{{ boostCaption(id) }}</span>
                      <NButton
                        text
                        size="tiny"
                        :disabled="brandBoost(id) <= -1"
                        @click="changeBrandBoost(id, -1, $event)"
                        @mousedown.stop
                      >
                        <template #icon><NIcon :component="ArrowDownOutline" :size="14" :color="boostDownColor(id)" /></template>
                      </NButton>
                    </span>
                  </NTag>
                  <NPopselect :options="availableBrandOptions" trigger="click" filterable
                    @update:value="addBrand">
                    <NButton dashed size="small">+</NButton>
                  </NPopselect>
                </NSpace>
              </div>
              <div class="field-error-label"></div>
            </div>
          </NFormItem>

          <NFormItem v-if="formData.source === 'STREAM'" :label="t('fragmentForm.stream_url')">
            <div class="field-stack">
              <div
                ref="streamUrlFieldRef"
                class="field-error-shell"
                :class="{ 'field-error-shell--active': !!fieldErrors.streamUrl }"
              >
                <NInput v-model:value="formData.streamUrl" placeholder="https://..." style="width: 100%" />
              </div>
              <div class="field-error-label" :class="{ 'field-error-label--visible': !!fieldErrors.streamUrl }">
                {{ fieldErrors.streamUrl || '\u00A0' }}
              </div>
            </div>
          </NFormItem>

          <NFormItem v-else>
            <template #label>
              <span class="form-label-with-badge">
                {{ t('fragmentForm.audio_file') }}
                <span v-if="isOpusPreview" class="opus-badge" :class="{ 'opus-badge--playing': isPlayerPlaying }">opus</span>
              </span>
            </template>
            <div class="field-stack">
              <div
                ref="audioFileFieldRef"
                class="field-error-shell"
                :class="{ 'field-error-shell--active': !!fieldErrors.audioFile }"
              >
                <NSpace vertical style="width: 100%">
                  <AudioMiniPlayer
                    v-if="existingUrl"
                    :url="existingUrl"
                    :filename="existingFileName"
                    :title="formData.title"
                    :artist="formData.artist"
                    :track-id="fragmentSlug || existingUrl"
                    :tempo="tempoInfo"
                    :musical-key="keyInfo"
                    :ai-suspected="hasAiCheckData ? isAiGenerated : null"
                  />
                  <NUpload
                    :max="1"
                    :custom-request="handleFileCapture"
                    accept=".mp3,.wav,.flac,.ogg,.m4a,.aac"
                    :disabled="isUploading"
                  >
                    <GsapButton :disabled="isUploading">
                      <span>{{ existingUrl ? t('fragmentForm.replace_file') : t('fragmentForm.choose_file') }}</span>
                    </GsapButton>
                  </NUpload>
                  <NProgress
                    v-if="isUploading"
                    type="line"
                    :percentage="uploadProgress"
                    :show-indicator="false"
                    :height="2"
                    :border-radius="1"
                    :fill-border-radius="1"
                    color="#eff605"
                    rail-color="rgba(255,255,255,0.12)"
                  />
                </NSpace>
              </div>
              <div class="field-error-label" :class="{ 'field-error-label--visible': !!fieldErrors.audioFile }">
                {{ fieldErrors.audioFile || '\u00A0' }}
              </div>
            </div>
          </NFormItem>

          <NFormItem v-if="formData.expiresAt" :label="t('fragmentForm.expires_at')">
            <div class="field-stack">
              <div class="field-error-shell">
                <NInput :value="formData.expiresAt" readonly style="width: 200px" />
              </div>
              <div class="field-error-label"></div>
            </div>
          </NFormItem>

        </NForm>
      </NTabPane>

      <NTabPane name="description" :tab="t('fragmentForm.tab_description')">
        <NForm :label-placement="formLabelPlacement" label-width="120" :disabled="loading || isUploading">
          <NFormItem :label="t('fragmentForm.description')">
            <div class="field-stack">
              <div class="field-error-shell">
                <NInput v-model:value="formData.description" type="textarea"
                  :autosize="{ minRows: 8, maxRows: 20 }" style="width: 100%" />
              </div>
            </div>
          </NFormItem>
        </NForm>
      </NTabPane>

      <NTabPane v-if="isEditing" name="addInfo" :tab="t('fragmentForm.tab_add_info')">
        <NEmpty v-if="!hasVibeInfo" :description="t('fragmentForm.add_info_empty')" />
        <template v-else>
          <table class="add-info-table">
            <tbody>
              <tr v-if="tempoInfo">
                <td class="add-info-table__label">Tempo</td>
                <td class="add-info-table__tempo">
                  <LedIndicator active pulse :bpm="tempoBpm ?? undefined" :size="18" color="#22c55e" />
                  {{ tempoInfo }}
                </td>
              </tr>
              <tr v-if="keyInfo">
                <td class="add-info-table__label">Key</td>
                <td>{{ keyInfo }}</td>
              </tr>
              <tr v-if="moodInfo">
                <td class="add-info-table__label">Mood</td>
                <td>{{ moodInfo }}</td>
              </tr>
              <tr v-if="hasDanceabilityData">
                <td class="add-info-table__label">Danceability</td>
                <td>
                  <NIcon v-if="isDanceable" :component="CheckmarkCircle" color="#16a34a" size="18" />
                  <span v-else class="add-info-negative">{{ t('fragmentForm.add_info_not_danceable') }}</span>
                </td>
              </tr>
              <tr v-if="genreRows.length">
                <td class="add-info-table__label">Genre</td>
                <td>
                  <div ref="genreBarRef" class="add-info-genre-bar">
                    <div
                      v-for="(g, gi) in genreRows"
                      :key="`${g.category}-${g.name}-${gi}`"
                      class="add-info-genre-bar__segment"
                      :style="{ width: `${g.width}%` }"
                    >
                      <span
                        v-if="g.category"
                        class="add-info-genre-bar__category"
                        :data-genre="g.name"
                        :title="clippedGenres.has(g.name) ? `${g.category} · ${g.name} ${g.percent}` : undefined"
                      >{{ g.category }}</span>
                      <span
                        class="add-info-genre-bar__label"
                        :data-genre="g.name"
                        :title="clippedGenres.has(g.name) ? `${g.name} ${g.percent}` : undefined"
                      >{{ g.name }}</span>
                      <div class="add-info-genre-bar__bar" :style="{ backgroundColor: g.color }" />
                      <span class="add-info-genre-bar__percent">{{ g.percent }}</span>
                    </div>
                  </div>
                </td>
              </tr>
              <tr v-if="hasAiCheckData">
                <td class="add-info-table__label">AI check</td>
                <td>
                  <NIcon v-if="isAiGenerated" :component="CheckmarkCircle" color="#16a34a" size="18" />
                  <span v-else class="add-info-negative">{{ t('fragmentForm.add_info_ai_not_detected') }}</span>
                  <div class="add-info-ai-hint">{{ t('fragmentForm.add_info_ai_guess') }}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </template>
      </NTabPane>

      <NTabPane name="sharing" :tab="t('fragmentForm.tab_sharing')">
        <div v-if="activeSharedWith.length" class="sharing-list">
          <div v-for="(entry, idx) in activeSharedWith" :key="`${entry.targetBrand}-${idx}`" class="sharing-row">
            <span class="sharing-row__label">{{ t('fragmentForm.sharing_shared_with') }}</span>
            <span class="sharing-row__value">{{ entry.targetBrand }}</span>
            <NTag v-if="entry.stationPlay" size="small" type="info">{{ t('fragmentForm.sharing_station_play') }}</NTag>
            <NTag size="small" :type="sharedWithStatusInfo(entry).type">{{ sharedWithStatusInfo(entry).text }}</NTag>
          </div>
        </div>
        <div v-else class="sharing-empty">
          {{ t('fragmentForm.sharing_empty') }}
        </div>
      </NTabPane>

      <NTabPane name="playCode" :tab="t('fragmentForm.tab_play_code')">
        <NForm :label-placement="formLabelPlacement" label-width="120" :disabled="loading || isUploading">
          <NFormItem :label="t('fragmentForm.play_code')">
            <div class="field-stack">
              <div class="field-error-shell">
                <div class="play-code-row">
                  <NInput
                    v-model:value="formData.playCode"
                    :maxlength="64"
                  />
                  <NButton
                    dashed
                    size="small"
                    :disabled="!fragmentSlug"
                    :title="t('fragmentForm.play_code_generate')"
                    @click="generatePlayCode"
                  >
                    <template #icon>
                      <NIcon :component="RefreshOutline" :size="14" />
                    </template>
                  </NButton>
                  <NButton
                    dashed
                    size="small"
                    :disabled="!formData.playCode"
                    :title="t('fragmentForm.play_code_copy')"
                    @click="copyPlayCode"
                  >
                    <template #icon>
                      <NIcon :component="CopyOutline" :size="14" />
                    </template>
                  </NButton>
                </div>
              </div>
            </div>
          </NFormItem>

          <NFormItem :label="t('fragmentForm.play_code_expires')">
            <div class="field-stack">
              <div class="field-error-shell">
                <div class="play-code-row">
                  <NDatePicker
                    :value="playCodeExpiresAtValue"
                    type="datetime"
                    clearable
                    style="width: 240px; flex: none"
                    @update:value="onPlayCodeExpiresAtChange"
                  />
                  <NButton dashed size="small" @click="setPlayCodeExpiresIn('week')">
                    {{ t('fragmentForm.play_code_expires_week') }}
                  </NButton>
                  <NButton dashed size="small" @click="setPlayCodeExpiresIn('month')">
                    {{ t('fragmentForm.play_code_expires_month') }}
                  </NButton>
                </div>
              </div>
              <div class="field-error-label"></div>
            </div>
          </NFormItem>
        </NForm>
      </NTabPane>
    </NTabs>
  </FormWrapper>

  <ShareDialog
    v-if="isEditing"
    v-model:show="showShareDialog"
    :fragment-ids="[fragmentSlug]"
    @shared="reloadSharedWith"
  />
</template>

<style scoped>
/* Same solid success look as Approve on ReceivedForm — default GsapButton success is near-black. */
:deep(.gsap-btn--success) {
  background: #18A058;
  color: #fff;
}

.field-stack {
  width: 100%;
  display: block;
}

.form-label-with-badge {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.opus-badge {
  display: inline-block;
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: currentColor;
  border: 1px solid currentColor;
  border-radius: 3px;
  padding: 0px 4px;
  opacity: 0.35;
  transition: color 0.3s, border-color 0.3s, box-shadow 0.3s, opacity 0.3s;
}

.opus-badge--playing {
  opacity: 1;
  color: #eff605;
  border-color: rgba(239, 246, 5, 0.5);
  box-shadow: 0 0 7px 2px rgba(239, 246, 5, 0.4);
}

.opus-badge--likes {
  opacity: 1;
  color: #ca8a04;
  border-color: rgba(202, 138, 4, 0.5);
  box-shadow: 0 0 7px 2px rgba(202, 138, 4, 0.25);
}

.opus-badge--dislikes {
  opacity: 1;
  color: #dc2626;
  border-color: rgba(220, 38, 38, 0.5);
  box-shadow: 0 0 7px 2px rgba(220, 38, 38, 0.25);
}

.field-error-shell {
  width: 100%;
  border-left: 2px solid transparent;
  padding-left: 8px;
  transition: border-left-color 0.2s ease;
}

.label-option-item {
  padding: 4px 8px;
  border-radius: 4px;
  cursor: pointer;
}

.label-option-item:hover {
  background: rgba(128, 128, 128, 0.15);
}

.field-error-shell--active {
  border-left-color: rgba(255, 77, 79, 0.95);
}

.play-code-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
}

.play-code-row :deep(.n-input) {
  flex: 1;
  min-width: 0;
}

.field-error-label {
  margin-top: 3px;
  min-height: 12px;
  padding-left: 10px;
  color: #ff4d4f;
  font-size: 11px;
  line-height: 1.3;
  visibility: hidden;
}

.field-error-label--visible {
  visibility: visible;
}

:deep(.n-form-item .n-form-item-feedback-wrapper) {
  min-height: 12px;
  line-height: 1.1;
}

:deep(.n-form-item) {
  margin-bottom: 8px;
}

:deep(.n-form-item:last-child) {
  margin-bottom: 0;
}

@media (max-width: 768px) {
  :deep(.n-form-item-label) {
    padding-left: 10px !important;
  }

  .field-stack {
    padding-right: 10px;
  }
}

.sharing-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0;
}

.sharing-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.03);
}

.sharing-row__label {
  font-size: 13px;
  opacity: 0.55;
}

.sharing-row__value {
  font-size: 14px;
  font-weight: 600;
}

.sharing-empty {
  padding: 24px 0;
  text-align: center;
  opacity: 0.45;
  font-size: 14px;
}

.add-info-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.add-info-table td {
  padding: 6px 12px 6px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  word-break: break-word;
}

.add-info-table__label {
  opacity: 0.55;
  white-space: nowrap;
  width: 1%;
}

.add-info-table__tempo {
  display: flex;
  align-items: center;
  gap: 8px;
}

.add-info-genre-bar {
  display: flex;
  width: 100%;
}

.add-info-genre-bar__segment {
  display: flex;
  flex-direction: column;
  padding-right: 6px;
  min-width: 0;
  overflow: hidden;
}

.add-info-genre-bar__bar {
  height: 3px;
  margin: 4px 0;
}

.add-info-genre-bar__category {
  font-size: 10px;
  opacity: 0.6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.add-info-genre-bar__label {
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.add-info-genre-bar__percent {
  font-size: 11px;
  opacity: 0.7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.add-info-ai-hint {
  font-size: 11px;
  opacity: 0.5;
  margin-top: 2px;
}

.add-info-negative {
  opacity: 0.55;
}

.brand-tag-inner {
  display: inline-flex;
  align-items: center;
  gap: 1px;
}
.brand-boost-caption {
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
  padding: 0 2px;
}

.brand-tag--inaccessible {
  opacity: 0.45;
  pointer-events: none;
}
</style>
