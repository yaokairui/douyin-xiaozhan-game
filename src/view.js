(() => {
  const TAU = 2 * Math.PI,
    dark = '#442337',
    bark = '#5b321e';
  const colors = ['', '#5bdcff', '#55fb9f', '#ae7aff', '#ff7852', '#ffd249', '#ff58ab', '#9cfaff'];
  function load(path) {
    const img = new Image();
    const asset = {};
    img.onload = () => (asset.image = img);
    img.onerror = () => console.warn('图片未加载', path);
    img.src = 'assets/' + path;
    return asset;
  }
  const field = load('forest.jpg'),
    art = load('units.png');
  let family = 'sans-serif';
  const font = 'fonts/Knight.ttf';
  const local = dy.loadFont?.(font);
  if (local) family = local;
  else if (typeof FontFace === 'function' && document.fonts) {
    new FontFace('Knight', 'url(' + font + ')')
      .load()
      .then((f) => {
        document.fonts.add(f);
        family = 'Knight';
      })
      .catch((e) => console.warn('使用系统字体', e));
  }
  function bounds(a) {
    const left = a.left ?? a.x,
      top = a.top ?? a.y;
    return { left, top, right: a.right ?? left + a.width, bottom: a.bottom ?? top + a.height };
  }
  const inside = (p, r) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  Ring.view = (canvas) => {
    const c = canvas.getContext('2d');
    let w, h, dpr, cx, cy, s, ui, hud, actionY, actionW, actionH, area, avoid, boxSize;
    let t = 0,
      events = [],
      shake = 0,
      flash = 0,
      hurt = 0,
      g;
    function resize(width, height, snapshot, mode) {
      w = width;
      h = height;
      cx = w / 2;
      dpr = clamp(devicePixelRatio || 1, 1, 3);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const m = w * mode.margin;
      area = snapshot?.safeArea
        ? bounds(snapshot.safeArea)
        : { left: m, top: h * 0.105, right: w - m, bottom: h * (1 - mode.bottom) };
      avoid = (snapshot?.avoidAreas || []).map((a) => bounds(a.rect || a));
      let top = area.top,
        bottom = area.bottom;
      for (const r of avoid) {
        if (r.left <= cx && r.right >= cx) {
          if (r.top > h / 2) bottom = Math.min(bottom, r.top);
          else top = Math.max(top, r.bottom);
        }
      }
      function span(y1, y2) {
        let half = Math.min(cx - area.left, area.right - cx);
        for (const r of avoid) {
          if (r.bottom <= y1 || r.top >= y2) continue;
          half = Math.min(half, Math.max(r.left - cx, cx - r.right));
        }
        return half;
      }
      const avail = bottom - top;
      ui = Math.min(w / 370, avail / 490, 1.6);
      actionH = Math.max(88, (88 * w) / 720, 68 * ui);
      actionY = bottom - 17 * ui - actionH / 2;
      actionW = Math.max(88, Math.min(217 * ui, span(actionY - actionH / 2, bottom) * 2 - 4));
      hud = top + 21 * ui;
      const a = hud + 26 * ui,
        b = actionY - actionH / 2;
      s = Math.max(0.1, Math.min(w / 358, (b - a) / 382, span(a, b) / 106));
      cy = (a + b) / 2 + 18 * s;
      boxSize = Math.max(88, (88 * w) / 720);
      ui = Math.max(0.1, Math.min(ui, span(top, a) / 129));
    }
    const safe = (p) => inside(p, area) && !avoid.some((r) => inside(p, r));
    const world = (p) => ({ x: (p.x - cx) / s, y: (p.y - cy) / s });
    const action = (p) =>
      safe(p) && Math.abs(p.x - cx) <= actionW / 2 && Math.abs(p.y - actionY) <= actionH / 2;
    function cellAt(p) {
      const q = world(p);
      return Ring.cells.findIndex((b) => Math.abs(b.x - q.x) < 34 && Math.abs(b.y - q.y) < 34);
    }
    function boxAt(p, game) {
      let best = Infinity,
        idx = -1;
      Ring.cells.forEach((q, i) => {
        if (game.slots[i] !== Ring.CHEST) return;
        const x = cx + s * q.x,
          y = cy + s * q.y,
          r = boxSize / 2;
        let l = area.left,
          rt = area.right;
        for (const a of avoid) {
          if (y + r < a.top || y - r > a.bottom) continue;
          if (a.left > cx) rt = Math.min(rt, a.left);
          if (a.right < cx) l = Math.max(l, a.right);
        }
        const d = Math.hypot(x - p.x, y - p.y);
        if (Math.abs(clamp(x, l + r, rt - r) - p.x) <= r && Math.abs(y - p.y) <= r && d < best) {
          best = d;
          idx = i;
        }
      });
      return idx;
    }
    function at(x, y, k, fn) {
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      fn();
      c.restore();
    }
    function gradient(y, h, ...stops) {
      const b = c.createLinearGradient(0, y, 0, y + h);
      stops.forEach((v, i) => b.addColorStop(i / (stops.length - 1), v));
      return b;
    }
    function finish(fill, line, width) {
      if (fill) {
        c.fillStyle = fill;
        c.fill();
      }
      if (line) {
        c.lineWidth = width;
        c.strokeStyle = line;
        c.stroke();
      }
    }
    function rect(x, y, w, h, r, fill, line, width = 2) {
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      finish(fill, line, width);
    }
    function dot(x, y, r, fill, line, width = 2) {
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      finish(fill, line, width);
    }
    function poly(points, fill, line, width = 2) {
      c.beginPath();
      c.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
      if (fill) c.closePath();
      finish(fill, line, width);
    }
    function text(str, x, y, size, fill = '#fff9de', outline = dark, edge = 3) {
      c.font = '900 ' + size + 'px ' + family + ',sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (outline) {
        c.lineWidth = edge;
        c.strokeStyle = outline;
        c.strokeText(str, x, y);
      }
      c.fillStyle = fill;
      c.fillText(str, x, y);
    }
    function star(x, y, r, color) {
      poly(
        [
          x,
          y - r,
          x + r * 0.23,
          y - r * 0.22,
          x + r * 0.8,
          y,
          x + r * 0.23,
          y + r * 0.22,
          x,
          y + r,
          x - r * 0.23,
          y + r * 0.22,
          x - r * 0.8,
          y,
          x - r * 0.23,
          y - r * 0.22,
        ],
        color,
      );
    }
    function sprite(i, x, y, width) {
      const [u, v, a, b] = [
        [19, 13, 300, 302],
        [371, 78, 213, 200],
        [39, 391, 250, 204],
        [337, 337, 272, 290],
      ][i];
      if (art.image)
        c.drawImage(
          art.image,
          u,
          v,
          a,
          b,
          x - width / 2,
          y - (width * b) / a / 2,
          width,
          (width * b) / a,
        );
      else dot(x, y, width * 0.4, ['#63a4c3', '#ae56ac', '#ffbb31', '#e43f52'][i], dark);
    }
    function coin(x, y, r) {
      dot(x, y, r, '#ec8b18', '#874110', 1.5);
      dot(x, y - r * 0.12, r * 0.82, '#ffdb37', '#fff18e', 1);
      poly([x, y - r * 0.73, x + r * 0.38, y, x, y + r * 0.5, x - r * 0.38, y], '#ee931c');
    }
    function backdrop() {
      if (field.image) {
        const img = field.image,
          scale = Math.max(w / img.width, h / img.height);
        c.drawImage(
          img,
          (w - img.width * scale) / 2,
          (h - img.height * scale) / 2,
          img.width * scale,
          img.height * scale,
        );
      } else rect(0, 0, w, h, 0, '#9bd545');
      for (let j = 0; j < 18; j++) {
        const y = h - ((j * 89 + t * (6 + (j % 5))) % h);
        c.globalAlpha = 0.4 + 0.3 * Math.sin(t * 2 + j);
        star(w * (0.5 + 0.46 * Math.sin(j * 231)) + 7 * Math.sin(t + j), y, (j % 3) + 1.8, '#ffffbd');
      }
      c.globalAlpha = 1;
    }
    function road() {
      rect(-171, -166, 342, 342, 73, '#598332');
      rect(-170, -170, 340, 340, 72, '#edb867', '#91632e', 2);
      rect(-166, -166, 332, 332, 68, gradient(-166, 332, '#ffda88', '#f5bb6d', '#ffce81'), '#ffea98', 3);
      for (let i = 0; i < 123; i++) {
        const p = Ring.point(i * 8.7),
          k = 1 + 0.125 * Math.sin(71 * i);
        dot(p.x * k, p.y * k, 0.6 + (i % 4) * 0.35, i % 2 ? '#e9a558' : '#ffe69a');
      }
      for (let i = 0; i < 60; i++) {
        const a = Ring.point((i * Ring.length) / 60),
          b = Ring.point(((i + 0.52) * Ring.length) / 60);
        poly([a.x, a.y, b.x, b.y], null, '#fff6c3', 3.2);
      }
      for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        poly([64, -149, 70, -144, 64, -139], null, '#fffadd', 3.4);
      }
      rect(-121, -116, 242, 242, 20, '#744e32', '#75522b');
      rect(-120, -120, 240, 240, 17, '#79724d', '#5d5539', 2.4);
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 7; i++) {
          const x = -104 + i * 30;
          rect(x, -119, 29, 16, 4, '#9e8b70', '#655442', 1.5);
          rect(x + 1, -119, 27, 12, 3, i % 2 ? '#d7cbb0' : '#e6dabd');
          rect(x + 3, -119, 22, 2, 1, '#fff6d7');
          if (i % 3 === 0) poly([x + 8, -118, x + 10, -115, x + 9, -111], null, '#b5a688', 1.2);
        }
        rect(-121, -121, 22, 22, 5, '#a38f6b', '#625037');
        rect(-120, -122, 20, 18, 4, '#e8dbb5', '#726447', 1.5);
        rect(-117, -119, 14, 12, 3, '#cabb98', '#fff5cc', 1.5);
        for (let j = 0; j < 7; j++)
          dot(-118 + Math.sin(j) * 6, -110 + Math.cos(j) * 7, 4, j % 2 ? '#649d32' : '#91bd35');
        c.rotate(Math.PI / 2);
      }
    }
    function lock(i, cost, rich) {
      const warn = events.find(
        (e) => e.type === 'short' && e.x === Ring.cells[i].x && e.y === Ring.cells[i].y,
      );
      at(warn ? Math.sin(warn.age * 49) * 3 : 0, -8, 1, () => {
        const gold = warn ? '#ff5757' : rich ? '#ffcd34' : '#dbce9b';
        c.beginPath();
        c.arc(0, -4, 7, Math.PI, TAU);
        finish(null, dark, 7);
        finish(null, gold, 3.5);
        rect(-11, -4, 22, 16, 4, gold, dark, 2.1);
        rect(-8, -3, 16, 2, 1, '#fff4b9');
        dot(0, 3, 2.4, bark);
        rect(-1.3, 3, 2.6, 5, 1, bark);
      });
      rect(-24, 9, 48, 18, 9, rich ? '#344229' : '#473528');
      coin(cost > 99 ? -15 : -12, 18, 6);
      text(String(cost), 7, 17, 13, warn ? '#ff837c' : rich ? '#ffe771' : '#fff7d8', null);
    }
    function tile(p, i) {
      const n = g.slots[i],
        rich = g.gold >= Ring.prices[g.bought],
        locked = n === Ring.LOCK;
      at(p.x, p.y, 1, () => {
        const line = locked && rich ? '#ffce34' : '#57653a';
        rect(-33, -32, 66, 66, 9, locked ? '#5c563e' : '#528353', '#394932', 2);
        rect(
          -32,
          -33,
          64,
          62,
          8,
          locked ? gradient(-33, 62, '#918465', '#72684d') : gradient(-33, 62, '#c8eca1', '#9dd778'),
          line,
          2,
        );
        rect(-29, -30, 58, 56, 6, null, locked ? '#ae9e75' : '#dcf6ae', 1.4);
        if (locked) lock(i, Ring.prices[g.bought], rich);
        else if (!n) {
          poly([-6, 0, 6, 0], null, '#81b764', 3);
          poly([0, -6, 0, 6], null, '#81b764', 3);
          poly([17, 20, 14, 14, 19, 18, 22, 12, 22, 20], '#88c46d');
        }
      });
    }
    function chest() {
      const bob = 2 * Math.sin(t * 5);
      dot(0, 0, 28, '#ffea7199');
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10 + t * 0.6;
        poly(
          [
            Math.cos(a) * 15,
            Math.sin(a) * 15,
            Math.cos(a + 0.13) * 34,
            Math.sin(a + 0.13) * 34,
            Math.cos(a + 0.31) * 15,
            Math.sin(a + 0.31) * 15,
          ],
          '#fffaadbe',
        );
      }
      at(0, bob, 1, () => {
        c.rotate(Math.sin(7 * t) * 0.075);
        sprite(2, 0, 0, 52);
      });
      star(-19, -14 + bob, 6 + Math.sin(t * 6) * 2, '#fff');
      star(22, 10, 4 - bob, '#fff');
    }
    function sword(n, tag = true) {
      const col = colors[n],
        k = n === 7 ? 1.22 : 0.84 + n * 0.075;
      const a = t * (2.5 + n * 0.67);
      c.save();
      c.rotate(a);
      c.scale(k, k);
      for (let i = 0; i < 13; i++) {
        c.globalAlpha = (13 - i) * 0.074;
        c.beginPath();
        c.arc(0, 0, 23 - i * 0.28, -1.6 - (i + 1) * 0.17, -1.54 - i * 0.17);
        finish(null, col, 6 - i * 0.32);
        c.beginPath();
        c.arc(0, 0, 25.2 - i * 0.28, -1.6 - (i + 1) * 0.17, -1.54 - i * 0.17);
        finish(null, '#fff', 1.6);
      }
      c.globalAlpha = 1;
      rect(-2.6, 8, 5.2, 13, 2, '#a8541f', dark, 1.8);
      dot(0, 21, 3.4, '#ffc531', bark, 1.7);
      const b = 5 + n * 0.25;
      poly([-b, 8, -b, -17, 0, -28, b, -17, b, 8], col, '#26253a', 2.3);
      poly([-b + 1, 5, -b + 1, -16, 0, -25, 0, 5], '#fff');
      poly([1, -17, b - 1, -15, b - 1, 5, 1, 5], '#3c3c8466');
      if (n >= 3) poly([-b + 1, -9, 0, -4, b - 1, -9, 0, 3], '#fff8ad');
      poly([-12, 4, -8, 6, 8, 6, 12, 4, 11, 11, 4, 10, 0, 13, -4, 10, -11, 11], '#ffb316', bark, 1.8);
      poly([-10, 6, -7, 8, 7, 8, 10, 6], null, '#fff49a', 1.4);
      dot(0, 8, 4, col, bark, 1.6);
      c.restore();
      if (n === 7) {
        for (let j = 0; j < 3; j++) {
          const z = t * 4 + (j * TAU) / 3;
          poly(
            [
              26 * Math.cos(z),
              26 * Math.sin(z),
              32 * Math.cos(z + 0.2),
              32 * Math.sin(z + 0.2),
              21 * Math.cos(z + 0.33),
              21 * Math.sin(z + 0.33),
              29 * Math.cos(z + 0.65),
              29 * Math.sin(z + 0.65),
            ],
            null,
            '#eaffff',
            2.5,
          );
        }
      }
      if (tag) {
        rect(6, 9, 24, 20, 7, n === 7 ? '#4641af' : '#36405b', col, 1.9);
        text(n === 7 ? '雷' : String(n), 18, 18, 14, '#fff', null);
      }
    }
    function hero() {
      const y = -166 + Math.sin(t * 4) * 1.4;
      at(0, y - hurt * 25, 1, () => {
        c.rotate(hurt * Math.sin(t * 45) * 0.5);
        if (hurt > 0) dot(0, 0, 35, '#ff624797');
        sprite(0, 0, 0, 65);
        if (hurt > 0) text('−1', 24, -25, 17, '#ff725b', dark, 3);
      });
    }
    function enemy(e) {
      const b = Math.sin(t * 10 + e.id);
      const hit = events.some((f) => f.type === 'hit' && f.id === e.id && f.age < 0.09);
      at(e.x, e.y, e.elite ? 1.45 : 1, () => {
        at(0, 10, 1, () => {
          c.scale(1, 0.32);
          dot(0, 0, 13, '#74472d66');
        });
        at(0, -3 - 2 * b, hit ? 0.88 : 1, () => {
          c.scale(1 - b * 0.045, 1 + b * 0.06);
          sprite(e.elite ? 3 : 1, 0, 0, 32);
        });
        rect(-14, -26, 28, 5, 2.5, dark);
        rect(-13, -25, (26 * e.hp) / e.max, 3, 1.5, e.elite ? '#ffb323' : '#fc5356');
      });
    }
    function effect(type, p, data) {
      const e = { type, x: p.x, y: p.y, ...data, age: 0 };
      if (type === 'bite') {
        hurt = 0.42;
        shake = 0.22;
      }
      if (type === 'open' && data.level === 7) {
        shake = 0.4;
        flash = 0.46;
      }
      events.push(e);
    }
    function fx(e) {
      const u = e.age;
      if (e.type === 'hit') {
        if (u > 0.17) return;
        const a = e.from,
          pts = [a.x, a.y],
          n = e.level,
          dx = e.x - a.x,
          dy = e.y - a.y;
        c.save();
        c.globalAlpha = 1 - u / 0.17;
        if (n === 7) {
          for (let j = 1; j < 12; j++) {
            const z = 10 * Math.sin(j * 48 + Math.floor(t * 50));
            pts.push(a.x + (dx * j) / 12 + z, a.y + (dy * j) / 12 - z);
          }
          pts.push(e.x, e.y);
          poly(pts, null, '#5367ff', 7);
          poly(pts, null, '#7dfbff', 4);
          poly(pts, null, 'white', 2);
        } else {
          const k = u / 0.17;
          poly([a.x + dx * k, a.y + dy * k, e.x, e.y], null, colors[n], 4);
          poly([a.x + dx * k, a.y + dy * k, e.x, e.y], null, '#fff', 1.5);
        }
        star(e.x, e.y, 15, '#fffed3');
        c.restore();
        return;
      }
      if (['short', 'bite'].includes(e.type)) return;
      const dead = e.type === 'kill',
        big = e.type === 'merge' || e.type === 'open';
      const col = dead ? '#b83eb7' : colors[e.level] || '#ffd13e';
      const q = Math.min(1, u / (big ? 0.6 : 0.42));
      at(e.x, e.y, 1, () => {
        c.globalAlpha = 1 - q;
        const radius = (1 - (1 - q) ** 3) * (big ? 49 : 28);
        dot(0, 0, radius, null, col, 5 * (1 - q) + 0.3);
        if (e.type === 'open' && q < 0.48) {
          at(0, -q * 53, 1.15 - q * 1.4, () => {
            c.rotate(q * 1.4);
            c.globalAlpha = 1 - q * 2;
            sprite(2, 0, 0, 52);
          });
        }
        if (big) {
          dot(0, 0, radius * 0.82, null, '#ffffd9', 2.5);
          if (q < 0.5) {
            c.save();
            c.rotate(q * 2);
            star(0, 0, 49 * (1 - q * 2), '#fff');
            c.rotate(Math.PI / 4);
            star(0, 0, 36 * (1 - q * 2), '#fffbbe');
            c.restore();
          }
        }
        for (let j = 0; j < (big ? 18 : 10); j++) {
          const a = j * 2.4,
            r = radius * (0.65 + 0.5 * Math.sin(j * 14) ** 2);
          const x = r * Math.cos(a),
            y = r * Math.sin(a) + q * q * 13;
          if (dead) dot(x, y, (1 - q) * 6, j % 3 ? col : '#ffd6ed');
          else star(x, y, (1 - q) * 7, j % 2 ? '#fffbd0' : col);
        }
      });
      if (dead) {
        const u1 = u / 0.65;
        at(e.x + Math.sin(u1 * Math.PI) * 8, e.y - 42 * u1, 1, () => {
          c.globalAlpha = 1 - u1;
          coin(0, 0, 8);
        });
      }
    }
    function heart(x, on) {
      at(x, 0, 1, () => {
        c.beginPath();
        c.moveTo(0, 9);
        c.bezierCurveTo(-20, -3, -5, -14, 0, -6);
        c.bezierCurveTo(5, -14, 20, -3, 0, 9);
        finish(on ? '#ff4651' : '#785447', '#451f22', 2);
        if (on) dot(-4, -4, 1.9, '#ffddd3');
      });
    }
    function header() {
      at(cx, hud, ui, () => {
        rect(-127, -15, 254, 34, 16, '#553520', '#452e1a', 3);
        rect(-126, -16, 252, 31, 15, gradient(-16, 31, '#966039', '#62391f'), '#f5c062', 2);
        for (let j = 0; j < 3; j++) heart(-111 + j * 21, g.hp > j);
        coin(76, 0, 11);
        text(String(g.gold), 101, -1, 17, '#fff4a3', bark);
        poly([-61, -19, 61, -19, 56, 0, 61, 19, 0, 24, -61, 19, -56, 0], '#6c291a', '#572324', 4);
        poly(
          [-61, -21, 61, -21, 56, -2, 61, 17, 0, 22, -61, 17, -56, -2],
          gradient(-21, 42, '#ff6d37', '#cf2f25', '#ac2728'),
          '#ffd66d',
          2.6,
        );
        text('第 ' + g.wave + ' / 10 波', 0, -3, 18, '#fff9db', '#871a1e', 3);
        for (let j = 0; j < 10; j++) dot((j - 4.5) * 8, 12, 2.5, j < g.wave ? '#ffe671' : '#832323');
      });
    }
    function button(label, held) {
      at(cx, actionY + (held ? 3 : 0), Math.min(ui, actionW / 214) * (held ? 0.96 : 1), () => {
        for (const dir of [-1, 1]) {
          c.save();
          c.scale(dir, 1);
          poly([72, -9, 111, -20, 104, -3, 98, 1, 104, 3, 92, 16, 72, 20], '#fff6cb', bark, 2.5);
          poly([85, 4, 97, 0, 87, 9], '#f1b359');
          c.restore();
        }
        rect(-93, -25, 186, 59, 24, '#b54d10', '#59280f', 3);
        rect(-93, -29, 186, 56, 23, gradient(-29, 56, '#fff789', '#ffcf30', '#ff9516'), '#773516', 3);
        rect(-89, -25, 178, 48, 19, null, '#fff18b', 2.5);
        rect(-72, -22, 51, 3, 1.5, '#fffbd6');
        for (const dir of [-1, 1]) star(73 * dir, 0, 7, '#fffed1');
        text(label, 3, -2, 25, '#61300e', '#fff5a4', 3);
        star(78, -21, 7 + Math.sin(t * 5) * 2, '#fff');
      });
    }
    function controls(drag) {
      const msg = drag
        ? g.slots[drag.i] === 7
          ? '雷霆剑 · 全场攻击'
          : g.slots[drag.i] + ' 级剑 · 伤害 ' + Ring.blades[g.slots[drag.i]].damage
        : g.slots.includes(-2)
          ? '点宝箱开剑'
          : '同级剑拖到一起合成';
      at(cx, actionY - 6 * ui, ui, () => {
        text(msg, 0, -5, 17, '#fffde7', '#355527', 4);
        if (!drag) {
          const line = g.bought < 4 ? '点锁花金币解锁' : '九格已全开';
          text(line, 0, 20, 14, '#fff9b6', '#486029', 3);
        }
      });
    }
    function result() {
      const won = g.end === 'won';
      const clock =
        Math.floor(g.elapsed / 60) + ':' + String(Math.floor(g.elapsed % 60)).padStart(2, '0');
      at(cx, cy, Math.min(ui, s * 1.14), () => {
        sprite(won ? 0 : 3, 0, -99, 94);
        text(won ? '守住了！' : '小骑士失守', 0, -23, 32, '#ffdd51', bark, 6);
        text(won ? '十波全过   ' + clock : '撑到第 ' + g.wave + ' 波', 0, 21, 22, '#fff', bark, 4);
        text('最高合成  ' + (g.highest ? g.highest + ' 级' : '无'), 0, 63, 17, '#fffbd7', bark, 4);
        text('雷霆剑  ' + (g.thunder ? '已获得' : '未获得'), 0, 92, 17, '#fffbd7', bark, 4);
      });
    }
    function draw(game, mode, dt, failed) {
      g = game;
      t += dt;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      backdrop();
      const drag = mode.drag?.();
      if (!g.end || hurt > 0 || events.some((e) => e.type === 'kill' && e.age < 0.35)) {
        at(cx + shake * 15 * Math.sin(t * 124), cy + shake * 11 * Math.cos(t * 92), s, () => {
          road();
          Ring.cells.forEach(tile);
          Ring.cells.forEach((p, i) => {
            if (drag?.i === i) return;
            const n = g.slots[i];
            if (n > 0) at(p.x, p.y, 1, () => sword(n));
            if (n === Ring.CHEST) at(p.x, p.y, 1, chest);
          });
          hero();
          for (const e of g.enemies) if (e.hp > 0) enemy(e);
          events.forEach(fx);
          if (drag && g.slots[drag.i] > 0) {
            const n = g.slots[drag.i],
              p = Ring.cells[drag.target] || drag;
            dot(p.x, p.y, Ring.blades[n].radius, '#3effda25', '#fffec7', 2);
            if (drag.target >= 0 && g.slots[drag.target] >= 0)
              rect(p.x - 32, p.y - 32, 64, 64, 8, null, '#fffdd5', 4);
            at(drag.x, drag.y, 1.23, () => sword(n));
          }
        });
      } else result();
      header();
      if (failed) text('加载失败，点一下重试', cx, actionY, 16);
      else mode.draw(api);
      if (flash > 0 || hurt > 0) {
        c.globalAlpha = flash > 0 ? Math.min(0.87, flash * 2) : hurt * 0.55;
        rect(0, 0, w, h, 0, flash > 0 ? '#edffff' : '#ff2828');
        c.globalAlpha = 1;
      }
      for (const e of events) e.age += dt;
      events = events.filter(
        (e) => e.age < (e.type === 'hit' ? 0.18 : e.type === 'short' ? 0.34 : 0.65),
      );
      flash = Math.max(0, flash - dt);
      hurt = Math.max(0, hurt - dt);
      shake = Math.max(0, shake - dt);
    }
    function reset() {
      events = [];
      shake = flash = hurt = 0;
    }
    const api = { draw, resize, button, controls, world, action, boxAt, cellAt, safe, effect, reset };
    return api;
  };
})();
