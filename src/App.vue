<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import Profile from './components/Profile.vue'
import Menu from './components/Menu.vue'
import SkyCanvas from './components/SkyCanvas.vue'
import TimeRuler from './components/TimeRuler.vue'
import { LOCATION, skyAt, fmtTime, rgb } from './sky.js'
import { deviceLocation, inferLocation } from './location.js'
import { timeOnDate } from './clock.js'

const activeLocation = ref({ ...LOCATION })
const locationOpen = ref(false)
const mobile = ref(false)
let mobileQuery
const updateMobile = () => { mobile.value = mobileQuery.matches }
const locating = ref(false)
const locationMessage = ref('默认北京，仅本次访问生效。')
let locationRequest = 0
let locationController

async function locate(source) {
  if (locating.value) return
  const request = ++locationRequest
  locating.value = true
  locationMessage.value = '正在获取位置…'
  const controller = new AbortController()
  locationController = controller
  const timeout = setTimeout(() => controller.abort(), 10_000)
  try {
    const result = source === 'ip'
      ? await inferLocation(controller.signal)
      : await deviceLocation()
    if (request !== locationRequest) return
    activeLocation.value = result
    locationMessage.value = source === 'ip' ? '已按网络出口城市推断，可能受 VPN 影响。' : '已使用粗化位置，坐标仅在本地计算。'
  } catch (error) {
    if (request !== locationRequest) return
    locationMessage.value = error.code === 1 ? '定位权限未获允许，继续使用当前位置设置。' : '未能获取位置，继续使用当前位置设置。'
  } finally {
    clearTimeout(timeout)
    if (request === locationRequest) locating.value = false
  }
}

function resetLocation() {
  locationRequest++
  locationController?.abort()
  locating.value = false
  activeLocation.value = { ...LOCATION }
  locationMessage.value = '已恢复北京，仅本次访问生效。'
}

// 支持 ?t=18:40 预览指定时刻（北京时间）
function initialOffset() {
  const m = new URLSearchParams(location.search).get('t')?.match(/^(\d{1,2}):(\d{2})$/)
  if (!m || +m[1] > 23 || +m[2] > 59) return null
  const now = new Date()
  const target = new Date(now)
  const localH = +m[1] - (8 + now.getTimezoneOffset() / 60)
  target.setHours(localH, +m[2], 0, 0)
  return target - now
}

const initialTimeOffset = initialOffset()
const manualTime = ref(initialTimeOffset === null ? null : new Date(Date.now() + initialTimeOffset))
const offset = ref(0)
const now = ref(new Date())
const lapse = ref(false)
const simTime = computed(() => new Date(+(manualTime.value ?? now.value) + offset.value))
const sky = computed(() => skyAt(simTime.value, activeLocation.value))
let lapseFrame = 0

function stopLapse() {
  cancelAnimationFrame(lapseFrame)
  lapse.value = false
  offset.value = 0
}

function setClock(value) {
  const date = timeOnDate(manualTime.value ?? new Date(), value, activeLocation.value.timezone)
  if (!date) return
  stopLapse()
  manualTime.value = date
}

function liveClock() {
  stopLapse()
  now.value = new Date()
  manualTime.value = null
}

let timer = 0
onMounted(() => {
  mobileQuery = matchMedia('(max-width: 768px)')
  updateMobile()
  mobileQuery.addEventListener('change', updateMobile)
  timer = setInterval(() => { if (!lapse.value) now.value = new Date() }, 30_000)
})
onBeforeUnmount(() => { mobileQuery?.removeEventListener('change', updateMobile); clearInterval(timer); stopLapse(); locationRequest++; locationController?.abort() })

watchEffect(() => {
  document.documentElement.dataset.theme = sky.value.dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', rgb(sky.value.top))
})

// 点名字：24 小时的天色在 12 秒里过一遍
function timelapse() {
  if (lapse.value || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  lapse.value = true
  const start = performance.now()
  const base = offset.value
  const DUR = 12000
  const step = (t) => {
    const k = Math.min(1, (t - start) / DUR)
    const eased = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
    now.value = new Date()
    offset.value = base + eased * 86_400_000
    if (k < 1) lapseFrame = requestAnimationFrame(step)
    else { offset.value = base; lapse.value = false }
  }
  lapseFrame = requestAnimationFrame(step)
}

const clockTime = computed(() => fmtTime(simTime.value, activeLocation.value.timezone))
const sunAltitude = computed(() => `${sky.value.alt >= 0 ? '+' : ''}${sky.value.alt.toFixed(1)}°`)
</script>

<template>
  <SkyCanvas :sky="sky" />
  <TimeRuler :time="clockTime" :simulated="!!manualTime" :playing="lapse" @change="setClock" @live="liveClock" />
  <main class="container">
    <Profile class="enter" style="--d: 0" @name-click="timelapse" />
    <Menu class="enter" style="--d: 1" />
  </main>
  <Teleport to="#profile-tools" :disabled="!mobile" defer>
  <footer class="caption enter" :class="{ lapse }" style="--d: 2">
    <div class="location-control" @keydown.esc="locationOpen = false">
      <button class="location-toggle" :aria-expanded="locationOpen" aria-controls="location-options" title="切换天色位置" @click="locationOpen = !locationOpen">
        {{ activeLocation.name }} <span aria-hidden="true">⌄</span>
      </button>
      <section v-if="locationOpen" id="location-options" class="location-options" aria-label="天色位置">
        <p>选择哪里的天色</p>
        <button :disabled="locating" @click="locate('ip')">按 IP 推断城市</button>
        <small>查询 ipwho.is，会向该服务发送公网 IP；VPN 可能影响结果。</small>
        <button :disabled="locating" @click="locate('device')">使用设备位置</button>
        <small>需浏览器授权，坐标粗化后仅在本地计算，不上传或保存。</small>
        <button @click="resetLocation">恢复北京</button>
        <small role="status" aria-live="polite">{{ locationMessage }}</small>
      </section>
    </div>
    <span class="caption-sun">sun <span class="sun-altitude">{{ sunAltitude }}</span></span>
  </footer>
  </Teleport>
</template>

<style>
#app {
  position: relative;
  min-height: 100vh;
  min-height: 100svh;
  display: flex;
  flex-direction: column;
}

.container {
  position: relative;
  z-index: 1;
  flex: 1;
  padding: clamp(48px, 8vh, 96px) max(8vw, 104px);
  display: grid;
  grid-template-columns: minmax(0, 34rem) max-content;
  align-items: center;
  align-content: center;
  justify-content: center;
  gap: clamp(48px, 8vw, 112px);
}
.column { min-width: 0; }
.menu { align-items: flex-start; }

.caption {
  position: relative;
  z-index: 1;
  margin: 0 auto;
  padding: 0 24px 24px;
  display: flex;
  gap: 10px;
  font-family: var(--font-sm);
  font-size: 14px;
  line-height: 24px;
  color: var(--ink-soft);
  white-space: nowrap;
}
.caption.lapse { color: var(--accent); }
.caption-sun { display: inline-flex; gap: 8px; }
.sun-altitude { display: inline-block; width: 7ch; text-align: right; font-variant-numeric: tabular-nums; }

.location-control { position: relative; }
.caption button { font: inherit; color: inherit; border: 0; background: none; cursor: pointer; }
.location-toggle { text-decoration: underline; text-underline-offset: 4px; }
.caption button:hover { color: var(--accent); }
.caption button:focus-visible { outline: 2px solid var(--accent); outline-offset: 4px; }
.caption button:disabled { opacity: 0.5; cursor: wait; }
.location-options {
  position: absolute;
  bottom: calc(100% + 16px);
  left: 50%;
  transform: translateX(-50%);
  width: min(320px, calc(100vw - 48px));
  padding: 20px;
  border: 1px solid var(--ink-soft);
  background: #f4efe6;
  color: var(--ink);
  white-space: normal;
  display: grid;
  gap: 8px;
}
:root[data-theme='dark'] .location-options { background: #141b33; }
.location-options button { min-height: 44px; text-align: left; color: var(--accent); }
.location-options small { font: inherit; line-height: 24px; color: var(--ink-soft); }

.enter {
  animation: rise 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) both;
  animation-delay: calc(var(--d) * 120ms + 80ms);
}
@keyframes rise { from { opacity: 0; transform: translateY(12px); } }

@media (max-width: 768px) {
  .container {
    grid-template-columns: minmax(0, 34rem);
    align-content: start;
    gap: 20px;
    padding: 24px 24px calc(128px + env(safe-area-inset-bottom));
  }
  .column { width: 100%; }
  .hide-sm { display: none; }
  .caption {
    position: relative;
    z-index: 3;
    right: auto;
    top: auto;
    bottom: auto;
    transform: none;
    width: 80px;
    margin: 0;
    padding: 0;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    font-size: 12px;
    animation: none;
  }
}
@media (max-width: 768px) {
  .location-toggle { min-height: 44px; max-width: 80px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .location-control { position: static; }
  .location-options { left: auto; right: 0; transform: none; bottom: auto; top: calc(100% + 12px); }
}
@media (max-width: 768px) and (max-height: 860px) {
  .container { gap: 16px; padding-top: 16px; padding-bottom: calc(112px + env(safe-area-inset-bottom)); }
}
@media (max-width: 360px) {
  .container { padding-bottom: calc(132px + env(safe-area-inset-bottom)); }
}
</style>
