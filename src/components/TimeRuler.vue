<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { minuteLabel } from '../clock.js'

const props = defineProps({ time: String, simulated: Boolean, playing: Boolean })
const emit = defineEmits(['change', 'live', 'timelapse'])
const dragging = ref(false)
const horizontal = ref(false)
let mobileQuery
const updateOrientation = () => { horizontal.value = mobileQuery.matches }
onMounted(() => {
  mobileQuery = matchMedia('(max-width: 768px)')
  updateOrientation()
  mobileQuery.addEventListener('change', updateOrientation)
})
onBeforeUnmount(() => mobileQuery?.removeEventListener('change', updateOrientation))
const minutes = computed(() => {
  const [hour, minute] = props.time.split(':').map(Number)
  return hour * 60 + minute
})
// 重复三天的刻度，让午夜两侧也有完整的刻度，视觉上连续循环。
const pixelsPerMinute = 2 / 3
const ticks = Array.from({ length: 289 }, (_, i) => (i - 96) * 15)
const stripStyle = computed(() => ({ '--ruler-offset': `${-minutes.value * pixelsPerMinute}px` }))
let dragStartPosition = 0
let dragHorizontal = false
let dragStartMinutes = 0
let activePointer = null

function changeMinutes(value) {
  emit('change', minuteLabel(((Math.round(value) % 1440) + 1440) % 1440))
}
function startDrag(event) {
  if (!event.isPrimary || event.button !== 0) return
  // 延时播放中按下刻度尺：先停在当前时刻，再照常拖动。
  if (props.playing) emit('live')
  event.currentTarget.focus({ preventScroll: true })
  event.currentTarget.setPointerCapture(event.pointerId)
  activePointer = event.pointerId
  dragHorizontal = horizontal.value
  dragStartPosition = dragHorizontal ? event.clientX : event.clientY
  dragStartMinutes = minutes.value
  dragging.value = true
}
function moveDrag(event) {
  if (event.pointerId !== activePointer) return
  const position = dragHorizontal ? event.clientX : event.clientY
  changeMinutes(dragStartMinutes - (position - dragStartPosition) / pixelsPerMinute)
}
function endDrag(event) {
  if (event.pointerId !== activePointer) return
  activePointer = null
  dragging.value = false
}
function keyChange(event) {
  const delta = { ArrowUp: 1, ArrowDown: -1, ArrowRight: 1, ArrowLeft: -1, PageUp: 60, PageDown: -60 }[event.key]
  if (delta !== undefined || event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    changeMinutes(event.key === 'Home' ? 0 : event.key === 'End' ? 1439 : minutes.value + delta)
  }
}
function wheelChange(event) {
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1)
  if (delta) changeMinutes(minutes.value + Math.max(-120, Math.min(120, delta)) / pixelsPerMinute)
}
// 长按 NOW 半秒开始延时摄影；长按触发后吞掉随之而来的 click，避免立刻又被停止。
// 键盘的 Enter/空格由这里完全接管：浏览器按住 Enter 会随自动重复不断触发 click，
// 各浏览器空格触发 click 的时机也不同。按下开始计时，松开时不到半秒算短按，按住超过半秒开始播放。
let holdTimer = 0, held = false, keyDown = null
const activationKey = (event) => event.key === 'Enter' || event.key === ' '
function arm() {
  clearTimeout(holdTimer)
  held = false
  if (!props.playing) holdTimer = setTimeout(() => { held = true; emit('timelapse') }, 500)
}
function pointerHold(event) {
  if (event.isPrimary && event.button === 0) arm()
}
function holdEnd() { clearTimeout(holdTimer) }
function keyHold(event) {
  if (!activationKey(event)) return
  event.preventDefault()
  if (event.repeat || keyDown) return
  keyDown = event.key
  arm()
}
function keyRelease(event) {
  if (event.key !== keyDown) return
  event.preventDefault()
  keyDown = null
  clearTimeout(holdTimer)
  if (held) held = false
  else emit('live')
}
// 屏幕阅读器等直接触发的 click（detail 为 0）照常回到现在；键盘按住期间产生的 click 已由上面处理。
function liveClick() {
  if (keyDown) return
  if (held) { held = false; return }
  emit('live')
}
onBeforeUnmount(() => clearTimeout(holdTimer))
function tickLabel(value) {
  return `${String(((value / 60) % 24 + 24) % 24).padStart(2, '0')}:00`
}

</script>

<template>
  <aside class="time-ruler" aria-label="模拟时钟">
    <div class="ruler-track" :class="{ dragging }" role="slider" tabindex="0" aria-label="模拟当地时间" :aria-orientation="horizontal ? 'horizontal' : 'vertical'"
      :aria-valuenow="minutes" :aria-valuetext="time" aria-valuemin="0" aria-valuemax="1439"
      @pointerdown="startDrag" @pointermove="moveDrag" @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag"
      @keydown="keyChange" @wheel.prevent="wheelChange">
      <div class="ruler-window" aria-hidden="true">
        <div class="ruler-strip" :style="stripStyle">
          <div v-for="tick in ticks" :key="tick" class="ruler-tick" :class="{ major: tick % 60 === 0, half: tick % 30 === 0 }" :style="{ '--tick-offset': `${tick * pixelsPerMinute}px` }">
            <span v-if="tick % 60 === 0">{{ tickLabel(tick) }}</span>
          </div>
        </div>
      </div>
      <span class="ruler-pointer" aria-hidden="true" />
    </div>
    <button class="ruler-live" :class="{ active: !simulated || playing, playing }" :title="playing ? '停在当前时刻' : '回到现在；长按播放 24 小时延时'" :aria-label="playing ? '停止延时播放' : '回到现在，长按播放 24 小时延时'"
      @click="liveClick" @pointerdown="pointerHold" @pointerup="holdEnd" @pointercancel="holdEnd" @pointerleave="holdEnd" @keydown="keyHold" @keyup="keyRelease" @blur="keyDown = null; holdEnd()" @contextmenu.prevent>{{ playing ? 'STOP' : 'NOW' }}</button>
  </aside>
</template>

<style scoped>
.time-ruler {
  position: fixed;
  z-index: 3;
  right: clamp(16px, 3vw, 48px);
  top: 50%;
  transform: translateY(-50%);
  width: 84px;
  color: var(--ink-soft);
  font-size: 11px;
}
.ruler-track {
  position: relative;
  height: clamp(180px, 30svh, 280px);
  touch-action: none;
  user-select: none;
  cursor: grab;
  outline: none;
  -webkit-tap-highlight-color: transparent;
}
.ruler-track.dragging { cursor: grabbing; }
.ruler-window {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  mask-image: linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent);
  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent);
}
.ruler-strip { position: absolute; top: 50%; left: 0; right: 0; transform: translateY(var(--ruler-offset)); will-change: transform; }
.ruler-tick { position: absolute; top: var(--tick-offset); right: 0; width: 8px; height: 1px; background: var(--ink-soft); opacity: 0.35; }
.ruler-tick.half { width: 12px; }
.ruler-tick.major { width: 20px; opacity: 0.8; }
.ruler-tick span { position: absolute; right: 28px; top: 0; transform: translateY(-50%); font-variant-numeric: tabular-nums; }
.ruler-pointer { position: absolute; top: 50%; right: -4px; width: 28px; height: 2px; background: var(--accent); transform: translateY(-50%); pointer-events: none; }
.ruler-pointer::after { content: ''; position: absolute; right: -1px; top: -2px; width: 6px; height: 6px; background: var(--accent); }
.ruler-track:focus-visible .ruler-pointer { background: var(--ink); }
.ruler-track:focus-visible .ruler-pointer::after { background: var(--ink); }
.ruler-live { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; touch-action: manipulation; }
.ruler-live { display: block; width: 84px; min-height: 44px; margin-top: 16px; border: 0; background: none; color: inherit; font: inherit; letter-spacing: 0.1em; cursor: pointer; }
.ruler-live:hover, .ruler-live.active { color: var(--accent); }
.ruler-live:focus-visible { outline: none; color: var(--ink); text-decoration: underline; text-underline-offset: 5px; }
@media (max-width: 768px) {
  .time-ruler { top: auto; right: auto; bottom: calc(16px + env(safe-area-inset-bottom)); left: 24px; transform: none; width: calc(100vw - 48px); }
  .ruler-track { width: 100%; height: 48px; cursor: ew-resize; }
  .ruler-track.dragging { cursor: grabbing; }
  .ruler-window { mask-image: linear-gradient(to right, transparent, #000 18%, #000 82%, transparent); -webkit-mask-image: linear-gradient(to right, transparent, #000 18%, #000 82%, transparent); }
  .ruler-strip { top: auto; bottom: 4px; left: 50%; right: auto; transform: translateX(var(--ruler-offset)); }
  .ruler-tick { top: auto; bottom: 0; left: var(--tick-offset); right: auto; width: 1px; height: 8px; }
  .ruler-tick.half { width: 1px; height: 12px; }
  .ruler-tick.major { width: 1px; height: 20px; }
  .ruler-tick span { top: -20px; right: auto; left: 0; transform: translateX(-50%); font-size: 10px; }
  .ruler-pointer { top: auto; bottom: 0; left: 50%; right: auto; width: 2px; height: 24px; transform: translateX(-50%); }
  .ruler-pointer::after { top: auto; bottom: -1px; left: -2px; right: auto; }
  .ruler-live { width: 100%; margin-top: 0; }
}
@media (max-width: 360px) {
  .time-ruler { position: absolute; }
}
</style>
