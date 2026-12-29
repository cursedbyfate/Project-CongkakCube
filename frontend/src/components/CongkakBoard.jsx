import { useCallback, useEffect, useRef, useState } from 'react'
import {
  chooseBotMove,
  createInitialBoard,
  simulateMove,
} from '../game/congkakEngine.js'
import { playSound } from '../lib/sound.js'
import WinModal from './WinModal.jsx'

function StoneCubes({ count, color }) {
  const maxVisual = 12
  const shown = Math.min(count, maxVisual)
  return (
    <div className="pit-cubes" aria-hidden="true">
      {Array.from({ length: shown }).map((_, idx) => (
        <span
          key={idx}
          className="mini-cube"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  )
}

export default function CongkakBoard({
  preset,
  presets,
  resumedMatch,
  busy,
  soundOn = true,
  onSelectPresetId,
  onOpenPresets,
  onSaveProgress,
  onRecordFinish,
  onUpdateMatchNote,
  onClearResumed,
  onViewHistory,
}) {
  const initialMode = resumedMatch?.mode || 'bot'
  const initialP1 = resumedMatch?.p1_name || 'Player 1'
  const initialP2 =
    resumedMatch?.p2_name || (initialMode === 'bot' ? 'Bot Cube' : 'Player 2')
  const initialBoard =
    resumedMatch?.board_state && Array.isArray(resumedMatch.board_state.p1Pits)
      ? resumedMatch.board_state
      : createInitialBoard(preset.pit_count, preset.stones_per_pit)

  const [mode, setMode] = useState(initialMode)
  const [p1Name, setP1Name] = useState(initialP1)
  const [p2Name, setP2Name] = useState(initialP2)
  const [board, setBoard] = useState(initialBoard)
  const [movesCount, setMovesCount] = useState(resumedMatch?.moves_count || 0)
  const [activeMatchId, setActiveMatchId] = useState(resumedMatch?.id || null)
  const [savedNote, setSavedNote] = useState(resumedMatch?.note || '')
  const [speed, setSpeed] = useState('normal')
  const [animating, setAnimating] = useState(false)
  const [paused, setPaused] = useState(false)
  const [transitioning, setTransitioning] = useState(true)
  const [turnOverlay, setTurnOverlay] = useState(null)
  const [activeSlot, setActiveSlot] = useState(null)
  const [handCount, setHandCount] = useState(0)
  const [banner, setBanner] = useState({
    text: resumedMatch ? 'Resumed saved match!' : 'Pick a glowing pit on your side to start!',
    tone: 'info',
  })
  const [isShaking, setIsShaking] = useState(false)
  const [winner, setWinner] = useState('in_progress')

  const timerRef = useRef(null)
  const botTimerRef = useRef(null)
  const overlayTimerRef = useRef(null)
  const postMoveTimerRef = useRef(null)
  const shakeTimerRef = useRef(null)
  const finishHandledRef = useRef(false)
  const initialTurnRef = useRef(initialBoard.currentTurn)

  // Track active animation and pending turn transitions so Pause/Resume picks up seamlessly
  const pausedRef = useRef(false)
  const activeMoveRef = useRef(null)
  const pendingPhaseRef = useRef(null)
  const runNextFrameRef = useRef(null)

  // Keep latest values in refs so toggling sound/speed/name never restarts timers
  const modeRef = useRef(mode)
  const p1NameRef = useRef(p1Name)
  const p2NameRef = useRef(p2Name)
  const speedRef = useRef(speed)
  const soundOnRef = useRef(soundOn)

  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  useEffect(() => {
    p1NameRef.current = p1Name
  }, [p1Name])
  useEffect(() => {
    p2NameRef.current = p2Name
  }, [p2Name])
  useEffect(() => {
    speedRef.current = speed
  }, [speed])
  useEffect(() => {
    soundOnRef.current = soundOn
  }, [soundOn])

  const clearTimers = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current)
      botTimerRef.current = null
    }
    if (overlayTimerRef.current) {
      window.clearTimeout(overlayTimerRef.current)
      overlayTimerRef.current = null
    }
    if (postMoveTimerRef.current) {
      window.clearTimeout(postMoveTimerRef.current)
      postMoveTimerRef.current = null
    }
    if (shakeTimerRef.current) {
      window.clearTimeout(shakeTimerRef.current)
      shakeTimerRef.current = null
    }
  }, [])

  const announceTurn = useCallback(
    (
      turnSide,
      { isExtra = false, isStart = false, nextMode, nextP1Name, nextP2Name } = {},
    ) => {
      const activeMode = nextMode ?? modeRef.current
      const name1 = (nextP1Name ?? p1NameRef.current).trim() || 'Player 1'
      const name2 =
        (nextP2Name ?? p2NameRef.current).trim() ||
        (activeMode === 'bot' ? 'Bot Cube' : 'Player 2')
      const duration = speedRef.current === 'fast' ? 750 : 1600

      let title = ''
      let sub = ''
      let tone = turnSide === 'p1' ? 'p1' : 'p2'

      if (isExtra) {
        tone = 'extra'
        title = 'EXTRA TURN!'
        sub =
          turnSide === 'p1'
            ? activeMode === 'bot'
              ? 'You go again!'
              : `${name1} goes again!`
            : `${name2} goes again!`
      } else if (turnSide === 'p1') {
        title = activeMode === 'bot' ? 'YOUR TURN' : `${name1}'S TURN`
        sub = isStart
          ? 'Pick a glowing pit to start'
          : 'Pick a glowing pit on your row'
      } else {
        title = activeMode === 'bot' ? 'BOT TURN' : `${name2}'S TURN`
        sub =
          activeMode === 'bot'
            ? `${name2} is getting ready...`
            : 'Pick a glowing pit on top row'
      }

      pendingPhaseRef.current = {
        type: 'overlay',
        turnSide,
        isExtra,
        isStart,
      }
      setTransitioning(true)
      setTurnOverlay({
        id: Date.now() + Math.random(),
        title,
        sub,
        tone,
        duration,
      })

      if (!isExtra) {
        playSound(turnSide === 'p1' ? 'yourTurn' : 'botTurn', soundOnRef.current)
      }

      if (overlayTimerRef.current) {
        window.clearTimeout(overlayTimerRef.current)
      }
      overlayTimerRef.current = window.setTimeout(() => {
        overlayTimerRef.current = null
        if (pausedRef.current) return
        pendingPhaseRef.current = null
        setTurnOverlay(null)
        setTransitioning(false)
      }, duration)
    },
    [],
  )

  useEffect(() => {
    announceTurn(initialTurnRef.current, { isStart: true })
    return () => {
      clearTimers()
      activeMoveRef.current = null
      pendingPhaseRef.current = null
    }
  }, [announceTurn, clearTimers])

  const triggerShake = useCallback(() => {
    setIsShaking(true)
    if (shakeTimerRef.current) {
      window.clearTimeout(shakeTimerRef.current)
    }
    shakeTimerRef.current = window.setTimeout(() => {
      shakeTimerRef.current = null
      setIsShaking(false)
    }, 420)
  }, [])

  const isSlotActive = (type, value) => {
    if (!activeSlot) return false
    if (type === 'store') {
      return activeSlot.type === 'store' && activeSlot.owner === value
    }
    return activeSlot.type === type && activeSlot.index === value
  }

  const handleFinish = useCallback(
    async (finalBoard, finalWinner, nextMoves) => {
      if (finishHandledRef.current) return
      finishHandledRef.current = true
      activeMoveRef.current = null
      pendingPhaseRef.current = null
      pausedRef.current = false
      setPaused(false)
      setWinner(finalWinner)
      setTransitioning(false)
      setTurnOverlay(null)
      playSound('win', soundOnRef.current)

      const name1 = p1NameRef.current.trim() || 'Player 1'
      const name2 =
        p2NameRef.current.trim() ||
        (modeRef.current === 'bot' ? 'Bot Cube' : 'Player 2')

      const winLabel =
        finalWinner === 'draw'
          ? 'It is a draw!'
          : `${finalWinner === 'p1' ? name1 : name2} wins!`
      setBanner({ text: `Game Over — ${winLabel}`, tone: 'gold' })

      const saved = await onRecordFinish({
        matchId: activeMatchId,
        presetId: preset.id,
        mode: modeRef.current,
        p1Name: name1,
        p2Name: name2,
        p1Score: finalBoard.p1Store,
        p2Score: finalBoard.p2Store,
        winner: finalWinner,
        boardState: finalBoard,
        movesCount: nextMoves,
        note: savedNote,
      })

      if (saved?.id) {
        setActiveMatchId(saved.id)
      }
    },
    [activeMatchId, onRecordFinish, preset.id, savedNote],
  )

  const executeNextFrame = useCallback(() => {
    if (pausedRef.current) return
    const state = activeMoveRef.current
    if (!state) return

    const { result, side, nextMoves } = state
    if (state.cursor >= result.frames.length) {
      activeMoveRef.current = null
      setBoard(result.finalBoard)
      setActiveSlot(null)
      setHandCount(0)
      setMovesCount(nextMoves)
      setAnimating(false)

      if (result.gameOver) {
        handleFinish(result.finalBoard, result.winner, nextMoves)
        return
      }

      const actorName = side === 'p1' ? p1NameRef.current : p2NameRef.current
      const nextSide = result.finalBoard.currentTurn
      const nextName =
        nextSide === 'p1' ? p1NameRef.current : p2NameRef.current
      const currentFast = speedRef.current === 'fast'
      let settlePause = currentFast ? 220 : 650

      if (result.extraTurn) {
        setBanner({
          text: `EXTRA TURN! ${actorName} landed in Home Store!`,
          tone: 'gold',
        })
        if (!state.playedExtraSound) {
          playSound('extraTurn', soundOnRef.current)
        }
        settlePause = currentFast ? 260 : 750
      } else if (result.capturedCount > 0) {
        setBanner({
          text: `CAPTURE! ${actorName} scooped +${result.capturedCount} cubes!`,
          tone: 'capture',
        })
        if (!state.playedCaptureSound) {
          playSound('capture', soundOnRef.current)
        }
        triggerShake()
        settlePause = currentFast ? 350 : 1000
      } else {
        setBanner({ text: `${nextName}'s turn`, tone: 'info' })
      }

      // Pause briefly after move ends, then pop the center turn animation
      setTransitioning(true)
      pendingPhaseRef.current = {
        type: 'postMove',
        nextSide,
        isExtra: result.extraTurn,
      }
      if (postMoveTimerRef.current) {
        window.clearTimeout(postMoveTimerRef.current)
      }
      postMoveTimerRef.current = window.setTimeout(() => {
        postMoveTimerRef.current = null
        if (pausedRef.current) return
        pendingPhaseRef.current = null
        announceTurn(nextSide, { isExtra: result.extraTurn })
      }, settlePause)
      return
    }

    const frame = result.frames[state.cursor]
    setBoard(frame.board)
    setActiveSlot(frame.activeSlot)
    setHandCount(frame.hand)

    const currentFast = speedRef.current === 'fast'
    let frameDelay = currentFast ? 110 : 380

    if (frame.event === 'relay') {
      setBanner({
        text: `Relay pickup! Holding ${frame.hand} cubes...`,
        tone: 'info',
      })
      playSound('click', soundOnRef.current)
      frameDelay = currentFast ? 190 : 580
    } else if (frame.event === 'capture') {
      setBanner({
        text: `TEMBAK! +${frame.capturedCount} cubes captured!`,
        tone: 'capture',
      })
      playSound('capture', soundOnRef.current)
      state.playedCaptureSound = true
      triggerShake()
      frameDelay = currentFast ? 260 : 720
    } else if (frame.event === 'extra_turn') {
      setBanner({ text: 'Home Store hit! Extra Turn!', tone: 'gold' })
      playSound('extraTurn', soundOnRef.current)
      state.playedExtraSound = true
      frameDelay = currentFast ? 210 : 620
    } else if (frame.activeSlot?.type === 'store') {
      playSound('home', soundOnRef.current)
      frameDelay = currentFast ? 130 : 420
    } else if (frame.activeSlot) {
      playSound('drop', soundOnRef.current)
    }

    state.cursor += 1
    timerRef.current = window.setTimeout(() => {
      runNextFrameRef.current?.()
    }, frameDelay)
  }, [announceTurn, handleFinish, triggerShake])

  useEffect(() => {
    runNextFrameRef.current = executeNextFrame
  }, [executeNextFrame])

  const playMove = useCallback(
    (side, pitIndex) => {
      if (
        animating ||
        paused ||
        pausedRef.current ||
        transitioning ||
        turnOverlay ||
        winner !== 'in_progress'
      ) {
        return
      }
      const result = simulateMove(board, side, pitIndex, { recordFrames: true })
      if (!result) return

      const moverName =
        (side === 'p1' ? p1NameRef.current : p2NameRef.current).trim() ||
        (side === 'p1' ? 'Player 1' : modeRef.current === 'bot' ? 'Bot Cube' : 'Player 2')
      setBanner({ text: `${moverName} is sowing cubes...`, tone: 'info' })

      activeMoveRef.current = {
        result,
        side,
        cursor: 0,
        nextMoves: movesCount + 1,
        playedCaptureSound: false,
        playedExtraSound: false,
      }
      setAnimating(true)
      runNextFrameRef.current?.()
    },
    [animating, board, movesCount, paused, transitioning, turnOverlay, winner],
  )

  const togglePause = useCallback(() => {
    if (winner !== 'in_progress') return
    playSound('click', soundOnRef.current)

    if (!pausedRef.current) {
      // Freeze active move, turn popup, and bot timers immediately
      pausedRef.current = true
      setPaused(true)
      clearTimers()
      setIsShaking(false)
      setTurnOverlay(null)
      return
    }

    // Resume from wherever the match was frozen
    pausedRef.current = false
    setPaused(false)

    if (activeMoveRef.current) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        runNextFrameRef.current?.()
      }, 120)
      return
    }

    const pending = pendingPhaseRef.current
    if (pending?.type === 'postMove') {
      const resumeDelay = speedRef.current === 'fast' ? 120 : 250
      postMoveTimerRef.current = window.setTimeout(() => {
        postMoveTimerRef.current = null
        if (pausedRef.current) return
        pendingPhaseRef.current = null
        announceTurn(pending.nextSide, { isExtra: pending.isExtra })
      }, resumeDelay)
      return
    }

    if (pending?.type === 'overlay') {
      pendingPhaseRef.current = null
      announceTurn(pending.turnSide, {
        isExtra: pending.isExtra,
        isStart: pending.isStart,
      })
      return
    }

    setTransitioning(false)
  }, [announceTurn, clearTimers, winner])

  // Keyboard shortcut: press P or Escape to pause/resume
  useEffect(() => {
    function handleKeyDown(e) {
      if (winner !== 'in_progress') return
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        e.preventDefault()
        togglePause()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [togglePause, winner])

  // Bot turn trigger — waits until center BOT TURN popup finishes and game is not paused
  useEffect(() => {
    if (
      mode !== 'bot' ||
      board.currentTurn !== 'p2' ||
      animating ||
      paused ||
      transitioning ||
      turnOverlay ||
      winner !== 'in_progress'
    ) {
      return undefined
    }

    botTimerRef.current = window.setTimeout(
      () => {
        const move = chooseBotMove(board, preset.bot_level)
        if (move !== null) {
          playMove('p2', move)
        }
      },
      speed === 'fast' ? 140 : 320,
    )

    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current)
        botTimerRef.current = null
      }
    }
  }, [
    animating,
    board,
    mode,
    paused,
    playMove,
    preset.bot_level,
    speed,
    transitioning,
    turnOverlay,
    winner,
  ])

  function resetGame(nextMode = mode) {
    playSound('click', soundOnRef.current)
    clearTimers()
    activeMoveRef.current = null
    pendingPhaseRef.current = null
    pausedRef.current = false
    setPaused(false)
    finishHandledRef.current = false
    const nextP2 =
      nextMode === 'bot' ? 'Bot Cube' : p2Name === 'Bot Cube' ? 'Player 2' : p2Name
    setMode(nextMode)
    setP2Name(nextP2)
    modeRef.current = nextMode
    p2NameRef.current = nextP2
    setBoard(createInitialBoard(preset.pit_count, preset.stones_per_pit))
    setMovesCount(0)
    setActiveMatchId(null)
    setSavedNote('')
    setWinner('in_progress')
    setAnimating(false)
    setIsShaking(false)
    setActiveSlot(null)
    setHandCount(0)
    setBanner({ text: 'Fresh tray ready — Player 1 starts!', tone: 'info' })
    onClearResumed()
    announceTurn('p1', { isStart: true, nextMode, nextP2Name: nextP2 })
  }

  async function handleSaveMidGame() {
    if (animating || winner !== 'in_progress') return
    playSound('click', soundOnRef.current)
    const saved = await onSaveProgress({
      matchId: activeMatchId,
      presetId: preset.id,
      mode,
      p1Name: p1Name.trim() || 'Player 1',
      p2Name: p2Name.trim() || (mode === 'bot' ? 'Bot Cube' : 'Player 2'),
      p1Score: board.p1Store,
      p2Score: board.p2Store,
      winner: 'in_progress',
      boardState: board,
      movesCount,
      note: savedNote,
    })

    if (saved?.id) {
      setActiveMatchId(saved.id)
      setBanner({
        text: `Match #${saved.id} saved! Resume anytime from History.`,
        tone: 'gold',
      })
    }
  }

  async function handleModalSaveNote(noteText) {
    if (!activeMatchId) return
    const updated = await onUpdateMatchNote({
      matchId: activeMatchId,
      p1Name: p1Name.trim() || 'Player 1',
      p2Name: p2Name.trim() || (mode === 'bot' ? 'Bot Cube' : 'Player 2'),
      p1Score: board.p1Store,
      p2Score: board.p2Store,
      winner,
      boardState: board,
      movesCount,
      note: noteText,
    })
    if (updated) {
      setSavedNote(updated.note)
    }
  }

  const canP1Click =
    !animating &&
    !paused &&
    !transitioning &&
    !turnOverlay &&
    winner === 'in_progress' &&
    board.currentTurn === 'p1'
  const canP2Click =
    !animating &&
    !paused &&
    !transitioning &&
    !turnOverlay &&
    winner === 'in_progress' &&
    mode === 'pvp' &&
    board.currentTurn === 'p2'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Game Controls Bar */}
      <section className="brick-panel brick-panel--sky">
        <div className="form-grid" style={{ alignItems: 'end' }}>
          <div className="brick-field">
            <label className="brick-label" htmlFor="play-tray-select">
              Brick Tray
            </label>
            <select
              id="play-tray-select"
              className="brick-select"
              value={preset.id}
              onChange={(e) => onSelectPresetId(Number(e.target.value))}
              disabled={animating && !paused}
            >
              {presets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.pit_count} pits • {item.stones_per_pit} cubes)
                </option>
              ))}
            </select>
          </div>

          <div className="brick-field">
            <label className="brick-label" htmlFor="play-mode">
              Mode
            </label>
            <select
              id="play-mode"
              className="brick-select"
              value={mode}
              onChange={(e) => resetGame(e.target.value)}
              disabled={animating && !paused}
            >
              <option value="bot">
                Solo vs {preset.bot_level === 'smart' ? 'Smart Bot' : 'Easy Bot'}
              </option>
              <option value="pvp">2-Player Pass & Play</option>
            </select>
          </div>

          <div className="brick-field">
            <label className="brick-label" htmlFor="play-p1-name">
              Player 1 Name
            </label>
            <input
              id="play-p1-name"
              type="text"
              className="brick-input"
              maxLength={40}
              value={p1Name}
              onChange={(e) => setP1Name(e.target.value)}
              disabled={animating && !paused}
            />
          </div>

          <div className="brick-field">
            <label className="brick-label" htmlFor="play-p2-name">
              {mode === 'bot' ? 'Bot Name' : 'Player 2 Name'}
            </label>
            <input
              id="play-p2-name"
              type="text"
              className="brick-input"
              maxLength={40}
              value={p2Name}
              onChange={(e) => setP2Name(e.target.value)}
              disabled={(animating && !paused) || mode === 'bot'}
            />
          </div>
        </div>

        <div className="row-actions" style={{ marginTop: '14px' }}>
          <button
            type="button"
            className="brick-btn brick-btn--sm brick-btn--grass"
            onClick={() => resetGame(mode)}
            disabled={animating && !paused}
          >
            New Match
          </button>
          <button
            type="button"
            className="brick-btn brick-btn--sm brick-btn--gold"
            onClick={handleSaveMidGame}
            disabled={animating || busy || winner !== 'in_progress'}
          >
            {activeMatchId ? 'Update Save' : 'Save Game'}
          </button>
          <button
            type="button"
            className={`brick-btn brick-btn--sm ${paused ? 'pause-btn--resume' : 'pause-btn--idle'}`}
            onClick={togglePause}
            disabled={winner !== 'in_progress'}
            aria-pressed={paused}
            title="Pause or resume match (P or Esc)"
          >
            {paused ? '▶ Resume' : '⏸ Pause'}
          </button>
          <button
            type="button"
            className={`brick-btn brick-btn--sm ${speed === 'fast' ? 'brick-btn--active' : 'brick-btn--orange'}`}
            onClick={() => {
              playSound('click', soundOnRef.current)
              setSpeed((prev) => (prev === 'normal' ? 'fast' : 'normal'))
            }}
          >
            Speed: {speed === 'fast' ? 'Turbo' : 'Normal'}
          </button>
          <button
            type="button"
            className="brick-btn brick-btn--sm brick-btn--diamond"
            onClick={() => {
              playSound('click', soundOnRef.current)
              onOpenPresets()
            }}
            disabled={animating && !paused}
          >
            Edit Trays
          </button>
        </div>
      </section>

      {/* Live Status Banner */}
      <div
        className={`game-banner game-banner--${banner.tone}`}
        role="status"
        aria-live="polite"
      >
        <span>{banner.text}</span>
        <div className="meta-row">
          {paused && (
            <span className="brick-badge brick-badge--purple">PAUSED</span>
          )}
          {handCount > 0 && (
            <span className="brick-badge brick-badge--gold">In Hand: {handCount}</span>
          )}
          <span className="brick-badge">Moves: {movesCount}</span>
          {activeMatchId && (
            <span className="brick-badge brick-badge--purple">Save #{activeMatchId}</span>
          )}
        </div>
      </div>

      {/* Main Congkak Brick Tray */}
      <section
        className={`congkak-tray ${isShaking ? 'congkak-tray--shake' : ''}`}
        style={{ backgroundColor: preset.board_color }}
        aria-label={`Congkak board using ${preset.name}`}
      >
        {/* Center Turn Animation Popup */}
        {turnOverlay && !paused && (
          <div
            className="turn-overlay"
            style={{ '--turn-dur': `${turnOverlay.duration}ms` }}
            aria-live="polite"
          >
            <div
              key={turnOverlay.id}
              className={`turn-popup turn-popup--${turnOverlay.tone}`}
            >
              <span className="turn-popup__label">{turnOverlay.title}</span>
              <span className="turn-popup__sub">{turnOverlay.sub}</span>
            </div>
          </div>
        )}

        {/* Center Pause Overlay */}
        {paused && winner === 'in_progress' && (
          <div
            className="pause-overlay"
            role="dialog"
            aria-modal="false"
            aria-label="Game paused"
          >
            <div className="pause-popup">
              <span className="pause-popup__label">PAUSED</span>
              <span className="pause-popup__sub">
                {animating
                  ? 'Frozen mid-move — click Resume to keep dropping'
                  : 'Press P, Esc, or Resume to continue'}
              </span>
              <button
                type="button"
                className="brick-btn brick-btn--sm pause-btn--resume"
                onClick={togglePause}
              >
                ▶ Resume Game
              </button>
            </div>
          </div>
        )}

        {/* P2 Home Store (Left) */}
        <div
          className={`home-store ${isSlotActive('store', 'p2') ? 'home-store--active' : ''}`}
          style={{ borderColor: '#1c1917' }}
        >
          <span
            className="store-owner-bar"
            style={{ backgroundColor: preset.p2_color }}
          >
            {p2Name}
          </span>
          <div className="store-count">{board.p2Store}</div>
          <StoneCubes count={board.p2Store} color={preset.p2_color} />
          <span className="store-label">HOME P2</span>
        </div>

        {/* Center Pit Rows */}
        <div className="pits-center">
          <div className="row-caption">
            <span>
              ← {p2Name} Row{' '}
              {board.currentTurn === 'p2' && winner === 'in_progress' ? '(TURN)' : ''}
            </span>
            <span className="brick-badge" style={{ fontSize: '0.7rem' }}>
              {mode === 'bot' ? `${preset.bot_level.toUpperCase()} BOT` : 'PASS & PLAY'}
            </span>
          </div>

          <div
            className="pits-row"
            style={{ gridTemplateColumns: `repeat(${board.pitCount}, minmax(0, 1fr))` }}
          >
            {board.p2Pits.map((count, idx) => {
              const clickable = canP2Click && count > 0
              const active = isSlotActive('p2', idx)
              return (
                <button
                  key={`p2-${idx}`}
                  type="button"
                  onClick={() => playMove('p2', idx)}
                  disabled={!clickable}
                  aria-label={`${p2Name} pit ${idx + 1}, ${count} cubes`}
                  className={`pit-btn ${clickable ? 'pit-btn--ready' : ''} ${active ? 'pit-btn--active' : ''}`}
                >
                  <span className="pit-count">{count}</span>
                  <StoneCubes count={count} color={preset.p2_color} />
                  <span className="pit-index">B{idx + 1}</span>
                </button>
              )
            })}
          </div>

          <div
            className="pits-row"
            style={{ gridTemplateColumns: `repeat(${board.pitCount}, minmax(0, 1fr))` }}
          >
            {board.p1Pits.map((count, idx) => {
              const clickable = canP1Click && count > 0
              const active = isSlotActive('p1', idx)
              return (
                <button
                  key={`p1-${idx}`}
                  type="button"
                  onClick={() => playMove('p1', idx)}
                  disabled={!clickable}
                  aria-label={`${p1Name} pit ${idx + 1}, ${count} cubes`}
                  className={`pit-btn ${clickable ? 'pit-btn--ready' : ''} ${active ? 'pit-btn--active' : ''}`}
                >
                  <span className="pit-count">{count}</span>
                  <StoneCubes count={count} color={preset.p1_color} />
                  <span className="pit-index">A{idx + 1}</span>
                </button>
              )
            })}
          </div>

          <div className="row-caption">
            <span>
              {p1Name} Row{' '}
              {board.currentTurn === 'p1' && winner === 'in_progress'
                ? '(YOUR TURN)'
                : ''}{' '}
              →
            </span>
            <span className="brick-badge brick-badge--gold" style={{ fontSize: '0.7rem' }}>
              Land in Home = Extra Turn • Empty = Capture!
            </span>
          </div>
        </div>

        {/* P1 Home Store (Right) */}
        <div
          className={`home-store ${isSlotActive('store', 'p1') ? 'home-store--active' : ''}`}
          style={{ borderColor: '#1c1917' }}
        >
          <span
            className="store-owner-bar"
            style={{ backgroundColor: preset.p1_color }}
          >
            {p1Name}
          </span>
          <div className="store-count">{board.p1Store}</div>
          <StoneCubes count={board.p1Store} color={preset.p1_color} />
          <span className="store-label">HOME P1</span>
        </div>
      </section>

      {winner !== 'in_progress' && (
        <WinModal
          winner={winner}
          p1Name={p1Name}
          p2Name={p2Name}
          p1Score={board.p1Store}
          p2Score={board.p2Store}
          movesCount={movesCount}
          savedNote={savedNote}
          saving={busy}
          hasSavedMatch={Boolean(activeMatchId)}
          onSaveNote={handleModalSaveNote}
          onRematch={() => resetGame(mode)}
          onViewHistory={onViewHistory}
        />
      )}
    </div>
  )
}