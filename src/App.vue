<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import Profile from './components/Profile.vue'
import Menu from './components/Menu.vue'
import SkyCanvas from './components/SkyCanvas.vue'
import TimeRuler from './components/TimeRuler.vue'
import { SEASONS, initialSeason, seasonAt } from './seasons.js'
import { LOCATION, skyAt, fmtTime, rgb } from './sky.js'
import { deviceLocation, inferLocation } from './location.js'
import { timeOnDate } from './clock.js'
import { createFaviconUpdater } from './favicon.js'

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
const now = ref(new Date())
const simTime = computed(() => manualTime.value ?? now.value)
const manualSeason = ref(initialSeason(location.search))
const season = computed(() => manualSeason.value ?? seasonAt(simTime.value, activeLocation.value))
const sky = computed(() => skyAt(simTime.value, activeLocation.value, season.value))
let nameClicks = 0
let lastNameClick = 0
function nameClick() {
  const time = performance.now()
  if (time - lastNameClick > 1000) nameClicks = 0
  lastNameClick = time
  if (++nameClicks < 3) return
  nameClicks = 0
  const index = SEASONS.findIndex((item) => item.id === season.value)
  manualSeason.value = SEASONS[(index + 1) % SEASONS.length].id
}

// 延时摄影：24 小时在 20 秒内播完。播完回到开始前的状态；中途点按、拖动或按 Esc 停在当前时刻。
const TIMELAPSE_MS = 20_000
const playing = ref(false)
let playRaf = 0, playStart = 0, playFrom = 0, playWasLive = false
function playFrame(now) {
  if (!playStart) playStart = now
  const progress = (now - playStart) / TIMELAPSE_MS
  if (progress >= 1) {
    stopTimelapse()
    if (playWasLive) liveClock()
    else manualTime.value = new Date(playFrom)
    return
  }
  manualTime.value = new Date(playFrom + progress * 86_400_000)
  playRaf = requestAnimationFrame(playFrame)
}
function startTimelapse() {
  if (playing.value) return
  playWasLive = !manualTime.value
  playFrom = +(manualTime.value ?? new Date())
  playStart = 0
  playing.value = true
  playRaf = requestAnimationFrame(playFrame)
}
function stopTimelapse() {
  cancelAnimationFrame(playRaf)
  playing.value = false
}
function onKey(event) {
  if (event.key === 'Escape' && playing.value) stopTimelapse()
}

function setClock(value) {
  stopTimelapse()
  const date = timeOnDate(manualTime.value ?? new Date(), value, activeLocation.value.timezone)
  if (!date) return
  manualTime.value = date
}

function liveClock() {
  if (playing.value) { stopTimelapse(); return }
  now.value = new Date()
  manualTime.value = null
}

let timer = 0
onMounted(() => {
  mobileQuery = matchMedia('(max-width: 768px)')
  updateMobile()
  mobileQuery.addEventListener('change', updateMobile)
  timer = setInterval(() => { now.value = new Date() }, 30_000)
  addEventListener('keydown', onKey)
})
const favicon = createFaviconUpdater()
onBeforeUnmount(() => { mobileQuery?.removeEventListener('change', updateMobile); clearInterval(timer); stopTimelapse(); removeEventListener('keydown', onKey); locationRequest++; locationController?.abort(); favicon.dispose() })

watchEffect(() => {
  document.documentElement.dataset.theme = sky.value.dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', rgb(sky.value.top))
  favicon.update(sky.value)
})

const clockTime = computed(() => fmtTime(simTime.value, activeLocation.value.timezone))
const sunAltitude = computed(() => `${sky.value.alt >= 0 ? '+' : ''}${sky.value.alt.toFixed(1)}°`)
</script>

<template>
  <SkyCanvas :sky="sky" :season="season" />
  <TimeRuler :time="clockTime" :simulated="!!manualTime" :playing="playing" @change="setClock" @live="liveClock" @timelapse="startTimelapse" />
  <main class="container">
    <Profile class="enter" style="--d: 0" @name-click="nameClick" />
    <Menu class="enter" style="--d: 1" />
  </main>
  <Teleport to="#profile-tools" :disabled="!mobile" defer>
  <footer class="caption enter" style="--d: 2">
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
    padding: calc(24px + env(safe-area-inset-top)) 24px calc(128px + env(safe-area-inset-bottom));
  }
  .column { width: 100%; }
  #profile-tools { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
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
  .container { gap: 16px; padding-top: calc(16px + env(safe-area-inset-top)); padding-bottom: calc(112px + env(safe-area-inset-bottom)); }
}
@media (max-width: 360px) {
  #profile-tools { gap: 4px; }
  .container { padding-bottom: calc(132px + env(safe-area-inset-bottom)); }
}
</style>
