import { samples } from './audio-bank.js'
import { length } from './drive.js'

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
  let radio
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
  return (ctx, dest) => (radio = makeRadio(ctx, dest, levels))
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
    ending = false,
    playing = null,
    revision = 0,
    busy = false
  const target = (bus, x) => bus.gain.setTargetAtTime(x, ctx.currentTime, 0.045)
  function apply() {
    target(output, muted ? 0 : levels.master / 100)
    target(game, active ? levels.game / 100 : 0)
    target(voice, (levels.voice / 100) * 1.55)
    target(music, active ? (levels.music / 100) * 0.48 * (busy && levels.voice ? 0.43 : 1) : 0)
  }
  const decoded = new Map()
  function load(key) {
    if (!decoded.has(key))
      decoded.set(
        key,
        fetch(samples[key])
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
    const choices = (bags[group] ??= [])
    if (!choices.length) {
      const n = group === 'lost' ? 2 : 3
      let last
      try {
        last = localStorage.getItem('hakone.last.' + group)
      } catch {}
      choices.push(...Array.from({ length: n }, (_, i) => group + (i + 1)))
      for (let i = n - 1; i > 0; i--) {
        const other = Math.floor(Math.random() * (i + 1))
        ;[choices[other], choices[i]] = [choices[i], choices[other]]
      }
      if (choices[n - 1] === last) choices.unshift(choices.pop())
    }
    const key = choices.pop()
    try {
      localStorage.setItem('hakone.last.' + group, key)
    } catch {}
    return key
  }
  function silence() {
    revision++
    if (playing) {
      playing.onended = null
      playing.stop()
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
    const buffer = await load(choose(group))
    if (current !== revision) return
    if (!buffer) {
      busy = false
      apply()
      return
    }
    apply()
    playing = play(buffer, voice)
    playing.onended = () => {
      busy = false
      playing = null
      apply()
    }
  }
  async function effect(key, power) {
    const state = run
    const buffer = await load(key)
    if (!buffer || state !== run || !active || muted) return
    const volume = gain(game, power)
    const source = play(buffer, volume)
    source.playbackRate.value = 0.94 + Math.random() * 0.12
    source.onended = () => volume.disconnect()
  }
  let run = 0,
    half = false,
    previous = 0,
    streak = 0,
    tier = 0,
    nextCue = 0,
    contacts = 0,
    song
  function begin(p) {
    active = true
    ending = false
    previous = p.driftTime
    contacts = p.contacts
    apply()
    if (p.s < 15) say('start', true)
    if (!song) {
      song = load('music').then((buffer) => {
        if (buffer) return play(musicLoop(ctx, buffer), deck, true)
        song = null
      })
      load('impact')
      load('rush')
    }
    nextCue = p.elapsed + 7
  }
  return {
    game,
    apply,
    mute(value) {
      muted = value
      if (value) silence()
      apply()
    },
    reset(recovered) {
      run++
      silence()
      if (!recovered) {
        active = false
        ending = false
        half = false
      }
      streak = tier = 0
      apply()
    },
    finish() {
      active = false
      ending = true
      apply()
      say('finish', true)
    },
    update(p, on) {
      if (!on || ending) return
      if (!active) begin(p)
      if (p.s >= length * 0.5 && !half) {
        half = true
        say('half', true)
        nextCue = p.elapsed + 6
      }
      const increment = Math.max(0, p.driftTime - previous)
      previous = p.driftTime
      if (p.contacts > contacts) {
        effect('impact', Math.max(0.3, p.hit * 0.85))
        if (streak > 2.2 && p.elapsed > nextCue) say('lost')
        contacts = p.contacts
      }
      if (p.bank <= 0) {
        streak = tier = 0
        return
      }
      streak += increment
      const level = streak >= 7 ? 4 : streak >= 4 ? 3 : streak >= 2 ? 2 : streak >= 0.85 ? 1 : 0
      if (level > tier && increment > 0 && !busy && p.elapsed >= nextCue) {
        if (level >= 3 && tier < 3) effect('rush', 0.22)
        say(['', 'hold', 'link', 'wild', 'legend'][level])
        tier = level
        nextCue = p.elapsed + (level >= 3 ? 4 : 3.4)
      }
    },
  }
}
