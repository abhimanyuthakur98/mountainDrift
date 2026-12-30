// GA4's public stream ID is not an API credential. Only load the hosted
// tag on these two production sites, after a choice on this browser.
const id = 'G-DS7FKBEYMN'
const key = 'hakone.analytics'
const live =
  location.origin === 'https://hakone-mountain-drift.vercel.app' ||
  (location.origin === 'https://abhimanyuthakur98.github.io' &&
    location.pathname.startsWith('/mountainDrift/'))
let enabled = false,
  loaded = false
function gtag() {
  window.dataLayer.push(arguments)
}

export function analytics() {
  if (!live) return
  const $ = (id) => document.getElementById(id)
  const toggle = $('analyticsChoice')
  const prompt = $('analyticsPrompt')
  const disabled = 'ga-disable-' + id
  const locationOnly = location.origin + location.pathname
  function configure(allow) {
    enabled = allow
    window[disabled] = !allow
    toggle.setAttribute('aria-pressed', String(allow))
    toggle.textContent = 'Google Analytics · ' + (allow ? 'On' : 'Off')
    if (!allow) {
      if (loaded) gtag('consent', 'update', { analytics_storage: 'denied' })
      return
    }
    if (!loaded) {
      loaded = true
      window.dataLayer = window.dataLayer || []
      gtag('consent', 'default', {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'granted',
      })
      gtag('js', new Date())
      gtag('config', id, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: locationOnly,
        page_referrer: '',
        cookie_path: location.pathname.startsWith('/mountainDrift/') ? '/mountainDrift/' : '/',
      })
      const tag = document.createElement('script')
      tag.async = true
      tag.referrerPolicy = 'origin'
      tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id
      document.head.append(tag)
    } else gtag('consent', 'update', { analytics_storage: 'granted' })
    gtag('event', 'page_view', { page_location: locationOnly, page_referrer: '' })
  }
  function choose(allow) {
    prompt.hidden = true
    try {
      localStorage.setItem(key, allow ? 'yes' : 'no')
    } catch {}
    configure(allow)
  }
  let saved
  try {
    saved = localStorage.getItem(key)
  } catch {}
  toggle.hidden = false
  $('analyticsYes').onclick = () => choose(true)
  $('analyticsNo').onclick = () => choose(false)
  toggle.onclick = () => choose(!enabled)
  prompt.hidden = !!saved
  configure(saved === 'yes')
}

// Build events exclusively from the game's catalog. Never forward a driver
// record, replay payload, login URL, nickname, or transfer code to Google.
export function gameEvent(event, course, setup) {
  if (!enabled) return
  gtag('event', event, {
    course,
    car: setup.car,
    vehicle_class: setup.levels.some(Boolean) ? 'tuned' : 'stock',
  })
}
