// World coordinates, independent of CSS pixels and device pixel ratio.
(() => {
  const TAU = 2 * Math.PI,
    side = 146,
    corner = 42,
    wing = side - corner,
    pitch = 78;
  const turn = (corner * Math.PI) / 2,
    quarter = 2 * wing + turn;
  const startX = 50,
    exitX = -54,
    bed = { x: 0, y: -186 };
  const ringEnd = 4 * quarter - startX + exitX;
  const run = Math.hypot(28, 30),
    length = ringEnd + run,
    warning = 190;
  const cells = Array.from({ length: 9 }, (_, i) => ({
    x: ((i % 3) - 1) * pitch,
    y: (Math.floor(i / 3) - 1) * pitch,
  }));

  // Leave the loop at the top left and follow the last diagonal to the pillow.
  function point(d) {
    if (d >= ringEnd) {
      const k = Math.min(1, (d - ringEnd) / run);
      return { x: exitX + 28 * k, y: -side - 30 * k };
    }
    const v = d + startX + wing,
      q = Math.floor(v / quarter) % 4,
      u = v % quarter;
    const a = (u - 2 * wing) / corner;
    const x = u < 2 * wing ? u - wing : wing + corner * Math.sin(a);
    const y = u < 2 * wing ? -side : -wing - corner * Math.cos(a);
    switch (q) {
      case 0:
        return { x, y };
      case 1:
        return { x: -y, y: x };
      case 2:
        return { x: -x, y: -y };
      default:
        return { x: y, y: -x };
    }
  }

  // HP, distance/s, ordinary count, spawn interval, coins per ordinary kill.
  const waves = [
    [1, 72, 4, 1.55, 5],
    [2, 78, 5, 1.45, 5],
    [4, 84, 6, 1.35, 6],
    [28, 90, 7, 1.22, 7],
    [46, 96, 8, 1.14, 8],
    [76, 102, 9, 1.06, 9],
    [170, 110, 10, 0.94, 10],
    [325, 118, 11, 0.87, 11],
    [490, 126, 12, 0.8, 12],
    [210, 128, 10, 0.86, 14],
  ];
  const prices = [50, 100, 200, 400];
  // Damage, fixed length, blade count, turns per second. Only lightning travels beyond the tip.
  const blades = [
    null,
    [1, 76, 1, 0.78],
    [2, 98, 2, 0.85],
    [4, 122, 3, 0.92],
    [8, 150, 4, 0.99],
    [16, 168, 5, 1.06],
    [32, 186, 6, 1.13],
    [6, 88, 3, 1.08, 360],
    [12, 112, 4, 1.15, 360],
    [24, 136, 5, 1.22, 360],
  ].map((b) => b && { damage: b[0], length: b[1], count: b[2], rate: b[3], reach: b[4] ?? b[1] });
  const LOCK = -1,
    CHEST = -2,
    MAX_NORMAL = 6,
    THUNDER = 7,
    MAX_BLADE = blades.length - 1;
  function start() {
    return {
      slots: [LOCK, 0, LOCK, 0, 0, 1, LOCK, 0, LOCK],
      angles: cells.map((_, i) => (i * 2.4) % TAU),
      contacts: cells.map(() => []),
      boxes: Array(9).fill(null),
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
      g.slots.every((n) => Number.isInteger(n) && n >= CHEST && n <= MAX_BLADE);
    return (
      validSlots &&
      (g.highest === 0 || Boolean(blades[g.highest])) &&
      g.bought === 4 - g.slots.filter((n) => n === LOCK).length &&
      [g.angles, g.contacts, g.boxes].every((v) => Array.isArray(v) && v.length === 9) &&
      g.angles.every(Number.isFinite) &&
      g.contacts.every(Array.isArray) &&
      g.boxes.every((b, i) =>
        g.slots[i] === CHEST ? b && b.hp > 0 && b.hp <= b.max && Number.isFinite(b.max) : b === null,
      ) &&
      [g.elapsed, g.hp, g.gold, g.sent, g.serial, g.nextBox, g.nextSpawn, g.highest].every(
        Number.isFinite,
      ) &&
      g.hp > 0 &&
      g.hp <= 3 &&
      g.sent >= 0 &&
      g.sent <= waves[g.wave - 1][2] + Number(g.wave === 10) &&
      Array.isArray(g.enemies) &&
      g.enemies.every(
        (e) => e && e.d >= 0 && e.d < length && [e.d, e.hp, e.max, e.id].every(Number.isFinite),
      )
    );
  }
  function open(g, i, emit) {
    if (g.end || g.slots[i] !== CHEST) return;
    const r = Math.random();
    const level = r < 0.8 ? 1 : r < 0.95 ? 2 : THUNDER;
    if (level === THUNDER) g.thunder = true;
    g.boxes[i] = null;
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
    if (a === b && a !== MAX_NORMAL && a < MAX_BLADE) {
      const next = a + 1;
      g.slots[j] = next;
      g.slots[i] = 0;
      g.contacts[i] = [];
      g.contacts[j] = [];
      if (!g.highest || blades[next].damage > blades[g.highest].damage) g.highest = next;
      emit('merge', cells[j], { level: next });
    } else {
      [g.slots[i], g.slots[j]] = [b, a];
      [g.angles[i], g.angles[j]] = [g.angles[j], g.angles[i]];
      g.contacts[i] = [];
      g.contacts[j] = [];
      emit('move', cells[j]);
    }
  }

  // Swept segment vs. a circular target. Fold rotational symmetry into one sector.
  // The closest point can lie on the ray or at its tip. Contact is latched
  // until the edge has cleared the target, independent of the display frame rate.
  function swept(b, angle, step, origin, p, r) {
    const reach = b.reach;
    const dx = p.x - origin.x,
      dy = p.y - origin.y;
    const d = Math.hypot(dx, dy);
    if (d > reach + r) return false;
    const pitch = TAU / b.count;
    const delta = Math.atan2(dy, dx) - angle - step / 2;
    const offset = Math.max(0, Math.abs(delta - pitch * Math.round(delta / pitch)) - step / 2);
    const along = Math.min(reach, Math.max(0, d * Math.cos(offset)));
    return (d * Math.sin(offset)) ** 2 + (d * Math.cos(offset) - along) ** 2 <= r * r;
  }
  function spawnBox(g, emit) {
    if (g.boxes.filter(Boolean).length >= 2) return;
    const options = [];
    g.slots.forEach((n, i) => {
      if (n !== 0) return;
      let power = 0;
      g.slots.forEach((level, j) => {
        if (level <= 0) return;
        const b = blades[level];
        if (Math.hypot(cells[i].x - cells[j].x, cells[i].y - cells[j].y) <= b.reach + 21)
          power += b.damage * b.count;
      });
      if (power) options.push({ i, max: Math.max(3, Math.ceil(power * 1.5)) });
    });
    if (!options.length) return;
    const { i, max } = options[Math.floor(Math.random() * options.length)];
    g.boxes[i] = { max, hp: max };
    g.slots[i] = CHEST;
    emit('appear', cells[i]);
  }
  function spin(g, i, b, dt, gold, emit) {
    const origin = cells[i],
      step = TAU * b.rate * dt;
    g.angles[i] = (g.angles[i] + TAU - step) % TAU;
    const current = [];
    function strike(p, target, id, r) {
      if (!swept(b, g.angles[i], step, origin, p, r)) return;
      current.push(id);
      if (g.contacts[i].includes(id)) return;
      target.hp -= b.damage;
      emit('hit', p, { from: origin, level: g.slots[i], id });
      if (target.hp > 0) return;
      if (id < 0) open(g, -id - 1, emit);
      else {
        g.gold += gold * (target.elite ? 10 : 1);
        emit('kill', p, { elite: target.elite });
      }
    }
    for (const e of g.enemies) if (e.hp > 0) strike(e, e, e.id, e.elite ? 22 : 15);
    g.boxes.forEach((box, j) => {
      if (box) strike(cells[j], box, -1 - j, 21);
    });
    g.contacts[i] = current;
  }
  function tick(g, dt, emit) {
    if (g.end) return;
    const [hp, speed, count, interval, gold] = waves[g.wave - 1];
    const total = count + Number(g.wave === 10);
    g.elapsed += dt;
    g.nextBox -= dt;
    if (g.nextBox <= 0) {
      spawnBox(g, emit);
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
      e.d += (e.elite ? 46 : speed) * dt;
      Object.assign(e, point(e.d));
      if (e.d >= length) {
        e.hp = 0;
        g.hp--;
        emit('bite', point(length), { elite: e.elite });
        if (!g.hp) {
          g.end = 'lost';
          return;
        }
      }
    }
    // A dropped sword starts moving on the next tick regardless of its slot index.
    g.slots.slice().forEach((level, i) => {
      if (level > 0) spin(g, i, blades[level], dt, gold, emit);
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
    bed,
    warning,
    pitch,
    unlock,
    drop,
    tick,
  };
})();
