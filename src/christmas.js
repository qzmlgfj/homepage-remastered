// 静态灯泡和光晕由枝条层绘制，夜间只在原位叠一层香槟白微光。
export const CHRISTMAS_GLOW = 'rgb(255,242,206)'
const MAX_LIGHTS = 10

export function createChristmas() {
  return { time: 0, lights: null }
}

export function tickChristmas(sys, { W, H, active, stars = 0, lights }, dt = .05) {
  if (!active || stars <= 0) {
    sys.time = 0
    sys.lights = null
    return
  }
  sys.W = W
  sys.H = H
  sys.lights = lights
  sys.time += dt
}

// 用坐标错开呼吸相位，调整画布大小时不依赖灯泡的排列顺序。
export function christmasPixels(sys, strength = 1) {
  const out = []
  if (!sys.lights || strength <= 0) return out
  for (const { x, y } of sys.lights) {
    if (x >= 0 && x < sys.W && y >= 0 && y < sys.H) {
      const pulse = .12 + .08 * Math.sin(sys.time * 1.8 + x * .7 + y * .4)
      out.push([x, y, pulse * Math.min(1, strength)])
      if (out.length === MAX_LIGHTS) break
    }
  }
  return out
}
