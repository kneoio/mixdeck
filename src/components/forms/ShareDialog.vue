<template>
  <n-modal
    v-model:show="showDialog"
    preset="dialog"
    :title="modalTitle"
    :style="{ width: isMobile ? '95vw' : '480px' }"
  >
    <n-space vertical :size="16">
      <p class="share-hint">{{ t('playlistView.share_dialog_hint') }}</p>

      <n-input
        v-model:value="email"
        :placeholder="t('playlistView.share_email')"
        :input-props="{ type: 'email', autocomplete: 'email' }"
        clearable
      />

      <n-checkbox v-model:checked="allowListen">
        {{ t('playlistView.share_allow_listen') }}
      </n-checkbox>
      <n-checkbox v-model:checked="allowStationPlay">
        {{ t('playlistView.share_allow_station') }}
      </n-checkbox>

      <div v-if="sent.length">
        <div v-for="share in sent" :key="share.id" class="sent-row">
          <span class="sent-email">{{ share.name || share.email }}</span>
          <n-tag size="small" :type="statusInfo(share.status).type">{{ statusInfo(share.status).text }}</n-tag>
          <n-button text size="small" @click="takeBack(share.id)">{{ t('playlistView.share_take_back') }}</n-button>
        </div>
      </div>
    </n-space>

    <template #action>
      <div class="gsap-row">
        <GsapButton @click="handleCancel"><span>{{ t('common.close') }}</span></GsapButton>
        <GsapButton type="primary" :disabled="!canSubmit" @click="handleSubmit">
          <span>{{ t('playlistView.share_dialog_submit') }}</span>
        </GsapButton>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { NModal, NSpace, NCheckbox, NInput, NTag, NButton, useMessage } from 'naive-ui'
import GsapButton from '@/components/GsapButton.vue'
import datanestApiService, { type UserShare } from '@/services/datanestApi'
import { handleApiError } from '@/utils/notificationService'

const props = defineProps<{
  show: boolean
  fragmentIds: string[]
}>()

const emit = defineEmits<{
  'update:show': [show: boolean]
  shared: []
}>()

const { t } = useI18n()
const message = useMessage()

const isMobile = ref(false)
function updateIsMobile() {
  isMobile.value = window.innerWidth <= 768
}
onMounted(() => {
  updateIsMobile()
  window.addEventListener('resize', updateIsMobile)
})
onBeforeUnmount(() => window.removeEventListener('resize', updateIsMobile))

const email = ref('')
const allowListen = ref(false)
const allowStationPlay = ref(false)
const submitting = ref(false)
const sent = ref<UserShare[]>([])

const showDialog = ref(props.show)
watch(
  () => props.show,
  (v) => {
    showDialog.value = v
    if (v && props.fragmentIds.length > 0) {
      email.value = ''
      allowListen.value = false
      allowStationPlay.value = false
      void loadSent()
    }
  }
)
watch(showDialog, (v) => emit('update:show', v))

const canSubmit = computed(() =>
  !submitting.value
  && props.fragmentIds.length > 0
  && allowListen.value
  && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())
)

const modalTitle = computed(() =>
  props.fragmentIds.length > 1
    ? t('playlistView.share_dialog_title_bulk', { count: props.fragmentIds.length })
    : t('playlistView.share_dialog_title')
)

// 506=PENDING, 500=ACCEPTED, 501=REJECTED
function statusInfo(status: number) {
  if (status === 506) return { text: t('playlistView.status_pending'), type: 'warning' as const }
  if (status === 501) return { text: t('fragmentForm.sharing_status_not_accepted'), type: 'default' as const }
  return { text: t('playlistView.status_accepted'), type: 'success' as const }
}

/** Who this song was already sent to; shown for a single song only. */
async function loadSent() {
  sent.value = []
  const [only, ...rest] = props.fragmentIds
  if (!only || rest.length) return
  try {
    sent.value = await datanestApiService.getSentShares(only)
  } catch (e: unknown) {
    handleApiError(e, message)
  }
}

async function takeBack(shareId: string) {
  try {
    await datanestApiService.takeBackShare(shareId)
    await loadSent()
    emit('shared')
  } catch (e: unknown) {
    handleApiError(e, message)
  }
}

async function handleSubmit() {
  if (!canSubmit.value) return
  submitting.value = true
  try {
    await Promise.all(
      props.fragmentIds.map((fragmentSlug) =>
        datanestApiService.shareWithPerson({
          fragmentSlug,
          email: email.value.trim(),
          rightsConfirmed: allowListen.value,
          allowStationPlay: allowStationPlay.value,
        })
      )
    )
    message.success(t('playlistView.share_done'))
    showDialog.value = false
    emit('shared')
  } catch (e: unknown) {
    handleApiError(e, message)
  } finally {
    submitting.value = false
  }
}

function handleCancel() {
  showDialog.value = false
}
</script>

<style scoped>
.share-hint {
  margin: 0;
  font-size: 13px;
  opacity: 0.7;
  line-height: 1.45;
}

.sent-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.1);
}

.sent-row:last-child {
  border-bottom: none;
}

.sent-email {
  flex: 1;
  font-size: 14px;
  overflow-wrap: anywhere;
}
</style>
