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
  // The game AudioContext is suspended in the drawer. Preview the voice
  // separately so auditioning a call never restarts the engine or clock.
  const preview = document.getElementById('preview')
  const calls = ['legend3', 'wild1', 'switch1', 'legend1']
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
    const take = new Audio(samples[calls[cursor++ % calls.length]])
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
    nextHold = 0,
    contacts = 0,
    side = 0,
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
    nextHold = 0
    nextCue = p.elapsed + (p.s < 15 ? 5 : 0)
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
      side = streak = tier = 0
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
        if (streak > 2.2 && !busy && p.elapsed >= nextCue) {
          say('lost')
          nextCue = p.elapsed + 4.5
        }
        contacts = p.contacts
      }
      if (p.bank <= 0) {
        side = streak = tier = 0
        return
      }
      // The physics keeps the last scoring side through the grace period.
      const switched = p.link > 0 && side && p.side !== side
      side = p.side
      streak += increment
      if (increment <= 0 || busy || p.elapsed < nextCue) return
      // A full string of linked corners deserves the same call as a long slide.
      const level =
        streak >= 5.5 || p.combo >= 5
          ? 4
          : streak >= 3.2 || p.combo >= 4
            ? 3
            : streak >= 1.8
              ? 2
              : streak >= 0.85
                ? 1
                : 0
      if (switched && level < 3) {
        say('switch')
      } else if (level > tier) {
        // Leave space for a bigger call instead of repeating 'hold' at every bend.
        if (level === 1 && p.elapsed < nextHold) return
        if (level === 1) nextHold = p.elapsed + 14
        if (level >= 3 && tier < 3) effect('rush', 0.22)
        say(['', 'hold', 'link', 'wild', 'legend'][level])
      } else return
      tier = level
      nextCue = p.elapsed + (level >= 3 ? 3.8 : 3)
    },
  }
}
