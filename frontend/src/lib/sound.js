const SOUND_KEY = 'congkakcube_sound_on'
let audioCtx = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return null
    audioCtx = new AudioCtx()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

function playTone(ctx, freq, startOffset, duration, type = 'triangle', gainPeak = 0.09, slideTo = null) {
  const now = ctx.currentTime + startOffset
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration)
  }

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function isSoundEnabled() {
  try {
    const saved = window.localStorage.getItem(SOUND_KEY)
    return saved === null ? true : saved === 'true'
  } catch {
    return true
  }
}

export function setSoundEnabled(enabled) {
  try {
    window.localStorage.setItem(SOUND_KEY, String(Boolean(enabled)))
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function playSound(name, enabled = true) {
  if (!enabled) return
  const ctx = getAudioContext()
  if (!ctx) return

  try {
    switch (name) {
      case 'drop': {
        // Tactile plastic brick click with slight pitch variation
        const pitch = 360 + Math.random() * 140
        playTone(ctx, pitch, 0, 0.075, 'triangle', 0.08, pitch * 0.65)
        break
      }
      case 'home':
        playTone(ctx, 523.25, 0, 0.11, 'triangle', 0.1, 659.25)
        break
      case 'capture':
        playTone(ctx, 392, 0, 0.09, 'square', 0.05)
        playTone(ctx, 523.25, 0.07, 0.1, 'square', 0.05)
        playTone(ctx, 659.25, 0.14, 0.18, 'triangle', 0.11)
        break
      case 'extraTurn':
        playTone(ctx, 523.25, 0, 0.1, 'triangle', 0.09)
        playTone(ctx, 659.25, 0.08, 0.1, 'triangle', 0.09)
        playTone(ctx, 783.99, 0.16, 0.22, 'triangle', 0.1)
        break
      case 'yourTurn':
        playTone(ctx, 440, 0, 0.11, 'sine', 0.08)
        playTone(ctx, 659.25, 0.1, 0.18, 'sine', 0.09)
        break
      case 'botTurn':
        playTone(ctx, 330, 0, 0.12, 'triangle', 0.07)
        playTone(ctx, 261.63, 0.1, 0.18, 'triangle', 0.08)
        break
      case 'win':
        playTone(ctx, 523.25, 0, 0.12, 'triangle', 0.1)
        playTone(ctx, 659.25, 0.11, 0.12, 'triangle', 0.1)
        playTone(ctx, 783.99, 0.22, 0.14, 'triangle', 0.1)
        playTone(ctx, 1046.5, 0.34, 0.36, 'triangle', 0.11)
        break
      case 'click':
      default:
        playTone(ctx, 520, 0, 0.055, 'triangle', 0.06, 380)
        break
    }
  } catch {
    // Never let audio errors interrupt gameplay
  }
}