import { activeTrack } from './drive.js'
import { samples, voices } from './audio-bank.js'
import { commentary } from './commentary.js'

// The source runs at 120 bpm. Use a 24-bar (48 s) loop inside the recording,
// mixing the next downbeat into its tail over two beats. The next sample
// after the wrap is the exact continuation of that incoming phrase.
export function musicLoop(ctx, source) {
  const rate = source.sampleRate
  const size = 48 * rate,
    offset = 2 * rate,
    fade = rate
  if (source.length < size + offset) return source
  const loop = ctx.createBuffer(source.numberOfChannels, size, rate)
  for (let ch = 0; ch < loop.numberOfChannels; ch++) {
    const src = source.getChannelData(ch),
      out = loop.getChannelData(ch)
    out.set(src.subarray(offset, offset + size))
    for (let i = 0; i < fade; i++) {
      const t = i / (fade - 1)
      const weight = (1 - Math.cos(t * Math.PI)) / 2
      const j = size - fade + i
      out[j] = out[j] * (1 - weight) + src[offset - fade + i] * weight
    }
  }
  return loop
}
export function mixControls() {
  const levels = { master: 85, game: 75, voice: 90, music: 44 }
  // The game AudioContext is suspended in the drawer. Preview the voice
  // separately so auditioning a call never restarts the engine or clock.
  const preview = document.getElementById('preview')
  const calls = [
    voices.legend[1],
    voices.rail[2],
    voices.switch[0],
    voices.near[0],
    voices.again[1],
    voices.miss[2],
  ]
  let radio,
    clip,
    muted = false,
    cursor = 0
  function stopPreview() {
    clip?.pause()
    clip = null
    preview.setAttribute('aria-pressed', 'false')
    preview.querySelector('span').textContent = 'Preview voice'
  }
  function syncPreview() {
    preview.disabled = muted || !levels.master || !levels.voice
    if (preview.disabled) stopPreview()
    if (clip) clip.volume = (levels.master * levels.voice) / 10000
    preview.title = muted
      ? 'Unmute the game to preview'
      : preview.disabled
        ? 'Raise master and commentary volume to preview'
        : 'Listen to a drift call'
  }
  preview.onclick = () => {
    if (clip) return stopPreview()
    const take = new Audio(calls[cursor++ % calls.length])
    clip = take
    syncPreview()
    preview.setAttribute('aria-pressed', 'true')
    preview.querySelector('span').textContent = 'Stop preview'
    const end = () => {
      if (clip === take) stopPreview()
    }
    take.onended = end
    take.play().catch(end)
  }
  try {
    const saved = JSON.parse(localStorage.getItem('hakone.audio'))
    for (const name in levels)
      if (Number.isFinite(saved?.[name])) levels[name] = Math.max(0, Math.min(100, saved[name]))
  } catch {}
  for (const [name, value] of Object.entries(levels)) {
    const range = document.getElementById('vol-' + name)
    range.value = value
    const sync = () => {
      range.style.setProperty('--level', range.value + '%')
      range.nextElementSibling.value = range.value + '%'
      levels[name] = Number(range.value)
      syncPreview()
      radio?.apply()
    }
    sync()
    range.oninput = () => {
      sync()
      try {
        localStorage.setItem('hakone.audio', JSON.stringify(levels))
      } catch {}
    }
  }
  return {
    connect(ctx, dest) {
      radio = makeRadio(ctx, dest, levels)
      radio.mute(muted)
      return radio
    },
    stopPreview,
    mute(value) {
      muted = value
      syncPreview()
      radio?.mute(value)
    },
  }
}

function makeRadio(ctx, dest, levels) {
  const gain = (to, value = 0) => {
    const f = ctx.createGain()
    f.connect(to)
    f.gain.value = value
    return f
  }
  const output = gain(dest),
    game = gain(output),
    voice = gain(output),
    music = gain(output),
    deck = gain(music, 1)
  let muted = false,
    active = false,
    breakInRun = false,
    ending = false,
    playing = null,
    revision = 0,
    busy = false
  const target = (bus, x) => bus.gain.setTargetAtTime(x, ctx.currentTime, 0.045)
  function apply() {
    target(output, muted ? 0 : levels.master / 100)
    target(game, active ? levels.game / 100 : 0)
    target(voice, (levels.voice / 100) * 1.55)
    target(
      music,
      active && !breakInRun ? (levels.music / 100) * 0.48 * (busy && levels.voice ? 0.43 : 1) : 0,
    )
  }
  const decoded = new Map()
  function load(key) {
    if (!decoded.has(key))
      decoded.set(
        key,
        fetch(key)
          .then((r) => {
            if (!r.ok) throw new Error('Missing sample')
            return r.arrayBuffer()
          })
          .then((bytes) => ctx.decodeAudioData(bytes))
          .catch(() => {
            decoded.delete(key)
            return null
          }),
      )
    return decoded.get(key)
  }
  function play(buffer, bus, repeat = false) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = repeat
    source.connect(bus)
    source.start()
    return source
  }
  const bags = {}
  function choose(group) {
    const alternate = activeTrack.id !== 'hakone-1'
    if (alternate && group === 'start') group = activeTrack.id === 'fuji-1' ? 'fuji' : 'haruna'
    if (alternate && group === 'finish') return voices.finish[1]
    const choices = (bags[activeTrack.id + group] ??= [])
    if (!choices.length) {
      const pool = alternate && group === 'half' ? [0, 2] : [...voices[group].keys()]
      const n = pool.length
      let last
      try {
        last = localStorage.getItem('hakone.last.' + group)
      } catch {}
      choices.push(...pool)
      for (let i = n - 1; i > 0; i--) {
        const other = Math.floor(Math.random() * (i + 1))
        ;[choices[other], choices[i]] = [choices[i], choices[other]]
      }
      if (String(choices[n - 1]) === last) choices.unshift(choices.pop())
    }
    const key = choices.pop()
    try {
      localStorage.setItem('hakone.last.' + group, key)
    } catch {}
    return voices[group][key]
  }
  function silence() {
    revision++
    if (playing) {
      // Fade the old call under an impact. A rail hit can reverse the story mid-sentence.
      playing.source.onended = null
      const stop = ctx.currentTime + 0.055
      playing.fader.gain.setValueAtTime(1, ctx.currentTime)
      playing.fader.gain.linearRampToValueAtTime(0, stop)
      playing.source.stop(stop)
      playing = null
    }
    busy = false
    apply()
  }
  async function say(group, priority = false) {
    if (muted || !levels.voice || (!priority && busy)) return
    silence()
    const current = revision
    busy = true
    const requested = ctx.currentTime
    const buffer = await load(choose(group))
    if (current !== revision) return
    if (!buffer || (!ending && ctx.currentTime - requested > (priority ? 1.5 : 0.85))) {
      busy = false
      apply()
      return
    }
    apply()
    const fader = gain(voice, 1)
    const source = play(buffer, fader)
    playing = { source, fader }
    source.onended = () => {
      busy = false
      playing = null
      apply()
    }
  }
  async function effect(key, power) {
    const state = run
    const buffer = await load(samples[key])
    if (!buffer || state !== run || !active || muted) return
    const volume = gain(game, power)
    const source = play(buffer, volume)
    source.playbackRate.value = 0.94 + Math.random() * 0.12
    source.onended = () => volume.disconnect()
  }
  const booth = commentary()
  let run = 0,
    contacts = 0,
    song,
    rushPlayed = false
  function begin(p) {
    active = true
    ending = false
    contacts = p.contacts
    apply()
    if (!song) {
      song = load(samples.music).then((buffer) => {
        if (buffer) return play(musicLoop(ctx, buffer), deck, true)
        song = null
      })
      load(samples.impact)
      load(samples.rush)
    }
  }
  return {
    game,
    apply,
    mute(value) {
      muted = value
      if (value) {
        silence()
        contacts = null
        booth.reset(true)
      }
      apply()
    },
    intermission(value) {
      breakInRun = value
      apply()
    },
    reset(rewinding) {
      breakInRun = false
      contacts = null
      run++
      silence()
      if (!rewinding) {
        active = false
        ending = false
      }
      booth.reset(rewinding)
      rushPlayed = false
      apply()
    },
    finish(p) {
      active = false
      ending = true
      apply()
      say(booth.finish(p), true)
    },
    update(p, on) {
      if (!on || ending) return
      if (!active) begin(p)
      if (contacts === null) contacts = p.contacts
      if (p.contacts > contacts) {
        effect('impact', Math.max(0.3, p.hit * 0.85))
        contacts = p.contacts
      }
      if (p.bank <= 0) rushPlayed = false
      const call = booth.update(p, busy)
      if (!call) return
      if (!rushPlayed && (call === 'wild' || call === 'legend')) {
        effect('rush', 0.22)
        rushPlayed = true
      }
      say(call, call === 'start' || call === 'rail' || call === 'again' || call === 'lost')
    },
  }
}
