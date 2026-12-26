import { useEffect, useRef, useState } from 'react';
import { createGame, drawGame, GAMES, HEIGHT, stepGame, turnSnake, WIDTH } from '../games/arcade';
import './WaitingArcade.css';

const keyMap = { ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ' ': 'fire' };
const keyAction = key => keyMap[key] || keyMap[key.toLowerCase()];
const snapshot = game => ({ score: game.score, lives: game.lives, level: game.level, over: game.over, won: game.won, serving: game.serving });

function GamePreview({ id }) {
  const canvas = useRef(null);
  useEffect(() => { drawGame(canvas.current.getContext('2d'), createGame(id, () => 0.65)); }, [id]);
  return <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" />;
}

function GameBoard({ gameInfo, onBack }) {
  const game = useRef(null);
  if (!game.current) game.current = createGame(gameInfo.id);
  const [hud, setHud] = useState(() => snapshot(game.current));
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const canvas = useRef(null);
  const input = useRef({});
  const swipe = useRef(null);

  function clearInput() {
    input.current = {};
    swipe.current = null;
  }

  function toggle() {
    if (game.current.over) {
      game.current = createGame(gameInfo.id);
      setHud(snapshot(game.current));
    }
    clearInput();
    setStarted(true);
    setRunning(old => !old || game.current.over);
    canvas.current?.focus({ preventScroll: true });
  }

  function reset() {
    game.current = createGame(gameInfo.id);
    clearInput();
    setHud(snapshot(game.current));
    setStarted(true);
    setRunning(true);
    canvas.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    drawGame(canvas.current.getContext('2d'), game.current);
    canvas.current.focus({ preventScroll: true });
    const pause = () => { clearInput(); setRunning(false); };
    window.addEventListener('blur', pause);
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      clearInput();
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);

  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    drawGame(ctx, game.current);
    if (!running) return;
    let id, previous = null, lastHud = snapshot(game.current);
    function frame(time) {
      if (previous !== null) {
        const controls = { ...input.current, fire: input.current.fire || input.current.fireQueued };
        stepGame(game.current, (time - previous) / 1000, controls);
        input.current.fireQueued = false;
      }
      previous = time;
      drawGame(ctx, game.current);
      const next = snapshot(game.current);
      if (Object.keys(next).some(key => next[key] !== lastHud[key])) {
        lastHud = next;
        setHud(next);
      }
      if (game.current.over) { clearInput(); setRunning(false); }
      else id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [running]);

  function press(action) {
    if (!running || game.current.over) return;
    if (gameInfo.id === 'snake') turnSnake(game.current, action);
    else {
      delete input.current.target;
      input.current[action] = true;
      if (action === 'fire') input.current.fireQueued = true;
    }
  }

  function release(action) { input.current[action] = false; }
  function keyDown(event) {
    if (event.key === 'p' || event.key === 'P') { event.preventDefault(); if (!event.repeat) toggle(); return; }
    const action = keyAction(event.key);
    if (!action) return;
    event.preventDefault();
    if (!running && !game.current.over && !event.repeat) {
      setStarted(true);
      setRunning(true);
      if (gameInfo.id === 'snake') turnSnake(game.current, action);
      else {
        input.current[action] = true;
        if (action === 'fire') input.current.fireQueued = true;
      }
    } else press(action);
  }
  function keyUp(event) {
    const action = keyAction(event.key);
    if (action) { event.preventDefault(); release(action); }
  }

  function point(event) {
    const bounds = canvas.current.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * WIDTH / bounds.width, y: (event.clientY - bounds.top) * HEIGHT / bounds.height };
  }
  function pointerDown(event) {
    if (!running || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event);
    if (gameInfo.id === 'snake') swipe.current = p;
    else {
      input.current.target = p.x;
      if (gameInfo.id === 'space') { input.current.fire = true; input.current.fireQueued = true; }
    }
  }
  function pointerMove(event) {
    if (!running || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const p = point(event);
    if (gameInfo.id === 'snake' && swipe.current) {
      const dx = p.x - swipe.current.x, dy = p.y - swipe.current.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 23) {
        turnSnake(game.current, Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up');
        swipe.current = p;
      }
    } else if (gameInfo.id !== 'snake') input.current.target = p.x;
  }
  function pointerEnd() {
    swipe.current = null;
    delete input.current.target;
    if (gameInfo.id === 'space') release('fire');
  }

  const controls = gameInfo.id === 'snake'
    ? [['left', '←', 'Move left'], ['up', '↑', 'Move up'], ['down', '↓', 'Move down'], ['right', '→', 'Move right']]
    : [['left', '←', 'Move left'], ['fire', gameInfo.id === 'space' ? 'Fire' : 'Launch', gameInfo.id === 'space' ? 'Fire' : 'Launch ball'], ['right', '→', 'Move right']];

  return (
    <div className="arcade-board">
      <div className="arcade-toolbar">
        <button type="button" className="arcade-back" onClick={onBack}>← All games</button>
        <h3>{gameInfo.name}</h3>
        <div className="arcade-toolbar-actions">
          <button type="button" className="arcade-small" onClick={toggle}>{hud.over ? 'Play again' : running ? 'Pause' : started ? 'Resume' : 'Play'}</button>
          <button type="button" className="arcade-small" onClick={reset}>Restart</button>
        </div>
      </div>
      <div className="arcade-hud"><span>Score <strong>{hud.score}</strong></span><span>Level <strong>{hud.level}</strong></span>{hud.lives !== undefined && <span>Lives <strong>{hud.lives}</strong></span>}</div>
      <div className="arcade-screen">
        <canvas ref={canvas} width={WIDTH} height={HEIGHT} tabIndex={0} aria-label={`${gameInfo.name} playfield. ${gameInfo.instructions}`} onKeyDown={keyDown} onKeyUp={keyUp} onBlur={clearInput} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd} />
        {!running && <div className="arcade-overlay">
          <p>{hud.over ? hud.won ? 'Board cleared!' : 'Game over' : started ? 'Paused' : gameInfo.name}</p>
          {hud.over && <span>Final score: {hud.score}</span>}
          <button type="button" className="exam-primary" onClick={hud.over ? reset : toggle}>{hud.over ? 'Play again' : started ? 'Resume' : 'Play'}</button>
        </div>}
        {running && hud.serving && <span className="arcade-serve">Press Space or Launch</span>}
      </div>
      <div className="arcade-controls" aria-label="Game controls">
        {controls.map(([action, label, ariaLabel]) => <button type="button" key={action} disabled={!running} aria-label={ariaLabel}
          onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); press(action); }}
          onPointerUp={() => release(action)} onPointerCancel={() => release(action)} onLostPointerCapture={() => release(action)}
          onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); press(action); } }}
          onKeyUp={event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); release(action); } }}
          onBlur={() => release(action)}>{label}</button>)}
      </div>
      <p className="arcade-instructions">{gameInfo.instructions} Press P to pause.</p>
    </div>
  );
}

export default function WaitingArcade({ ready }) {
  const [selected, setSelected] = useState(null);
  const gameInfo = GAMES.find(g => g.id === selected);
  return (
    <section className="waiting-arcade" aria-label="Waiting games">
      {!gameInfo && <div className="arcade-heading"><div><h2>Take a break</h2><p className="exam-muted">{ready ? 'Your exam is ready. Finish your round or start now.' : 'Choose a game while your exam is being prepared.'}</p></div></div>}
      {gameInfo ? <GameBoard key={selected} gameInfo={gameInfo} onBack={() => setSelected(null)} /> :
        <div className="arcade-game-list">
          {GAMES.map(game => <button type="button" className="arcade-card" key={game.id} onClick={() => setSelected(game.id)}>
            <GamePreview id={game.id} />
            <span className="arcade-card-copy"><strong>{game.name}</strong><small>{game.description}</small><span className="arcade-play-label">Play →</span></span>
          </button>)}
        </div>}
    </section>
  );
}
