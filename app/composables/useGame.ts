import { drawSticks, finishRound, initialState, revealRound, startRound, type GameState } from '~/utils/game'

export function useGame() {
  const state = useState<GameState>('siamsee-game', initialState)

  return {
    phase: computed(() => state.value.phase),
    sticks: computed(() => state.value.sticks),
    begin: () => { state.value = startRound(state.value) },
    draw: () => { state.value = drawSticks(state.value) },
    reveal: () => { state.value = revealRound(state.value) },
    finish: () => { state.value = finishRound(state.value) },
  }
}
