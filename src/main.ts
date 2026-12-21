import './assets/main.css'

import { createApp } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'

import Biset from './views/Biset.vue'

const routes = [
  { path: '/', component: Biset },
  { path: '/scan', component: () => import('./views/Scan.vue') }
]

const router = createRouter({
  // 4. Provide the history implementation to use. We are using the hash history for simplicity here.
  history: createWebHistory(),
  routes // short for `routes: routes`
})

const app = createApp(App)

app.use(router)

app.mount('#app')
