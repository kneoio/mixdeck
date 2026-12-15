import './assets/main.css'
import './assets/data-table-stacked.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import naive from 'naive-ui'

import App from './App.vue'
import router from './router'
import i18n from './i18n'
import { reloadForStaleChunk } from './utils/staleChunk'

// A preload of a chunk removed by a newer deploy: reload to get the new build.
// The import itself then rejects too and router.onError handles the case where reload is blocked.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForStaleChunk()) event.preventDefault()
})

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(naive)
app.use(i18n)

app.mount('#app')
