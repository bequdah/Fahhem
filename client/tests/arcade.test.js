import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, stepGame, turnSnake } from '../src/games/arcade.js';

function simulate(game, seconds, input = {}) {
  for (let i = 0; i < seconds * 120; i++) stepGame(game, 1 / 120, input);
}

test('snake eats, grows, rejects reverse and queues only one turn', () => {
  const game = createGame('snake', () => 0);
  game.food = { x: 9, y: 7 };
  turnSnake(game, 'left');
  simulate(game, 0.17);
  assert.equal(game.score, 10);
  assert.equal(game.body.length, 4);
  assert.deepEqual(game.body[0], { x: 9, y: 7 });
  turnSnake(game, 'up');
  turnSnake(game, 'left');
  simulate(game, 0.17);
  assert.deepEqual(game.body[0], { x: 9, y: 6 });
  assert.ok(!game.body.some(p => p.x === game.food.x && p.y === game.food.y));
});

test('snake walls and self collisions end the game', () => {
  const wall = createGame('snake');
  wall.body = [{ x: 23, y: 7 }, { x: 22, y: 7 }];
  simulate(wall, 0.2);
  assert.equal(wall.over, true);
  const body = createGame('snake');
  body.body = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }, { x: 7, y: 5 }];
  body.food = { x: 1, y: 1 };
  simulate(body, 0.2);
  assert.equal(body.over, true);
});

test('snake clears a full board without an infinite food search', () => {
  const game = createGame('snake', () => 0);
  game.body = [{ x: 0, y: 0 }, ...Array.from({ length: 360 }, (_, i) => ({ x: i % 24, y: Math.floor(i / 24) })).filter(p => !(p.y === 0 && (p.x === 0 || p.x === 1)))];
  game.food = { x: 1, y: 0 };
  simulate(game, 0.17);
  assert.equal(game.body.length, 360);
  assert.equal(game.won, true);
  assert.equal(game.food, null);
});

test('space movement stays within bounds and shots hit insects and advance waves', () => {
  const game = createGame('space', () => 0);
  simulate(game, 2, { left: true });
  assert.equal(game.player, 15);
  assert.equal(game.over, false);
  game.player = 240;
  game.enemies = [{ x: 240, y: 200 }];
  game.shots = [{ x: 240, y: 205 }];
  simulate(game, 0.02);
  assert.equal(game.score, 20);
  assert.equal(game.level, 2);
  assert.equal(game.enemies.length, 24);
});

test('space fires on cooldown and loses lives only after invulnerability', () => {
  const game = createGame('space');
  simulate(game, 0.4, { fire: true });
  assert.ok(game.shots.length >= 2);
  game.hostile = [{ x: game.player, y: 273 }, { x: game.player, y: 273 }];
  simulate(game, 0.02);
  assert.equal(game.lives, 2);
  assert.ok(game.invulnerable > 0);
  game.invulnerable = 0;
  game.lives = 1;
  game.hostile = [{ x: game.player, y: 273 }];
  simulate(game, 0.02);
  assert.equal(game.over, true);
});

test('brick game serves, bounces from paddle, breaks bricks, advances levels', () => {
  const game = createGame('brick');
  simulate(game, 0.2, { left: true });
  assert.equal(game.ball.x, game.player);
  simulate(game, 0.03, { fire: true });
  assert.equal(game.serving, false);
  assert.ok(game.ball.vy < 0);
  game.ball = { x: game.player + 20, y: 270, vx: 0, vy: 220 };
  simulate(game, 0.03);
  assert.ok(game.ball.vy < 0 && game.ball.vx > 0);
  game.bricks = [{ x: 200, y: 40, w: 41, h: 17, row: 0 }];
  game.ball = { x: 220, y: 64, vx: 0, vy: -220 };
  simulate(game, 0.03);
  assert.equal(game.score, 10);
  assert.equal(game.level, 2);
  assert.equal(game.serving, true);
});

test('brick game loses a life on a missed ball and ends at zero', () => {
  const game = createGame('brick');
  game.serving = false;
  game.ball = { x: 10, y: 305, vx: 0, vy: 220 };
  simulate(game, 0.03);
  assert.equal(game.lives, 2);
  assert.equal(game.serving, true);
  game.serving = false;
  game.lives = 1;
  game.ball = { x: 10, y: 305, vx: 0, vy: 220 };
  simulate(game, 0.03);
  assert.equal(game.over, true);
});

test('large frame gaps are bounded and ended games no longer update', () => {
  const game = createGame('space');
  stepGame(game, 100, { right: true });
  assert.ok(game.player <= 257);
  game.over = true;
  const x = game.player;
  simulate(game, 1, { right: true });
  assert.equal(game.player, x);
});
