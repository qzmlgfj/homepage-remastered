export const SEASONS = [
  { id: 'spring', label: '春', name: '春季', color: '#c77894' },
  { id: 'summer', label: '夏', name: '夏季', color: '#639b77' },
  { id: 'autumn', label: '秋', name: '秋季', color: '#c97948' },
  { id: 'winter', label: '冬', name: '冬季', color: '#799db9' },
]

export function seasonAt(date, location) {
  const month = Number(new Intl.DateTimeFormat('en', { timeZone: location.timezone, month: 'numeric' }).format(date))
  const north = Math.floor(((month + 9) % 12) / 3)
  return SEASONS[(north + (location.lat < 0 ? 2 : 0)) % 4].id
}

export function initialSeason(search) {
  const season = new URLSearchParams(search).get('season')
  return SEASONS.some((item) => item.id === season) ? season : null
}
