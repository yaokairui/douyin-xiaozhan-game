// World coordinates, independent of CSS pixels and device pixel ratio.
(() => {
  const SIDE = 144,
    R = 46,
    STRAIGHT = 2 * (SIDE - R);
  const TURN = (Math.PI * R) / 2,
    QUARTER = STRAIGHT + TURN;
  const length = QUARTER * 4;
  const cells = Array.from({ length: 9 }, (_, i) => ({
    x: ((i % 3) - 1) * 68,
    y: (Math.floor(i / 3) - 1) * 68,
  }));

  // Start and finish at the knight. Arc length gives constant speed through turns.
  function point(distance) {
    const d = (distance + STRAIGHT / 2) % length;
    const q = Math.floor(d / QUARTER);
    const u = d - q * QUARTER;
    const a = (u - STRAIGHT) / R;
    const x = u < STRAIGHT ? u - STRAIGHT / 2 : STRAIGHT / 2 + R * Math.sin(a);
    const y = u < STRAIGHT ? -SIDE : -STRAIGHT / 2 - R * Math.cos(a);
    return [
      { x, y },
      { x: -y, y: x },
      { x: -x, y: -y },
      { x: y, y: -x },
    ][q];
  }

  // HP, distance/s, ordinary count, spawn interval, coins per ordinary kill.
  const waves = [
    [2, 72, 4, 1.55, 5],
    [3, 78, 5, 1.45, 5],
    [4, 84, 6, 1.35, 6],
    [22, 90, 7, 1.22, 7],
    [22, 96, 8, 1.14, 8],
    [24, 102, 9, 1.06, 9],
    [44, 110, 10, 0.94, 10],
    [56, 118, 11, 0.87, 11],
    [68, 126, 12, 0.8, 12],
    [66, 128, 10, 0.86, 14],
  ];
  const prices = [50, 100, 200, 400];
  const blades = [
    null,
    [1, 149, 0.65],
    [2, 152, 0.45],
    [4, 155, 0.39],
    [8, 158, 0.33],
    [16, 161, 0.28],
    [32, 164, 0.23],
    [6, 360, 0.46],
  ].map((b) => b && { damage: b[0], radius: b[1], period: b[2] });
  const LOCK = -1,
    CHEST = -2,
    THUNDER = 7;
  function start() {
    return {
      slots: [LOCK, 0, LOCK, 0, 1, 0, LOCK, 0, LOCK],
      cooldown: Array(9).fill(0),
      hp: 3,
      gold: 0,
      bought: 0,
      wave: 1,
      elapsed: 0,
      nextBox: 4,
      nextSpawn: 0,
      sent: 0,
      serial: 0,
      enemies: [],
      highest: 0,
      thunder: false,
      end: '',
    };
  }
  function resumable(g) {
    if (!g || g.end !== '' || !Number.isInteger(g.wave) || !waves[g.wave - 1]) return false;
    const validSlots =
      Array.isArray(g.slots) &&
      g.slots.length === 9 &&
      g.slots.every((n) => Number.isInteger(n) && n >= CHEST && n <= THUNDER);
    return (
      validSlots &&
      g.bought === 4 - g.slots.filter((n) => n === LOCK).length &&
      Array.isArray(g.cooldown) &&
      g.cooldown.length === 9 &&
      g.cooldown.every(Number.isFinite) &&
      [g.elapsed, g.hp, g.gold, g.sent, g.serial, g.nextBox, g.nextSpawn, g.highest].every(
        Number.isFinite,
      ) &&
      g.hp > 0 &&
      g.hp <= 3 &&
      g.sent >= 0 &&
      g.sent <= waves[g.wave - 1][2] + Number(g.wave === 10) &&
      Array.isArray(g.enemies) &&
      g.enemies.every((e) => e && [e.d, e.hp, e.max, e.id].every(Number.isFinite))
    );
  }
  function open(g, i, emit) {
    if (g.end || g.slots[i] !== CHEST) return;
    const r = Math.random();
    const level = r < 0.8 ? 1 : r < 0.95 ? 2 : THUNDER;
    if (level === THUNDER) g.thunder = true;
    g.slots[i] = level;
    emit('open', cells[i], { level });
  }
  function unlock(g, i, emit) {
    if (g.end || g.slots[i] !== LOCK) return;
    const cost = prices[g.bought];
    if (g.gold < cost) return emit('short', cells[i]);
    g.gold -= cost;
    g.bought++;
    g.slots[i] = 0;
    emit('unlock', cells[i]);
  }
  function drop(g, i, j, emit) {
    const a = g.slots[i],
      b = g.slots[j];
    if (g.end || i === j || !(a > 0) || !(b >= 0)) return;
    if (a === b && a < 6) {
      g.slots[j] = a + 1;
      g.slots[i] = 0;
      g.cooldown[i] = g.cooldown[j] = 0;
      g.highest = Math.max(g.highest, a + 1);
      emit('merge', cells[j], { level: a + 1 });
    } else {
      [g.slots[i], g.slots[j]] = [b, a];
      [g.cooldown[i], g.cooldown[j]] = [g.cooldown[j], g.cooldown[i]];
      emit('move', cells[j]);
    }
  }
  function tick(g, dt, emit) {
    if (g.end) return;
    const [hp, speed, count, interval, gold] = waves[g.wave - 1];
    const total = count + Number(g.wave === 10);
    g.elapsed += dt;
    g.nextBox -= dt;
    if (g.nextBox <= 0) {
      const empty = [],
        boxes = g.slots.filter((n) => n === CHEST).length;
      g.slots.forEach((v, i) => {
        if (!v) empty.push(i);
      });
      if (boxes < 2 && empty.length) {
        const i = empty[Math.floor(Math.random() * empty.length)];
        g.slots[i] = CHEST;
        emit('appear', cells[i]);
      }
      g.nextBox = 4 + Math.random() * 3;
    }
    g.nextSpawn -= dt;
    if (g.sent < total && g.nextSpawn <= 0) {
      const elite = g.sent === count;
      const max = hp * (elite ? 10 : 1);
      g.enemies.push({ id: ++g.serial, d: 0, hp: max, max, elite, ...point(0) });
      g.sent++;
      g.nextSpawn += interval;
    }
    for (const e of g.enemies) {
      e.d += (e.elite ? 60 : speed) * dt;
      Object.assign(e, point(e.d));
      if (e.d >= length) {
        e.hp = 0;
        g.hp--;
        emit('bite', point(0));
        if (!g.hp) {
          g.end = 'lost';
          return;
        }
      }
    }
    g.slots.forEach((level, i) => {
      if (level <= 0) return;
      g.cooldown[i] -= dt;
      if (g.cooldown[i] > 0) return;
      const b = blades[level],
        p = cells[i];
      const e = g.enemies.find((m) => m.hp > 0 && (m.x - p.x) ** 2 + (m.y - p.y) ** 2 <= b.radius ** 2);
      if (!e) return;
      g.cooldown[i] = b.period;
      e.hp -= b.damage;
      emit('hit', e, { from: p, level, id: e.id });
      if (e.hp <= 0) {
        g.gold += gold * (e.elite ? 10 : 1);
        emit('kill', e, { elite: e.elite });
      }
    });
    g.enemies = g.enemies.filter((e) => e.hp > 0);
    if (g.sent === total && !g.enemies.length) {
      if (g.wave === 10) g.end = 'won';
      else {
        g.wave++;
        g.sent = 0;
        g.nextSpawn = 1.3;
      }
    }
  }
  window.Ring = {
    cells,
    length,
    point,
    prices,
    blades,
    waves,
    LOCK,
    CHEST,
    THUNDER,
    start,
    resumable,
    open,
    unlock,
    drop,
    tick,
  };
})();
