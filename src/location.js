// 坐标只保留一位小数，用于天色计算；不持久化、不反向查询地址。
export function coarseLocation(lat, lng, name, timezone) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw new Error('Invalid coordinates')
  }
  if (typeof timezone !== 'string' || !timezone) throw new Error('Invalid timezone')
  new Intl.DateTimeFormat('en', { timeZone: timezone }).format()
  return { name, lat: Math.round(lat * 10) / 10, lng: Math.round(lng * 10) / 10, timezone }
}

export async function inferLocation(signal) {
  const response = await fetch('https://ipwho.is/?fields=success,city,latitude,longitude,timezone.id', {
    signal, credentials: 'omit', referrerPolicy: 'no-referrer',
  })
  if (!response.ok) throw new Error('Location service unavailable')
  const data = await response.json()
  if (data.success !== true || typeof data.city !== 'string' || !data.city.trim()) {
    throw new Error('Location lookup failed')
  }
  return coarseLocation(data.latitude, data.longitude, data.city.trim().slice(0, 60), data.timezone?.id)
}

export function deviceLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation || !window.isSecureContext) {
      reject(new Error('Geolocation unavailable'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        try {
          resolve(coarseLocation(coords.latitude, coords.longitude, 'Nearby', Intl.DateTimeFormat().resolvedOptions().timeZone))
        } catch (error) { reject(error) }
      },
      reject,
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  })
}
