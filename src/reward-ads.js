// Google AdSense H5 Games. The server only enables this placement on the
// approved host. Loading the SDK and accepting an offer are separate choices.
let sdk
function loadSdk() {
  if (sdk) return sdk
  sdk = new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    window.adsbygoogle = window.adsbygoogle || []
    const timer = setTimeout(() => fail(), 12000)
    function fail() {
      clearTimeout(timer)
      tag.remove()
      reject(Error('Rewarded ads unavailable'))
    }
    tag.async = true
    tag.crossOrigin = 'anonymous'
    tag.dataset.adClient = 'ca-pub-8055994514715266'
    tag.src =
      'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + tag.dataset.adClient
    tag.onerror = fail
    tag.onload = () => {
      const place = (config) => window.adsbygoogle.push(config)
      try {
        place({
          preloadAdBreaks: 'on',
          sound: 'off',
          onReady: () => {
            clearTimeout(timer)
            resolve(place)
          },
        })
      } catch {
        fail()
      }
    }
    document.head.append(tag)
  }).catch((e) => {
    sdk = null
    throw e
  })
  return sdk
}

// The offer is local to a single stopped run. Never show a late ad after
// Continue, or award anything for dismissal, timeout, or an empty placement.
export function rewardOffer(ui, load = loadSdk) {
  let active = true,
    started = false,
    viewed = false,
    show = null
  let timer = setTimeout(() => finish(false), 18000)
  function finish(complete) {
    if (!active) return
    active = false
    clearTimeout(timer)
    ui.done(complete)
  }
  load()
    .then((place) => {
      if (!active) return
      place({
        type: 'reward',
        name: 'extra-rewind',
        beforeReward(display) {
          if (!active || show || started) return
          clearTimeout(timer)
          show = display
          ui.offer(() => {
            if (!active || started || !show) return
            started = true
            ui.pause()
            timer = setTimeout(() => finish(false), 15000)
            try {
              show()
            } catch {
              finish(false)
            }
          })
        },
        beforeAd() {
          if (!active || !started) return
          clearTimeout(timer)
          timer = setTimeout(() => finish(viewed), 180000)
        },
        adDismissed() {
          viewed = false
        },
        adViewed() {
          if (active && started) viewed = true
        },
        adBreakDone() {
          finish(viewed)
        },
      })
    })
    .catch(() => finish(false))
  return () => {
    active = false
    clearTimeout(timer)
  }
}
