import { cryptoUint32, randomInt, type RandomSource } from './rng'

// ready = รอกดปุ่ม, shake = ผู้ใช้กำลังเขย่า, climax = ฉากลุ้น, reveal = ก้านโผล่+เลขหมุน, done = แสดงผล
export type Phase = 'ready' | 'shake' | 'climax' | 'reveal' | 'done'

export interface GameState {
  phase: Phase
  sticks: string[]
}

export const STICK_COUNT = 3

export function initialState(): GameState {
  return { phase: 'ready', sticks: [] }
}

export function startRound(state: GameState): GameState {
  return state.phase === 'ready' || state.phase === 'done' ? { phase: 'shake', sticks: [] } : state
}

export function drawSticks(state: GameState, source: RandomSource = cryptoUint32): GameState {
  if (state.phase !== 'shake') return state
  const sticks = Array.from({ length: STICK_COUNT }, () => String(randomInt(100, source)).padStart(2, '0'))
  return { phase: 'climax', sticks }
}

export function revealRound(state: GameState): GameState {
  return state.phase === 'climax' ? { ...state, phase: 'reveal' } : state
}

export function finishRound(state: GameState): GameState {
  return state.phase === 'reveal' ? { ...state, phase: 'done' } : state
}
