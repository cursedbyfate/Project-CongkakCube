const MAX_RELAY_PICKUPS = 35

export function createInitialBoard(pitCount = 7, stonesPerPit = 7) {
  return {
    pitCount,
    stonesPerPit,
    p1Pits: Array(pitCount).fill(stonesPerPit),
    p2Pits: Array(pitCount).fill(stonesPerPit),
    p1Store: 0,
    p2Store: 0,
    currentTurn: 'p1',
  }
}

export function cloneBoard(board) {
  return {
    ...board,
    p1Pits: [...board.p1Pits],
    p2Pits: [...board.p2Pits],
  }
}

export function getSidePits(board, side) {
  return side === 'p1' ? board.p1Pits : board.p2Pits
}

export function getValidMoves(board, side) {
  const pits = getSidePits(board, side)
  const moves = []
  for (let i = 0; i < pits.length; i += 1) {
    if (pits[i] > 0) moves.push(i)
  }
  return moves
}

function getNextSlot(slot, player, pitCount) {
  // Visual layout:
  // Top row (P2):    index 0 (left)  ... index pitCount-1 (right)
  // Bottom row (P1): index 0 (left)  ... index pitCount-1 (right)
  // P2 Store on left, P1 Store on right -> counterclockwise loop!
  if (slot.type === 'p1') {
    if (slot.index < pitCount - 1) {
      return { type: 'p1', index: slot.index + 1 }
    }
    return player === 'p1'
      ? { type: 'store', owner: 'p1' }
      : { type: 'p2', index: pitCount - 1 }
  }

  if (slot.type === 'store' && slot.owner === 'p1') {
    return { type: 'p2', index: pitCount - 1 }
  }

  if (slot.type === 'p2') {
    if (slot.index > 0) {
      return { type: 'p2', index: slot.index - 1 }
    }
    return player === 'p2'
      ? { type: 'store', owner: 'p2' }
      : { type: 'p1', index: 0 }
  }

  // After P2 store -> bottom-left P1 pit
  return { type: 'p1', index: 0 }
}

function dropStone(board, slot) {
  if (slot.type === 'store') {
    if (slot.owner === 'p1') board.p1Store += 1
    else board.p2Store += 1
    return
  }
  if (slot.type === 'p1') {
    board.p1Pits[slot.index] += 1
  } else {
    board.p2Pits[slot.index] += 1
  }
}

function readPit(board, slot) {
  return slot.type === 'p1' ? board.p1Pits[slot.index] : board.p2Pits[slot.index]
}

function clearPit(board, slot) {
  if (slot.type === 'p1') board.p1Pits[slot.index] = 0
  else board.p2Pits[slot.index] = 0
}

function finalizeIfGameOver(board) {
  const p1Remaining = board.p1Pits.reduce((sum, count) => sum + count, 0)
  const p2Remaining = board.p2Pits.reduce((sum, count) => sum + count, 0)

  if (p1Remaining === 0 || p2Remaining === 0) {
    board.p1Store += p1Remaining
    board.p2Store += p2Remaining
    board.p1Pits = Array(board.pitCount).fill(0)
    board.p2Pits = Array(board.pitCount).fill(0)

    let winner = 'draw'
    if (board.p1Store > board.p2Store) winner = 'p1'
    else if (board.p2Store > board.p1Store) winner = 'p2'

    return { gameOver: true, winner }
  }

  return { gameOver: false, winner: 'in_progress' }
}

export function simulateMove(inputBoard, side, pitIndex, { recordFrames = true } = {}) {
  const board = cloneBoard(inputBoard)
  const pits = getSidePits(board, side)
  if (pitIndex < 0 || pitIndex >= board.pitCount || pits[pitIndex] <= 0) {
    return null
  }

  const frames = []
  let slot = { type: side, index: pitIndex }
  let hand = readPit(board, slot)
  clearPit(board, slot)

  if (recordFrames) {
    frames.push({
      board: cloneBoard(board),
      activeSlot: { ...slot },
      hand,
      event: 'pickup',
      capturedCount: 0,
    })
  }

  let extraTurn = false
  let capturedCount = 0
  let relayCount = 0
  let outcome = 'end_turn'

  while (hand > 0) {
    slot = getNextSlot(slot, side, board.pitCount)
    dropStone(board, slot)
    hand -= 1

    if (recordFrames) {
      frames.push({
        board: cloneBoard(board),
        activeSlot: { ...slot },
        hand,
        event: 'drop',
        capturedCount: 0,
      })
    }

    if (hand === 0) {
      // Last cube landed in player's own Home Store -> Extra turn!
      if (slot.type === 'store' && slot.owner === side) {
        extraTurn = true
        outcome = 'extra_turn'
        if (recordFrames) {
          frames.push({
            board: cloneBoard(board),
            activeSlot: { ...slot },
            hand: 0,
            event: 'extra_turn',
            capturedCount: 0,
          })
        }
        break
      }

      // Last cube landed in a pit
      const countHere = readPit(board, slot)
      if (countHere > 1 && relayCount < MAX_RELAY_PICKUPS) {
        // Relay sowing (Jalan Lagi)
        relayCount += 1
        hand = countHere
        clearPit(board, slot)
        if (recordFrames) {
          frames.push({
            board: cloneBoard(board),
            activeSlot: { ...slot },
            hand,
            event: 'relay',
            capturedCount: 0,
          })
        }
      } else if (countHere === 1 && slot.type === side) {
        // Capture (Tembak): own empty pit + opposite pit has cubes
        const oppSide = side === 'p1' ? 'p2' : 'p1'
        const oppSlot = { type: oppSide, index: slot.index }
        const oppCount = readPit(board, oppSlot)
        if (oppCount > 0) {
          capturedCount = oppCount + 1
          clearPit(board, slot)
          clearPit(board, oppSlot)
          if (side === 'p1') board.p1Store += capturedCount
          else board.p2Store += capturedCount
          outcome = 'capture'
          if (recordFrames) {
            frames.push({
              board: cloneBoard(board),
              activeSlot: { type: 'store', owner: side },
              hand: 0,
              event: 'capture',
              capturedCount,
            })
          }
        }
        break
      } else {
        break
      }
    }
  }

  const endStatus = finalizeIfGameOver(board)
  if (!endStatus.gameOver) {
    board.currentTurn = extraTurn ? side : side === 'p1' ? 'p2' : 'p1'
  }

  return {
    finalBoard: board,
    frames,
    extraTurn: !endStatus.gameOver && extraTurn,
    capturedCount,
    relayCount,
    outcome: endStatus.gameOver ? 'game_over' : outcome,
    gameOver: endStatus.gameOver,
    winner: endStatus.winner,
  }
}

export function chooseBotMove(board, level = 'smart') {
  const validMoves = getValidMoves(board, 'p2')
  if (validMoves.length === 0) return null

  if (level === 'easy') {
    const idx = Math.floor(Math.random() * validMoves.length)
    return validMoves[idx]
  }

  // Smart bot evaluates extra turns, captures, and net store gain
  let bestMove = validMoves[0]
  let bestScore = -Infinity

  for (const move of validMoves) {
    const result = simulateMove(board, 'p2', move, { recordFrames: false })
    if (!result) continue

    const storeGain = result.finalBoard.p2Store - board.p2Store
    let score = storeGain * 4

    if (result.gameOver) {
      if (result.winner === 'p2') score += 500
      else if (result.winner === 'draw') score += 100
      else score -= 300
    } else {
      if (result.extraTurn) score += 35
      if (result.capturedCount > 0) score += result.capturedCount * 6
      // Small bonus for keeping cubes on the bot side
      const botSideLeft = result.finalBoard.p2Pits.reduce((sum, c) => sum + c, 0)
      score += botSideLeft * 0.2
    }

    // Tiny jitter to avoid repeating the exact same pattern every game
    score += Math.random() * 0.5

    if (score > bestScore) {
      bestScore = score
      bestMove = move
    }
  }

  return bestMove
}

export function evaluateBoardWinner(board) {
  const p1Remaining = board.p1Pits.reduce((sum, count) => sum + count, 0)
  const p2Remaining = board.p2Pits.reduce((sum, count) => sum + count, 0)
  if (p1Remaining === 0 || p2Remaining === 0) {
    const p1Total = board.p1Store + p1Remaining
    const p2Total = board.p2Store + p2Remaining
    if (p1Total > p2Total) return 'p1'
    if (p2Total > p1Total) return 'p2'
    return 'draw'
  }
  return 'in_progress'
}