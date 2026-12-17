// เสียงทั้งหมดสังเคราะห์ด้วย Web Audio จึงไม่มีไฟล์เสียงให้โหลด
let ac: AudioContext | null = null
let out: AudioNode | null = null
let noise: AudioBuffer | null = null
let lastRattle = 0

// เบราว์เซอร์ให้เริ่มเสียงได้หลังผู้ใช้กดปุ่มเท่านั้น ครั้งแรกจึงต้องเรียกจาก click
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ac) {
    const w = window as unknown as { webkitAudioContext?: typeof AudioContext }
    const Ctor = window.AudioContext ?? w.webkitAudioContext
    if (!Ctor) return null
    ac = new Ctor()
    out = ac.createDynamicsCompressor() // กันเสียงแตกเวลาหลายเสียงซ้อนกัน
    out.connect(ac.destination)
  }
  if (ac.state !== 'running') void ac.resume().catch(() => {})
  return ac
}

function noiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noise) return noise
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noise
}

function envelope(ctx: AudioContext, at: number, gain: number, attack: number, dur: number): GainNode {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  g.connect(out!)
  return g
}

function noiseBurst(ctx: AudioContext, at: number, freq: number, q: number, dur: number, gain: number) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuffer(ctx)
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = q
  src.connect(f).connect(envelope(ctx, at, gain, 0.003, dur))
  src.start(at, Math.random() * 0.5)
  src.stop(at + dur + 0.02)
}

function tone(ctx: AudioContext, at: number, freq: number, type: OscillatorType, dur: number, gain: number) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.value = freq
  o.connect(envelope(ctx, at, gain, 0.004, dur))
  o.start(at)
  o.stop(at + dur + 0.02)
}

// ไม้กระทบไม้
function clack(ctx: AudioContext, at: number, gain: number) {
  const freq = 750 + Math.random() * 900
  tone(ctx, at, freq, 'triangle', 0.05, gain)
  noiseBurst(ctx, at, freq * 2.4, 3, 0.035, gain * 1.6)
}

function bell(ctx: AudioContext, base: number, at: number, gain: number, length = 1) {
  for (const [ratio, amp, decay] of [[1, 1, 2.6], [2.76, 0.45, 1.6], [5.4, 0.25, 0.9], [8.93, 0.12, 0.5]] as const) {
    tone(ctx, at, base * ratio, 'sine', decay * length, gain * amp)
  }
}

const LOCK_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]

export function useSound() {
  return {
    tap() {
      const ctx = audio()
      if (!ctx) return
      // กดครั้งแรกระบบเสียงยังไม่พร้อม ต้องรอให้เปิดก่อน ไม่งั้นเสียงหาย
      if (ctx.state === 'running') clack(ctx, ctx.currentTime, 0.14)
      else void ctx.resume().then(() => clack(ctx, ctx.currentTime + 0.02, 0.14)).catch(() => {})
    },
    /** ไม้เซียมซีกระทบกันในกระบอก strength 0..1 */
    rattle(strength: number) {
      const now = performance.now()
      if (now - lastRattle < 85) return
      lastRattle = now
      const ctx = audio()
      if (!ctx) return
      for (let i = 0; i < 3; i++) clack(ctx, ctx.currentTime + Math.random() * 0.07, (0.07 + strength * 0.11) * (0.6 + Math.random() * 0.4))
    },
    /** ฆ้องตอนก้านหลุดออกมา */
    gong() {
      const ctx = audio()
      if (!ctx) return
      const t = ctx.currentTime
      bell(ctx, 130.81, t, 0.3, 1.2)
      bell(ctx, 132.6, t, 0.2, 1.2)
      noiseBurst(ctx, t, 2600, 0.6, 0.5, 0.12)
    },
    /** ตัวเลขล็อกทีละหลัก ไล่เสียงสูงขึ้น */
    lock(index: number) {
      const ctx = audio()
      if (!ctx) return
      clack(ctx, ctx.currentTime, 0.16)
      bell(ctx, LOCK_NOTES[index % LOCK_NOTES.length]!, ctx.currentTime, 0.09, 0.35)
    },
    /** ระฆังตอนได้เลขครบ */
    done() {
      const ctx = audio()
      if (!ctx) return
      bell(ctx, 523.25, ctx.currentTime, 0.14)
      bell(ctx, 783.99, ctx.currentTime + 0.22, 0.12)
    },
  }
}
