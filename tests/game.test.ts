import { describe, expect, it } from 'vitest'
import { drawSticks, finishRound, initialState, revealRound, startRound } from '../app/utils/game'

describe('game', () => {
  it('เดินครบรอบและเก็บเลขศูนย์นำหน้า', () => {
    const seq = [7, 42, 100]
    const drawn = drawSticks(startRound(initialState()), () => seq.shift()!)
    expect(drawn).toEqual({ phase: 'climax', sticks: ['07', '42', '00'] })
    const done = finishRound(revealRound(drawn))
    expect(done).toEqual({ phase: 'done', sticks: ['07', '42', '00'] })
    expect(startRound(done)).toEqual({ phase: 'shake', sticks: [] })
  })

  it('ข้ามขั้นไม่ได้', () => {
    const s = initialState()
    expect(drawSticks(s)).toBe(s)
    expect(revealRound(s)).toBe(s)
    expect(finishRound(s)).toBe(s)
  })
})
