// Original, local-only arcade games. Coordinates are logical canvas pixels.
export const WIDTH = 480;
export const HEIGHT = 300;
export const GAMES = [
  { id: 'snake', name: 'Snake', description: 'Collect food and grow without hitting a wall.', instructions: 'Arrow keys / WASD or swipe. Avoid walls and your own tail.' },
  { id: 'space', name: 'Space Defender', description: 'Defend your ship against waves of space insects.', instructions: 'Left / right or drag. Hold Space or Fire to shoot.' },
  { id: 'brick', name: 'Brick Breaker', description: 'Keep the ball in play and clear the blocks.', instructions: 'Left / right or drag. Press Space or Launch to serve.' },
];

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const same = (a, b) => a.x === b.x && a.y === b.y;
const directions = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

function foodFor(body, random) {
  const empty = [];
  for (let y = 0; y < 15; y++) for (let x = 0; x < 24; x++) {
    if (!body.some(p => p.x === x && p.y === y)) empty.push({ x, y });
  }
  return empty[Math.floor(random() * empty.length)] || null;
}

function swarm() {
  return Array.from({ length: 24 }, (_, i) => ({ x: 96 + (i % 8) * 40, y: 32 + Math.floor(i / 8) * 31 }));
}

function bricks() {
  return Array.from({ length: 40 }, (_, i) => ({ x: 17 + (i % 10) * 45, y: 20 + Math.floor(i / 10) * 22, w: 41, h: 17, row: Math.floor(i / 10) }));
}

function serve(game) {
  game.ball = { x: game.player, y: 267, vx: 0, vy: 0 };
  game.serving = true;
}

export function createGame(id, random = Math.random) {
  const base = { id, score: 0, level: 1, over: false, random };
  if (id === 'snake') {
    const body = [{ x: 8, y: 7 }, { x: 7, y: 7 }, { x: 6, y: 7 }];
    return { ...base, body, direction: directions.right, next: directions.right, food: foodFor(body, random), elapsed: 0 };
  }
  if (id === 'space') return { ...base, lives: 3, player: WIDTH / 2, enemies: swarm(), direction: 1, shots: [], hostile: [], cooldown: 0, enemyCooldown: 1.5, invulnerable: 0 };
  if (id === 'brick') {
    const game = { ...base, lives: 3, player: WIDTH / 2, bricks: bricks() };
    serve(game);
    return game;
  }
  throw new Error('Unknown arcade game');
}

export function turnSnake(game, direction) {
  const next = directions[direction];
  if (game.id !== 'snake' || !next || game.over) return;
  // At most one turn per tick: rapidly queued keys cannot reverse into the tail.
  if (game.next !== game.direction) return;
  if (next.x !== -game.direction.x || next.y !== -game.direction.y) game.next = next;
}

function snakeStep(game, dt) {
  game.elapsed += dt;
  const interval = Math.max(0.065, 0.16 - game.score / 1500);
  if (game.elapsed < interval) return;
  game.elapsed -= interval;
  game.direction = game.next;
  const head = { x: game.body[0].x + game.direction.x, y: game.body[0].y + game.direction.y };
  const eat = game.food && same(head, game.food);
  const occupied = eat ? game.body : game.body.slice(0, -1);
  if (head.x < 0 || head.x >= 24 || head.y < 0 || head.y >= 15 || occupied.some(p => same(p, head))) {
    game.over = true;
    return;
  }
  game.body.unshift(head);
  if (eat) {
    game.score += 10;
    game.level = 1 + Math.floor(game.score / 50);
    game.food = foodFor(game.body, game.random);
    if (!game.food) { game.over = true; game.won = true; }
  } else game.body.pop();
}

function movePlayer(game, dt, input, halfWidth, speed) {
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dx) game.player = clamp(game.player + dx * speed * dt, halfWidth, WIDTH - halfWidth);
  else if (Number.isFinite(input.target)) {
    const distance = input.target - game.player;
    game.player = clamp(game.player + clamp(distance, -speed * dt, speed * dt), halfWidth, WIDTH - halfWidth);
  }
}

function spaceStep(game, dt, input) {
  movePlayer(game, dt, input, 15, 330);
  game.cooldown -= dt;
  game.invulnerable = Math.max(0, game.invulnerable - dt);
  if (input.fire && game.cooldown <= 0) {
    game.shots.push({ x: game.player, y: 260 });
    game.cooldown = 0.18;
  }
  const move = game.direction * (25 + game.level * 8 + (24 - game.enemies.length) * 1.4) * dt;
  if (game.enemies.some(e => e.x + move < 14 || e.x + move > WIDTH - 14)) {
    game.direction *= -1;
    game.enemies.forEach(e => { e.y += 13; });
  } else game.enemies.forEach(e => { e.x += move; });
  game.enemyCooldown -= dt;
  if (game.enemyCooldown <= 0 && game.enemies.length) {
    const enemy = game.enemies[Math.floor(game.random() * game.enemies.length)];
    game.hostile.push({ x: enemy.x, y: enemy.y + 8 });
    game.enemyCooldown = Math.max(0.45, 1.5 - game.level * 0.1);
  }
  for (const shot of game.shots) {
    shot.y -= 410 * dt;
    const hit = game.enemies.findIndex(e => Math.abs(e.x - shot.x) < 13 && Math.abs(e.y - shot.y) < 12);
    if (hit >= 0) {
      game.enemies.splice(hit, 1);
      shot.y = -10;
      game.score += 20;
    }
  }
  game.shots = game.shots.filter(s => s.y > 0);
  for (const shot of game.hostile) {
    shot.y += (125 + game.level * 12) * dt;
    if (game.invulnerable === 0 && Math.abs(shot.x - game.player) < 15 && Math.abs(shot.y - 274) < 13) {
      game.lives--;
      game.invulnerable = 1.2;
      shot.y = HEIGHT + 1;
      if (game.lives === 0) game.over = true;
    }
  }
  game.hostile = game.hostile.filter(s => s.y < HEIGHT);
  if (game.enemies.some(e => e.y >= 255)) game.over = true;
  if (!game.enemies.length && !game.over) {
    game.level++;
    game.enemies = swarm();
    game.shots = [];
    game.hostile = [];
  }
}

function brickStep(game, dt, input) {
  movePlayer(game, dt, input, 43, 410);
  const ball = game.ball, radius = 6;
  if (game.serving) {
    ball.x = game.player;
    if (!input.fire) return;
    game.serving = false;
    ball.vx = 115;
    ball.vy = -195 - game.level * 12;
  }
  const oldX = ball.x, oldY = ball.y;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.x <= radius || ball.x >= WIDTH - radius) {
    ball.x = clamp(ball.x, radius, WIDTH - radius);
    ball.vx *= -1;
  }
  if (ball.y < radius) { ball.y = radius; ball.vy = Math.abs(ball.vy); }
  if (ball.vy > 0 && oldY + radius <= 277 && ball.y + radius >= 277 && Math.abs(ball.x - game.player) <= 43 + radius) {
    const offset = clamp((ball.x - game.player) / 43, -1, 1);
    const speed = Math.min(390, Math.hypot(ball.vx, ball.vy) + 5);
    const angle = offset * Math.PI / 3;
    ball.vx = speed * Math.sin(angle);
    ball.vy = -speed * Math.cos(angle);
    ball.y = 277 - radius;
  }
  const hit = game.bricks.findIndex(b => ball.x + radius >= b.x && ball.x - radius <= b.x + b.w && ball.y + radius >= b.y && ball.y - radius <= b.y + b.h);
  if (hit >= 0) {
    const brick = game.bricks[hit];
    if (oldX + radius <= brick.x || oldX - radius >= brick.x + brick.w) {
      ball.x = oldX;
      ball.vx *= -1;
    } else {
      ball.y = oldY;
      ball.vy *= -1;
    }
    game.bricks.splice(hit, 1);
    game.score += 10;
    if (!game.bricks.length) {
      game.level++;
      game.bricks = bricks();
      serve(game);
      return;
    }
  }
  if (ball.y - radius > HEIGHT) {
    game.lives--;
    if (!game.lives) game.over = true;
    else serve(game);
  }
}

export function stepGame(game, seconds, input = {}) {
  if (game.over || !Number.isFinite(seconds) || seconds <= 0) return;
  // Small, bounded simulation steps keep fast balls/projectiles from tunneling.
  let remaining = Math.min(seconds, 0.05);
  while (remaining > 0 && !game.over) {
    const dt = Math.min(remaining, 1 / 120);
    if (game.id === 'snake') snakeStep(game, dt);
    else if (game.id === 'space') spaceStep(game, dt, input);
    else brickStep(game, dt, input);
    remaining -= dt;
  }
}

function rect(ctx, x, y, w, h, color, radius = 3) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGame(ctx, game) {
  ctx.fillStyle = '#0b1324';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (game.id === 'snake') {
    ctx.strokeStyle = '#1a263b';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let x = 20; x < WIDTH; x += 20) { ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); }
    for (let y = 20; y < HEIGHT; y += 20) { ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); }
    ctx.stroke();
    if (game.food) circle(ctx, game.food.x * 20 + 10, game.food.y * 20 + 10, 7, '#ee629d');
    game.body.forEach((p, i) => rect(ctx, p.x * 20 + 1, p.y * 20 + 1, 18, 18, i ? '#4aa98d' : '#91e2bb', 4));
    const head = game.body[0], d = game.direction;
    circle(ctx, head.x * 20 + 10 + d.x * 5 - d.y * 4, head.y * 20 + 10 + d.y * 5 + d.x * 4, 1.7, '#0b1324');
    circle(ctx, head.x * 20 + 10 + d.x * 5 + d.y * 4, head.y * 20 + 10 + d.y * 5 - d.x * 4, 1.7, '#0b1324');
  } else if (game.id === 'space') {
    for (let i = 0; i < 28; i++) circle(ctx, (i * 137 + 23) % WIDTH, (i * 73 + 19) % HEIGHT, i % 5 ? .7 : 1.4, '#32445d');
    for (const e of game.enemies) {
      ctx.strokeStyle = '#e383ae';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(e.x + side * 5, e.y - 3); ctx.lineTo(e.x + side * 12, e.y - 8);
        ctx.moveTo(e.x + side * 5, e.y + 2); ctx.lineTo(e.x + side * 13, e.y + 5);
        ctx.moveTo(e.x + side * 4, e.y + 5); ctx.lineTo(e.x + side * 10, e.y + 10);
      }
      ctx.stroke();
      rect(ctx, e.x - 8, e.y - 7, 16, 15, '#cf5993', 5);
      circle(ctx, e.x - 3, e.y - 2, 1.6, '#f7d3e5');
      circle(ctx, e.x + 3, e.y - 2, 1.6, '#f7d3e5');
    }
    for (const s of game.shots) rect(ctx, s.x - 2, s.y - 6, 4, 10, '#f3d48f', 2);
    for (const s of game.hostile) circle(ctx, s.x, s.y, 3, '#ee629d');
    if (!game.invulnerable || Math.floor(game.invulnerable * 10) % 2 === 0) {
      ctx.fillStyle = '#9ec5ee';
      ctx.beginPath();
      ctx.moveTo(game.player, 258); ctx.lineTo(game.player + 16, 285);
      ctx.lineTo(game.player, 279); ctx.lineTo(game.player - 16, 285); ctx.closePath(); ctx.fill();
      rect(ctx, game.player - 3, 270, 6, 10, '#516f9e', 2);
    }
  } else {
    const colors = ['#d26098', '#a775be', '#80a7d5', '#5e9ca5'];
    for (const b of game.bricks) rect(ctx, b.x, b.y, b.w, b.h, colors[b.row]);
    rect(ctx, game.player - 43, 277, 86, 9, '#a6c9ed', 4);
    circle(ctx, game.ball.x, game.ball.y, 6, '#f1f3fb');
  }
}
