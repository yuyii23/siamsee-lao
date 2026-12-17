<script setup lang="ts">
// ฝังภาพเป็น data URI (?inline) เพื่อให้แสดงได้ทุกที่ ไม่ขึ้นกับ path ของหน้า
import bgUrl from '~/assets/img/bg.jpg?inline'
import tubeBackUrl from '~/assets/img/tube-back.webp?inline'
import tubeFrontUrl from '~/assets/img/tube-front.webp?inline'
import stickUrl from '~/assets/img/stick.webp?inline'
import titleUrl from '~/assets/img/title.webp?inline'

const { phase, sticks, begin, draw, reveal, finish } = useGame()
const sound = useSound()

const bgStyle = { backgroundImage: `url(${bgUrl})` }

const shown = ref(0)
const display = ref<string[][]>([])
const locked = ref<boolean[][]>([])
const flash = ref(false)
const burst = ref(false)
const energy = ref(0) // 0..100
const tilt = ref(0) // องศา
let timers: number[] = []
let raf = 0
let rollTimer = 0

const rndDigit = () => String(Math.floor(Math.random() * 10))

// ---------- ไม้ในกระบอก (หน่วย cqw ของเวที) ----------
// กล่องกระบอกกว้าง 40cqw, ปากกระบอก: กึ่งกลาง x 49.9%, y 5% ของความสูง, รัศมี 43.8% ของความกว้าง
const TUBE_W = 40
const TUBE_H = (TUBE_W * 905) / 520
const OPEN_CX = TUBE_W * 0.499
const OPEN_CY = TUBE_H * 0.0499
const OPEN_RX = TUBE_W * 0.438
const OPEN_RY = TUBE_H * 0.0364
const STICK_W = 2.9
const STICK_H = (STICK_W * 1171) / 80

// ไม้แบ่ง 2 แถว: แถวหลัง (เล็ก/มืดกว่า ยื่นน้อยกว่า) และแถวหน้า
// โคนไม้อยู่ลึกในกระบอกและชิดกัน ปลายบานออกเหมือนไม้จริงที่พิงขอบ
interface InStick { left: number; top: number; base: number; phase: number; freq: number; scale: number; shade: number }
function makeRow(n: number, spread: number, protrude: number, scale: number, shade: number, seed: number): InStick[] {
  return Array.from({ length: n }, (_, i) => {
    const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
    const j = (((i + seed) * 37) % 11) / 11 - 0.5
    const w = STICK_W * scale
    return {
      left: OPEN_CX + u * OPEN_RX * spread + j * 0.8 - w / 2,
      top: OPEN_CY - (protrude + (((i + seed) * 53) % 5) * 0.8) * scale - (STICK_H * scale - STICK_H) ,
      base: u * 11 + j * 4,
      phase: (i + seed) * 1.37,
      freq: 14 + (((i + seed) * 29) % 9),
      scale,
      shade,
    }
  })
}
const inSticks: InStick[] = [
  ...makeRow(7, 0.5, 10, 0.92, 0.78, 3), // แถวหลัง
  ...makeRow(5, 0.42, 12.5, 1, 1, 0), // แถวหน้า
]
const LUCKY = 9 // ก้านกลางแถวหน้า ค่อยๆ ลอยขึ้นในฉากลุ้น

// การเลื่อน/หมุนของแต่ละก้าน คำนวณทุกเฟรม
const stickMove = ref<string[]>(inSticks.map(s => `rotate(${s.base}deg)`))
const stickBox = (s: InStick) => ({
  left: s.left + 'cqw',
  top: s.top + 'cqw',
  width: STICK_W * s.scale + 'cqw',
  height: STICK_H * s.scale + 'cqw',
  filter: s.shade < 1 ? `brightness(${s.shade})` : undefined,
})
// เงาภายในปากกระบอก (วางทับโคนไม้ ใต้ชั้นหน้า) ให้ไม้ดูจมลงไปในกระบอก
const mouthShadow = {
  left: OPEN_CX - OPEN_RX + 'cqw',
  top: OPEN_CY - OPEN_RY + 'cqw',
  width: OPEN_RX * 2 + 'cqw',
  height: OPEN_RY * 2 + 'cqw',
}

// ประกายระเบิด (สุ่มครั้งเดียว)
const sparks = Array.from({ length: 28 }, (_, i) => {
  const ang = (i / 28) * Math.PI * 2 + Math.random() * 0.3
  const dist = 22 + Math.random() * 26
  return { x: Math.cos(ang) * dist, y: Math.sin(ang) * dist, s: 1 + Math.random() * 1.6, d: Math.random() * 120, gold: i % 3 !== 0 }
})

const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms))
function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
  clearInterval(rollTimer)
}
function vibrate(p: number | number[]) {
  try {
    navigator.vibrate?.(p)
  } catch {
    /* ไม่รองรับ */
  }
}

// ---------- ปุ่มหลัก ----------
async function onMainButton() {
  sound.tap() // ต้องอยู่ก่อน await ไม่งั้น iOS ไม่ยอมเปิดเสียง
  await enableMotion() // iOS ต้องขออนุญาตจากการกดปุ่ม
  energy.value = 0
  shakeSec = 0
  begin()
}

// ---------- รับแรงเขย่า ----------
// ต้องเขย่าต่อเนื่องอย่างน้อย MIN_SHAKE_SEC วินาทีถึงจะเต็ม
const MIN_SHAKE_SEC = 4
let push = 0
let shakeSec = 0
let lastShakeAt = 0
let lastBuzz = 0
function addShake(amount: number, dir: number) {
  if (phase.value !== 'shake') return
  lastShakeAt = performance.now()
  const cap = (shakeSec / MIN_SHAKE_SEC) * 100
  energy.value = Math.min(100, cap, energy.value + amount)
  push = Math.max(-1, Math.min(1, push + dir * 0.35))
  sound.rattle(energy.value / 100)
  const now = performance.now()
  if (now - lastBuzz > 260) {
    vibrate(Math.round(15 + energy.value * 0.35)) // สั่นเบาๆ ตามแรงเขย่า
    lastBuzz = now
  }
  if (energy.value >= 100) startClimax()
}

let lastX = 0
let lastY = 0
let lastDir = 0
let hasLast = false
function onPointerMove(e: PointerEvent) {
  if (phase.value !== 'shake') return
  if (e.pointerType !== 'mouse' && e.buttons === 0) return
  if (!hasLast) {
    lastX = e.clientX
    lastY = e.clientY
    hasLast = true
    return
  }
  const dx = e.clientX - lastX
  const dy = e.clientY - lastY
  lastX = e.clientX
  lastY = e.clientY
  const dist = Math.hypot(dx, dy)
  if (dist < 2) return
  const dir = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : Math.sign(dy)
  const reversed = lastDir !== 0 && dir !== lastDir
  lastDir = dir
  addShake(Math.min(dist * 0.02, 0.6) + (reversed ? 1.2 : 0), Math.sign(dx) || dir)
}
function onPointerLeave() {
  hasLast = false
}

let lastAcc = 0
let motionOn = false
function onMotion(e: DeviceMotionEvent) {
  const a = e.accelerationIncludingGravity
  if (!a) return
  const mag = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0)
  const diff = Math.abs(mag - lastAcc)
  lastAcc = mag
  if (diff > 3) addShake(Math.min(diff * 0.35, 4), Math.sign(a.x ?? 1))
}
async function enableMotion() {
  if (motionOn || !('DeviceMotionEvent' in window)) return
  const DME = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }
  try {
    if (typeof DME.requestPermission === 'function' && (await DME.requestPermission()) !== 'granted') return
    window.addEventListener('devicemotion', onMotion)
    motionOn = true
  } catch {
    /* ปฏิเสธ — ยังใช้เมาส์/นิ้วได้ */
  }
}

// ---------- ลูปแอนิเมชัน ----------
let last = 0
let amp = 0 // ความแรงการสั่นของไม้ (ค่อยๆ ไล่ตามเป้า)
let climaxAt = 0
function loop(ts: number) {
  const dt = Math.min((ts - last) / 1000 || 0.016, 0.05)
  last = ts
  const active = ts - lastShakeAt < 200

  if (phase.value === 'shake') {
    if (active) shakeSec += dt
    energy.value = Math.max(0, energy.value - dt * 8)
  }
  push *= Math.pow(0.02, dt)
  const jitter = phase.value === 'shake' ? Math.sin(ts / 35) * energy.value * 0.05 : 0
  const target = Math.max(-18, Math.min(18, push * 16 + jitter))
  tilt.value += (target - tilt.value) * Math.min(1, dt * 14)

  // ไม้กระทบกันในกระบอก: เด้งขึ้นลง + โยกซ้ายขวา ตามแรงเขย่า
  const ampTarget =
    phase.value === 'climax' ? 1.4 : phase.value === 'shake' && active ? 0.35 + (energy.value / 100) * 0.75 : 0
  amp += (ampTarget - amp) * Math.min(1, dt * 9)
  if (phase.value === 'ready' || phase.value === 'shake' || phase.value === 'climax') {
    const t = ts / 1000
    const speed = phase.value === 'climax' ? 1.6 : 1
    const climaxT = phase.value === 'climax' ? Math.min((ts - climaxAt) / CLIMAX_MS, 1) : 0
    stickMove.value = inSticks.map((s, i) => {
      let lift = Math.abs(Math.sin(t * s.freq * speed + s.phase)) * 2.8 * amp * s.scale
      const rot = s.base + Math.sin(t * s.freq * 0.8 * speed + s.phase * 2) * 4 * amp - tilt.value * 0.3
      if (i === LUCKY) lift += climaxT * climaxT * 22 // ก้านโชคดีค่อยๆ ลอยออกมา
      return `translateY(${-lift}cqw) rotate(${rot}deg)`
    })
  }
  raf = requestAnimationFrame(loop)
}

// ---------- ฉากลุ้น → แวบ → ก้านโผล่ → เลขหมุนแล้วล็อก ----------
const CLIMAX_MS = 1900
function startClimax() {
  draw()
  climaxAt = performance.now()
  display.value = sticks.value.map(() => ['?', '?'])
  locked.value = sticks.value.map(() => [false, false])
  shown.value = 0
  // สั่นถี่ขึ้นและนานขึ้นเรื่อยๆ ตลอดฉากลุ้น (~1.9 วิ)
  vibrate([60, 60, 70, 55, 80, 50, 90, 45, 100, 40, 115, 35, 130, 30, 150, 25, 170, 20, 200])

  // เสียงไม้รัวดังขึ้นจนก้านหลุด
  for (let ms = 0; ms < CLIMAX_MS; ms += 90) later(ms, () => sound.rattle(0.4 + (ms / CLIMAX_MS) * 0.6))

  later(CLIMAX_MS, () => {
    sound.gong()
    flash.value = true
    burst.value = true
    vibrate([400, 60, 120])
    reveal()
    later(350, () => (flash.value = false))
    later(1100, () => (burst.value = false))
  })
  sticks.value.forEach((_, i) => later(CLIMAX_MS + 150 + i * 260, () => (shown.value = i + 1)))
  later(CLIMAX_MS + 150, () => {
    rollTimer = window.setInterval(() => {
      display.value = display.value.map((row, i) => row.map((d, j) => (locked.value[i]![j] ? d : rndDigit())))
    }, 55)
  })
  let t = CLIMAX_MS + 1100
  sticks.value.forEach((num, i) => {
    ;[...num].forEach((digit, j) => {
      later(t, () => {
        display.value[i]![j] = digit
        locked.value[i]![j] = true
        sound.lock(i * num.length + j)
        vibrate(25)
      })
      t += 300
    })
    t += 150
  })
  later(t + 250, () => {
    clearInterval(rollTimer)
    finish()
    sound.done()
    vibrate([40, 30, 80])
  })
}

function clearRound() {
  clearTimers()
  energy.value = 0
  shakeSec = 0
  shown.value = 0
  flash.value = false
  burst.value = false
}
function again() {
  sound.tap()
  clearRound()
  begin()
}

onMounted(() => {
  raf = requestAnimationFrame(loop)
})
onBeforeUnmount(() => {
  clearTimers()
  cancelAnimationFrame(raf)
  window.removeEventListener('devicemotion', onMotion)
})
</script>

<template>
  <div class="screen" @pointermove="onPointerMove" @pointerleave="onPointerLeave" @pointerup="onPointerLeave">
    <div class="screen-bg" :style="bgStyle" />
    <div class="stage" :class="phase">
      <div class="bg" :style="bgStyle" />
      <div class="bg-blur" :style="bgStyle" />
      <TempleFx :blurred="phase === 'reveal' || phase === 'done'" />
      <div class="dim" />

      <!-- เอฟเฟกต์แสง -->
      <div class="rays" :style="phase === 'shake' ? { opacity: energy / 160 } : {}" />
      <div class="glow" :style="phase === 'shake' ? { opacity: energy / 110 } : {}" />

      <img class="title" :src="titleUrl" alt="ສັ່ນສ່ຽງຊີ" draggable="false">

      <!-- กระบอก: ชั้นหลัง → ไม้ → ชั้นหน้า -->
      <div v-show="phase === 'ready' || phase === 'shake' || phase === 'climax'" class="tube-box">
        <div class="shadow" />
        <div
          class="tube-wrap"
          :style="phase === 'shake' ? { transform: `rotate(${tilt}deg) translateX(${tilt * 0.15}cqw)` } : {}"
        >
          <img class="layer" :src="tubeBackUrl" alt="" draggable="false">
          <img
            v-for="(s, i) in inSticks"
            :key="i"
            class="in-stick"
            :class="{ lucky: i === LUCKY && phase === 'climax' }"
            :src="stickUrl"
            alt=""
            draggable="false"
            :style="{ ...stickBox(s), transform: stickMove[i] }"
          >
          <div class="mouth-shadow" :style="mouthShadow" />
          <img class="layer front" :src="tubeFrontUrl" alt="ກະບອກສ່ຽງຊີ" draggable="false">
        </div>
      </div>

      <!-- ก้านเลข -->
      <div v-show="phase === 'reveal' || phase === 'done'" class="sticks">
        <div v-for="(_, i) in sticks" :key="i" class="stick" :class="{ up: i < shown, win: locked[i]?.every(Boolean) }">
          <img :src="stickUrl" alt="" draggable="false">
          <div class="digits">
            <span v-for="(d, j) in display[i]" :key="j" :class="{ lock: locked[i]?.[j], roll: !locked[i]?.[j] }">{{ d }}</span>
          </div>
        </div>
      </div>

      <div v-if="burst" class="burst">
        <i
          v-for="(p, k) in sparks"
          :key="k"
          :class="{ gold: p.gold }"
          :style="{ '--x': p.x + 'cqw', '--y': p.y + 'cqw', width: p.s + 'cqw', height: p.s + 'cqw', animationDelay: p.d + 'ms' }"
        />
      </div>
      <div v-if="flash" class="flash" />

      <div v-if="phase === 'done'" class="pill" @click="again">
        <span>ແຕະເພື່ອສັ່ນໃໝ່</span>
      </div>

      <button
        v-if="phase === 'ready'"
        class="main-btn"
        @click="onMainButton"
      >
        ເລີ່ມສັ່ນ
      </button>
    </div>
  </div>
</template>

<style scoped>
.screen {
  position: relative;
  container-type: size;
  display: grid;
  grid-template-columns: minmax(0, 1fr); /* ให้ฉากที่กว้างกว่าจอล้นเท่ากันทั้งสองข้าง */
  place-items: end center;
  overflow: hidden;
  background: #3a1410;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.screen-bg {
  position: absolute;
  inset: -40px;
  background-position: center;
  background-size: cover;
  filter: blur(28px) brightness(0.5);
}
img { -webkit-user-drag: none; }

/* เวที 9:16 — ตำแหน่งทุกอย่างเป็น % ของภาพฉากหลัง */
.stage {
  position: relative;
  /* เต็มความสูง ยอมให้ขอบซ้ายขวาล้นจอได้ แต่ไม่ให้ตัดป้ายชื่อ (กว้าง ~74% ของฉาก) */
  width: min(calc(100cqw / 0.75), calc(100cqh * 1449 / 2576));
  aspect-ratio: 1449 / 2576;
  container-type: inline-size;
  overflow: hidden;
  font-family: 'Kanit', 'Noto Sans Lao', system-ui, sans-serif;
  box-shadow: 0 0 60px rgba(0, 0, 0, 0.5);
}
.stage.climax { animation: quake 0.09s linear infinite; }
@keyframes quake {
  0% { transform: translate(0, 0); }
  25% { transform: translate(-0.6cqw, 0.4cqw); }
  50% { transform: translate(0.6cqw, -0.4cqw); }
  75% { transform: translate(-0.4cqw, -0.6cqw); }
  100% { transform: translate(0.4cqw, 0.6cqw); }
}
.bg, .bg-blur {
  position: absolute;
  inset: 0;
  background-size: 100% 100%;
  background-repeat: no-repeat;
  transition: filter 0.6s ease, opacity 0.6s;
}
.stage.climax .bg { filter: brightness(0.75) saturate(1.2); }
/* เบลอเฉพาะช่วงกลางจอ ให้ป้ายชื่อและปุ่มยังคมชัด */
.bg-blur {
  filter: blur(6px) brightness(0.6);
  opacity: 0;
  -webkit-mask: linear-gradient(transparent 19%, #000 25%, #000 74%, transparent 79%);
  mask: linear-gradient(transparent 19%, #000 25%, #000 74%, transparent 79%);
}
.stage.reveal .bg-blur, .stage.done .bg-blur { opacity: 1; }
.dim {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse at 50% 50%, transparent 30%, rgba(20, 5, 0, 0.55));
  opacity: 0;
  transition: opacity 0.6s;
}
.stage.climax .dim { opacity: 1; }

.title {
  position: absolute;
  left: 13.59%;
  top: 3.38%;
  width: 72.88%;
  filter: drop-shadow(0 1cqw 1.5cqw rgba(0, 0, 0, 0.45));
  pointer-events: none;
}

/* แสงหมุน + วงแสง (ที่ปากกระบอก) */
.rays {
  position: absolute;
  left: 50%;
  top: 47%;
  width: 180cqw;
  height: 180cqw;
  margin: -90cqw 0 0 -90cqw;
  background: repeating-conic-gradient(from 0deg, rgba(255, 222, 130, 0.5) 0 7deg, transparent 7deg 20deg);
  -webkit-mask: radial-gradient(circle, #000 0, transparent 55%);
  mask: radial-gradient(circle, #000 0, transparent 55%);
  opacity: 0;
  animation: spin 10s linear infinite;
  transition: opacity 0.3s;
  pointer-events: none;
}
.stage.climax .rays { opacity: 1; animation-duration: 2.2s; }
.stage.reveal .rays { opacity: 0.85; animation-duration: 5s; }
.stage.done .rays { opacity: 0.4; }
@keyframes spin { to { transform: rotate(360deg); } }
.glow {
  position: absolute;
  left: 50%;
  top: 47%;
  width: 80cqw;
  height: 80cqw;
  margin: -40cqw 0 0 -40cqw;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 238, 170, 0.95), rgba(255, 190, 60, 0.45) 45%, transparent 70%);
  opacity: 0;
  pointer-events: none;
}
.stage.climax .glow { opacity: 1; animation: pulse 0.35s ease-in-out infinite alternate; }
.stage.reveal .glow { opacity: 0.75; transform: scale(1.3); transition: all 0.6s; }
.stage.done .glow { opacity: 0.4; transform: scale(1.3); }
@keyframes pulse { from { transform: scale(1); } to { transform: scale(1.3); } }

/* กระบอกวางบนโต๊ะหินอ่อน: กว้าง 40cqw ก้นอยู่ที่ 78% ของความสูง */
.tube-box {
  position: absolute;
  left: 30%;
  width: 40cqw;
  height: calc(40cqw * 905 / 520);
  bottom: 22%;
}
.tube-wrap { position: absolute; inset: 0; transform-origin: 50% 96%; }
.stage.ready .tube-wrap { animation: idle 3.2s ease-in-out infinite; }
@keyframes idle {
  0%, 100% { transform: rotate(-1deg); }
  50% { transform: rotate(1deg); }
}
.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.layer.front { filter: drop-shadow(0 0.8cqw 1cqw rgba(0, 0, 0, 0.3)); }
.mouth-shadow {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(ellipse 50% 50% at 50% 30%, rgba(40, 0, 0, 0.05) 30%, rgba(40, 0, 0, 0.6) 100%);
  pointer-events: none;
}
.in-stick {
  position: absolute;
  transform-origin: 50% 100%;
  pointer-events: none;
  will-change: transform;
}
.in-stick.lucky { filter: drop-shadow(0 0 1.6cqw rgba(255, 225, 120, 0.95)); }
.shadow {
  position: absolute;
  left: -6%;
  right: -6%;
  bottom: -2.5%;
  height: 7%;
  border-radius: 50%;
  background: radial-gradient(closest-side, rgba(40, 20, 10, 0.5), transparent);
}
.stage.climax .tube-wrap { animation: rumble 1.9s ease-in forwards; }
@keyframes rumble {
  0% { transform: rotate(0) scale(1); }
  10% { transform: rotate(-10deg) scale(1.02); }
  20% { transform: rotate(10deg) scale(1.04); }
  30% { transform: rotate(-12deg) scale(1.06); }
  40% { transform: rotate(12deg) scale(1.08); }
  50% { transform: rotate(-13deg) scale(1.09); }
  60% { transform: rotate(13deg) scale(1.1); }
  70% { transform: rotate(-8deg) scale(1.12); }
  80% { transform: rotate(8deg) scale(1.14); }
  90% { transform: rotate(-3deg) scale(1.16); }
  100% { transform: rotate(0) scale(1.18); }
}

/* ก้านเลข: ใช้ภาพไม้จริง ตัวเลขสลักบนเนื้อไม้ */
.sticks {
  position: absolute;
  left: 14%;
  right: 14%;
  top: 22%;
  height: 54%;
  display: flex;
  justify-content: space-evenly;
  align-items: flex-start;
  overflow: hidden;
}
.stick {
  position: relative;
  width: 9cqw;
  margin-top: 5cqw;
  transform: translateY(110cqw);
  transition: transform 0.6s cubic-bezier(0.2, 1.5, 0.4, 1), filter 0.3s;
  filter: drop-shadow(0 0 2.5cqw rgba(255, 220, 140, 0.55));
}
.stick img { display: block; width: 100%; }
.stick.up { transform: translateY(0); }
.stick.win { filter: drop-shadow(0 0 4cqw rgba(255, 215, 90, 0.95)); }
.digits {
  position: absolute;
  left: 0;
  right: 0;
  top: 21cqw;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6cqw;
}
.digits span {
  font-size: 7.2cqw;
  font-weight: 700;
  line-height: 1;
  color: #5a2e0c;
  text-shadow: 0 0.2cqw 0 rgba(255, 240, 210, 0.6), 0 -0.15cqw 0 rgba(60, 25, 0, 0.35);
}
.digits span.roll { opacity: 0.55; filter: blur(0.15cqw); }
.digits span.lock { animation: lock 0.35s ease-out; }
@keyframes lock {
  0% { transform: scale(2.2); color: #c8141c; }
  100% { transform: scale(1); }
}

/* ประกาย + แวบ */
.burst { position: absolute; left: 50%; top: 45%; pointer-events: none; }
.burst i {
  position: absolute;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 1.5cqw #fff;
  animation: spark 0.9s ease-out both;
}
.burst i.gold { background: #ffd45c; box-shadow: 0 0 2cqw #ffb800; }
@keyframes spark {
  from { transform: translate(0, 0) scale(1.4); opacity: 1; }
  to { transform: translate(var(--x), var(--y)) scale(0); opacity: 0; }
}
.flash {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 45%, #fff, #fff6d0 55%, rgba(255, 240, 190, 0.85));
  animation: flash 0.35s ease-out forwards;
  pointer-events: none;
}
@keyframes flash { from { opacity: 1; } to { opacity: 0; } }

/* ป้ายข้อความ */
.pill {
  position: absolute;
  left: 25%;
  width: 50%;
  top: 57%;
  height: 4.8%;
  display: grid;
  place-items: center;
  border-radius: 99px;
  background: rgba(40, 22, 12, 0.72);
  box-shadow: inset 0 0 0 0.3cqw rgba(224, 176, 74, 0.45);
  color: #ffe9a8;
  font-size: 4.3cqw;
  font-weight: 400;
  white-space: nowrap;
  text-shadow: 0 0.3cqw 0.6cqw rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

/* ปุ่มหลัก: แคปซูลทองแบบเดียวกับ takhian-scratch */
.main-btn {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  isolation: isolate;
  padding: 0.83em 1.55em;
  border: 1px solid transparent;
  border-radius: 99px;
  background: none;
  color: #231509;
  font: 700 clamp(14px, 4.6cqw, 18px) var(--font-body);
  white-space: nowrap;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.main-btn::before, .main-btn::after {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  pointer-events: none;
}
.main-btn::after {
  z-index: -1;
  border: 1px solid #f3d58a;
  background: linear-gradient(180deg, #e8c470, #a8772b);
}
.main-btn::before {
  z-index: -2;
  background: rgb(232 196 112 / 0.55);
  animation: btn-pulse 2s ease-out infinite;
}
@keyframes btn-pulse { to { transform: scale(1.28, 1.79); opacity: 0; } }
.main-btn:active { transform: scale(0.97); }
@media (prefers-reduced-motion: reduce) {
  .stage.climax, .rays, .glow, .tube-wrap, .digits span, .main-btn::before { animation: none !important; }
}
</style>
