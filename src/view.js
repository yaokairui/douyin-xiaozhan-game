(() => {
  const TAU = 2 * Math.PI,
    dark = '#442337',
    bark = '#5b321e';
  const colors = [
    '',
    '#5bdcff',
    '#55fb9f',
    '#ae7aff',
    '#ff7852',
    '#ffd249',
    '#ff58ab',
    '#9cfaff',
    '#ffe65c',
    '#ff7bff',
  ];
  const bolts = [
    ['#3b4bff', '#9cfaff', '#4c5eff', '#a6ffff'],
    ['#7a2dff', '#ffe869', '#8a3dff', '#fff18a'],
    ['#c91cff', '#ffffff', '#e22eff', '#ffc4ff'],
  ];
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
    let w, h, dpr, cx, cy, s, ui, hud, actionY, actionW, actionH, area, avoid;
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
        : { left: m, top: h * 0.09, right: w - m, bottom: h * (1 - mode.bottom) };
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
        b = actionY - actionH / 2 + 6 * ui;
      s = Math.max(0.1, Math.min(w / 348, (b - a) / 404, span(a, b) / 118));
      cy = (a + b) / 2 + 24 * s;
      ui = Math.max(0.1, Math.min(ui, span(top, a) / 129));
    }
    const safe = (p) => inside(p, area) && !avoid.some((r) => inside(p, r));
    const world = (p) => ({ x: (p.x - cx) / s, y: (p.y - cy) / s });
    const action = (p) =>
      safe(p) && Math.abs(p.x - cx) <= actionW / 2 && Math.abs(p.y - actionY) <= actionH / 2;
    function cellAt(p) {
      const q = world(p);
      return Ring.cells.findIndex(
        (b) => Math.abs(b.x - q.x) < Ring.pitch / 2 && Math.abs(b.y - q.y) < Ring.pitch / 2,
      );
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
        [11, 75, 315, 208],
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
    function road(danger) {
      rect(-167, -163, 334, 334, 63, '#567b2a');
      rect(-166, -166, 332, 332, 62, '#e7ad58', '#89572a', 2);
      rect(
        -163,
        -163,
        326,
        326,
        59,
        gradient(-163, 326, '#ffdc8f', '#f2b66b', '#ffcd7d'),
        '#ffedac',
        2.5,
      );
      const end = Ring.point(Ring.length);
      // The path branches off towards the pillow, away from the spawn point.
      for (const [width, color] of [
        [37, '#a56e31'],
        [34, '#fff1b5'],
        [30, '#ffda8c'],
      ])
        poly([-57, -143, end.x, end.y], null, color, width);
      for (let i = 0; i < 120; i++) {
        const p = Ring.point((i * Ring.length) / 120),
          k = 1 + 0.075 * Math.sin(71 * i);
        dot(p.x * k, p.y * k, 0.6 + (i % 4) * 0.32, i % 2 ? '#e7a450' : '#ffe69a');
      }
      const alarm = 0.5 + Math.sin(t * 12) * 0.5;
      for (let i = 0; i < 59; i++) {
        const d = (i * Ring.length) / 59;
        const a = Ring.point(d),
          b = Ring.point(d + 9);
        const urgent = d > Ring.length - Ring.warning && danger > 0;
        poly([a.x, a.y, b.x, b.y], null, urgent ? '#e93920' : '#fff9ca', urgent ? 3.6 + alarm : 3);
      }
      for (const [x, y, angle] of [
        [91, -146, 0],
        [146, 10, Math.PI / 2],
        [-26, 146, Math.PI],
        [-146, -36, -Math.PI / 2],
        [-64, -146, 0],
      ]) {
        at(x, y, 1, () => {
          c.rotate(angle);
          poly([-4, -5, 2, 0, -4, 5], null, danger && y === -146 && x < 0 ? '#ed3923' : '#ffffde', 3.4);
        });
      }
      at(50, -146, 1, () => {
        c.scale(0.87, 1);
        dot(0, 0, 14, '#79503d', '#fac46c', 2);
        dot(0, 1, 11, '#40273a', '#9f6751', 2);
        poly([-5, -5, 1, 0, -5, 5], null, '#f6b86b', 2.6);
        poly([2, -5, 8, 0, 2, 5], null, '#ffe69f', 2.6);
      });
      rect(-129, -126, 258, 258, 16, '#755539', '#754926', 1.8);
      rect(-128, -128, 256, 256, 15, '#687148', '#68523b', 2);
      c.save();
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 8; i++) {
          const x = -116 + i * 29;
          rect(x, -128, 28, 11, 3, '#a08c72', '#695642', 1.3);
          rect(x + 1, -128, 26, 8, 2.5, i % 2 ? '#e3d6b9' : '#d2c4aa');
          rect(x + 3, -128, 22, 1.8, 1, '#fff7d9');
          if (i % 3 === 0) poly([x + 8, -127, x + 10, -124, x + 9, -121], null, '#b5a688', 1);
        }
        rect(-129, -129, 15, 15, 4, '#e1d0a9', '#695642', 1.5);
        rect(-127, -127, 11, 10, 2.5, '#cabb98', '#fff6d1', 1);
        for (let k = 0; k < 5; k++)
          dot(-126 + Math.sin(k) * 4, -121 + Math.cos(k) * 5, 3, k % 2 ? '#639330' : '#91bd36');
        c.rotate(Math.PI / 2);
      }
      c.restore();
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
      at(p.x, p.y, Ring.pitch / 68, () => {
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
        if (!n) {
          poly([-6, 0, 6, 0], null, '#81b764', 3);
          poly([0, -6, 0, 6], null, '#81b764', 3);
          poly([17, 20, 14, 14, 19, 18, 22, 12, 22, 20], '#88c46d');
        }
      });
    }
    function chest(i) {
      const box = g.boxes[i];
      const impact = events.find((e) => e.type === 'hit' && e.id === -1 - i && e.age < 0.15);
      const bob = Math.sin(t * 5) * 1.6;
      dot(0, 3, 27, '#ffea7188');
      at(impact ? Math.sin(impact.age * 72) * 3 : 0, bob + 3, impact ? 0.9 : 1, () => {
        c.rotate(impact ? -0.12 : 0.035 * Math.sin(t * 5));
        sprite(2, 0, 0, 49);
      });
      star(-20, -12 + bob, 6 + Math.sin(t * 6) * 2, '#fff');
      rect(-24, -29, 48, 10, 5, dark);
      rect(-22, -27, (44 * box.hp) / box.max, 6, 3, impact ? '#fff' : '#ffc52d');
      if (box.max <= 8)
        for (let j = 1; j < box.max; j++) rect(-22 + (44 * j) / box.max, -27, 1, 6, 0, dark);
    }
    function domain(n, ghost) {
      c.save();
      c.globalAlpha = ghost ? 0.25 : 1;
      if (n >= Ring.THUNDER) {
        const tier = n - Ring.THUNDER,
          [outerCol, innerCol] = bolts[tier],
          pulse = 31 + tier * 2 + 2.2 * Math.sin(t * 5.5);
        dot(0, 0, pulse, outerCol + '24', outerCol + '88', 2 + tier * 0.4);
        const arcs = 3 + tier;
        for (let k = 0; k < arcs; k++) {
          const a = t * (1.8 + tier * 0.35) + (TAU * k) / arcs;
          c.beginPath();
          c.arc(0, 0, pulse + 2.5, a, a + 0.52);
          finish(null, innerCol, 2 + tier * 0.3);
        }
      } else if (n >= 5) {
        const r = 26 + 1.5 * Math.sin(t * 4);
        dot(0, 0, r, colors[n] + '1c', colors[n] + '75', n === 6 ? 2.2 : 1.6);
      }
      c.restore();
    }
    function drawBladeShape(n, len, col) {
      const tip = len - Math.min(16, len * 0.2);
      if (n >= Ring.THUNDER) {
        const tier = n - Ring.THUNDER,
          [outerCol, innerCol] = bolts[tier],
          w = 6.6 + tier * 0.9;
        // Jagged thunderbolt greatsword with lightning-wing guard and blade-hugging arcs
        poly(
          [
            14,
            0,
            24,
            -w * 1.15,
            35,
            -w * 0.72,
            44,
            -w * 1.02,
            tip,
            -w * 0.62,
            len,
            0,
            tip,
            w * 0.62,
            44,
            w * 1.02,
            35,
            w * 0.72,
            24,
            w * 1.15,
          ],
          col,
          '#231b4a',
          1.7,
        );
        poly([25, -w * 0.75, tip, -w * 0.42, len - 2, 0, 25, 0], '#ffffffd8');
        poly([28, 0, tip - 4, -1.7, tip + 2, 0, tip - 4, 1.7], outerCol);
        poly(
          [15, -5, 21, -13, 28, -14, 24, -4, 24, 4, 28, 14, 21, 13, 15, 5],
          '#ffd84a',
          '#4b2468',
          1.45,
        );
        const arcPts = [26, 0];
        for (let x = 35; x < len - 4; x += 10)
          arcPts.push(x, (3.2 + tier * 0.7) * Math.sin(x * 3.1 + Math.floor(t * 28)));
        arcPts.push(len, 0);
        poly(arcPts, null, outerCol, 2.6);
        poly(arcPts, null, innerCol, 1.3);
        return;
      }
      if (n >= 4) {
        // Evolved heroic greatsword: compact broad blade, glowing fuller groove, winged paladin guard
        const w = 6.5 + (n - 4) * 0.9;
        poly(
          [
            14,
            0,
            24,
            -w * 1.12,
            33,
            -w * 0.82,
            tip,
            -w * 0.76,
            len,
            0,
            tip,
            w * 0.76,
            33,
            w * 0.82,
            24,
            w * 1.12,
          ],
          col,
          '#2b2238',
          1.7,
        );
        poly([24, -w + 0.8, tip, -w * 0.7 + 0.7, len - 2, 0, 24, 0], '#fffef5d9');
        poly([27, 0, tip - 5, -1.8, tip + 1, 0, tip - 5, 1.8], '#fff7b2');
        const gw = 11.5 + (n - 4) * 1.6;
        poly(
          [15, -4.5, 21, -gw, 28, -gw + 1.5, 24, -3.5, 24, 3.5, 28, gw - 1.5, 21, gw, 15, 4.5],
          n === 6 ? '#ffe45e' : '#ffcb3a',
          '#5d2f18',
          1.45,
        );
        dot(21, 0, 2.6, '#fff8c9', '#703518', 1);
        return;
      }
      if (n === 3) {
        // Diamond-shouldered rune broadblade
        const w = 5.4;
        poly(
          [14, 0, 24, -w, 42, -w * 1.18, tip, -w * 0.72, len, 0, tip, w * 0.72, 42, w * 1.18, 24, w],
          col,
          '#2a264c',
          1.6,
        );
        poly([24, -w + 0.7, 42, -w * 1.08, tip, -w * 0.64, len - 2, 0, 24, 0], '#f8f3ff');
        poly([16, -4, 21, -10.5, 26, -11, 23, 0, 26, 11, 21, 10.5, 16, 4], '#ffcf48', '#5b3322', 1.35);
        return;
      }
      // Agile short dagger / twin short blades (Lv 1 & Lv 2)
      const w = 3.8 + 0.45 * n;
      poly([14, 0, 24, -w, tip, -w * 0.78, len, 0, tip, w * 0.78, 24, w], col, '#28314e', 1.6);
      poly([24, -w + 0.7, tip, -w * 0.78 + 0.7, len - 2, 0, 24, 0], '#f7ffff');
      poly([26, 1, tip, 1, 26, w - 0.5], '#36396a48');
      poly([16, -4, 20, -8, 24, -8.8, 22, 0, 24, 8.8, 20, 8, 16, 4], '#ffcb3a', '#613720', 1.35);
    }
    function rotor(i, ghost) {
      const n = g.slots[i],
        b = Ring.blades[n],
        col = colors[n];
      domain(n, ghost);
      for (let j = 0; j < b.count; j++) {
        const a = g.angles[i] + (TAU * j) / b.count;
        const len = b.length,
          arc = len - 2,
          trail = n >= 4 ? 0.16 : 0.2;
        c.save();
        c.rotate(a);
        c.globalAlpha = ghost ? 0.3 : 1;
        const glow = c.createLinearGradient(0, 0, 0, arc * Math.sin(trail));
        glow.addColorStop(0, col + '8c');
        glow.addColorStop(1, col + '00');
        poly(
          [23, 1, arc, 0, arc * Math.cos(trail), arc * Math.sin(trail), 25, 25 * Math.sin(trail)],
          glow,
        );
        c.beginPath();
        c.arc(0, 0, arc, 0, trail);
        finish(null, col, 2.3);
        c.beginPath();
        c.arc(0, 0, arc, 0, trail * 0.5);
        finish(null, '#fff', 1);
        drawBladeShape(n, len, col);
        c.restore();
      }
    }
    function drawSlash(s) {
      const progress = 1 - s.left / s.max,
        fade = progress < 0.08 ? progress / 0.08 : s.left < 30 ? s.left / 30 : 1,
        col = colors[s.level],
        R = s.r * 0.94,
        tx = -R * 0.34,
        ty = R * 0.95;
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.a);
      c.globalAlpha = Math.max(0, Math.min(1, fade));
      // Soft outer crescent aura
      c.beginPath();
      c.moveTo(tx, -ty);
      c.quadraticCurveTo(R * 0.96, 0, tx, ty);
      c.quadraticCurveTo(R * 0.18, 0, tx, -ty);
      finish(col + '52', null, 0);
      // Tapered razor crescent moon body (both ends meet at needle-sharp points)
      c.beginPath();
      c.moveTo(tx, -ty);
      c.quadraticCurveTo(R * 0.86, 0, tx, ty);
      c.quadraticCurveTo(R * 0.34, 0, tx, -ty);
      finish(col, col, 1.6);
      // White-hot leading blade edge
      c.beginPath();
      c.moveTo(tx * 0.85, -ty * 0.82);
      c.quadraticCurveTo(R * 0.78, 0, tx * 0.85, ty * 0.82);
      c.quadraticCurveTo(R * 0.52, 0, tx * 0.85, -ty * 0.82);
      finish('#ffffffeb', null, 0);
      c.restore();
    }
    function hub(n) {
      const col = colors[n],
        b = Ring.blades[n],
        electric = n >= Ring.THUNDER,
        coreTop = electric ? ['#893dee', '#b84dff', '#e0289f'][n - Ring.THUNDER] : '#3c5271';
      dot(0, 2, 18, '#5a341d', '#4e2b1b', 2);
      dot(0, 0, 18, gradient(-18, 36, '#ffffb8', '#fdbb18', '#b55213'), '#653013', 1.8);
      dot(0, 0, 14, gradient(-14, 28, coreTop, '#18203b'), col, 2.4);
      text(String(b.damage), 0, -1, 17, '#fff', null);
      if (electric)
        poly([12, -25, 23, -25, 17, -18, 23, -18, 9, -4, 13, -15, 7, -15], '#fffa72', '#6437bd', 1.7);
    }
    function hero(danger) {
      at(Ring.bed.x, Ring.bed.y - hurt * 11, 1, () => {
        if (danger > 0) {
          const beat = (Math.sin(t * 13) + 1) / 2;
          at(0, 3, 1, () => {
            c.scale(1, 0.62);
            dot(0, 0, 48 + 3 * beat, '#ed34235a', '#fff1bf', 4);
            dot(0, 0, 48 + 3 * beat, null, '#e83b22', 2.4);
          });
        }
        c.rotate(hurt * Math.sin(t * 45) * 0.5);
        at(0, 15, 1, () => {
          c.scale(1, 0.22);
          dot(0, 0, 41, '#34582680');
        });
        if (hurt > 0) dot(0, 0, 32, '#ff624797');
        c.scale(1, 1 + 0.035 * Math.sin(t * 2.6));
        sprite(0, 0, 0, 76);
        if (hurt > 0) text('−1', 30, -17, 18, '#ff725b', dark, 3);
        else if (danger > 0) {
          at(44, -11, 1 + 0.08 * Math.sin(t * 13), () => {
            dot(0, 0, 10, '#e83b22', '#fff4c6', 2);
            rect(-1.7, -6, 3.4, 8, 1.6, '#fff');
            dot(0, 5, 1.8, '#fff');
          });
        } else
          for (let i = 0; i < 2; i++) {
            const q = (t * 0.58 + i * 0.5) % 1;
            c.globalAlpha = Math.sin(q * Math.PI);
            text('Z', 27 + 22 * q, -7 - 18 * q, 11 + q * 7, '#fff', '#27376e', 3);
          }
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
      if ((type === 'open' || type === 'merge') && data.level >= Ring.THUNDER) {
        shake = 0.4;
        flash = 0.46;
      }
      events.push(e);
    }
    function fx(e) {
      const u = e.age;
      if (e.type === 'chain') {
        if (u > 0.24) return;
        const tier = Math.max(0, (e.level || Ring.THUNDER) - Ring.THUNDER),
          [glowCol, coreCol, hitOuter, hitInner] = bolts[tier],
          alpha = 1 - u / 0.24;
        c.save();
        c.globalAlpha = alpha;
        for (let m = 0; m < e.nodes.length - 1; m++) {
          const a = e.nodes[m],
            b = e.nodes[m + 1],
            dx = b.x - a.x,
            dy = b.y - a.y,
            dist = Math.max(1, Math.hypot(dx, dy)),
            nx = -dy / dist,
            ny = dx / dist,
            steps = Math.max(3, Math.min(8, Math.round(dist / 22))),
            pts = [a.x, a.y];
          for (let k = 1; k < steps; k++) {
            const f = k / steps,
              jag = (6 + tier * 1.4) * Math.sin(k * 37 + m * 19 + Math.floor(t * 45));
            pts.push(a.x + dx * f + nx * jag, a.y + dy * f + ny * jag);
          }
          pts.push(b.x, b.y);
          poly(pts, null, glowCol + '66', 9.5 + tier * 1.4);
          poly(pts, null, hitOuter, 4.8 + tier * 0.8);
          poly(pts, null, hitInner, 2.6 + tier * 0.4);
          poly(pts, null, '#ffffff', 1.3);
        }
        for (let m = 1; m < e.nodes.length; m++) {
          const p = e.nodes[m];
          dot(p.x, p.y, 10 + u * 52, null, coreCol, 2.6 * alpha + 0.4);
          star(p.x, p.y, 16 * alpha + 4, '#ffffff');
        }
        c.restore();
        return;
      }
      if (e.type === 'hit') {
        if (e.chain || u > 0.17) return;
        const a = e.from,
          n = e.level,
          dx = e.x - a.x,
          dy = e.y - a.y;
        c.save();
        c.globalAlpha = 1 - u / 0.17;
        at(e.x, e.y, 1, () => {
          c.rotate(Math.atan2(dy, dx));
          for (let j = 0; j < 5; j++) {
            c.rotate(TAU / 5);
            poly([3 + u * 65, 0, 15 + u * 90, 1], null, j % 2 ? colors[n] : '#fff7b7', 2.7);
          }
        });
        star(e.x, e.y, 14, '#fffed3');
        c.restore();
        return;
      }
      if (e.type === 'bite') {
        if (u > 0.32) return;
        const q = u / 0.32;
        at(e.x + 15 * Math.sin(q * Math.PI), e.y - 9 * Math.sin(q * Math.PI), 1, () => {
          c.globalAlpha = Math.min(1, 3 * (1 - q));
          sprite(e.elite ? 3 : 1, 0, 0, e.elite ? 49 : 36);
        });
        return;
      }
      if (e.type === 'short') return;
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
      const n = drag ? g.slots[drag.i] : 0,
        b = n > 0 ? Ring.blades[n] : null;
      const msg = !b
        ? '拖动相同数字的剑合成'
        : b.mode === 'chain'
          ? '雷霆剑 · 伤害 ' + b.damage + ' · ' + b.extra + ' 目标闪电链'
          : b.mode === 'wave'
            ? '圣剑剑气 · 伤害 ' + b.damage + ' · 远程穿透'
            : '近战短剑 · 伤害 ' + b.damage + ' · ' + b.count + ' 刃';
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
        text(won ? '守住了！' : '被咬醒了', 0, -23, 32, '#ffdd51', bark, 6);
        text(won ? '十波全过   ' + clock : '撑到第 ' + g.wave + ' 波', 0, 21, 22, '#fff', bark, 4);
        text(
          '最高合成伤害  ' + (g.highest ? Ring.blades[g.highest].damage : '无'),
          0,
          63,
          17,
          '#fffbd7',
          bark,
          4,
        );
        const maxThunder = Math.max(0, ...g.slots.filter((n) => n >= Ring.THUNDER));
        text(
          '雷霆剑  ' +
            (!g.thunder
              ? '未获得'
              : maxThunder > Ring.THUNDER
                ? '已合成 · 伤害 ' + Ring.blades[maxThunder].damage
                : '已获得'),
          0,
          92,
          17,
          '#fffbd7',
          bark,
          4,
        );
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
          const danger = g.enemies.some((e) => e.hp > 0 && e.d > Ring.length - Ring.warning);
          road(danger);
          Ring.cells.forEach(tile);
          c.save();
          c.beginPath();
          const top = (hud + 23 * ui - cy) / s;
          const bottom = (actionY - 32 * ui - cy) / s;
          c.rect(-cx / s, top, w / s, bottom - top);
          c.clip();
          Ring.cells.forEach((p, i) => {
            if (g.slots[i] > 0) at(p.x, p.y, 1, () => rotor(i, drag?.i === i));
          });
          if (g.slashes) g.slashes.forEach(drawSlash);
          c.restore();
          Ring.cells.forEach((p, i) => {
            const n = g.slots[i];
            at(p.x, p.y, 1, () => {
              if (n === Ring.LOCK) lock(i, Ring.prices[g.bought], g.gold >= Ring.prices[g.bought]);
              if (n === Ring.CHEST) chest(i);
            });
          });
          hero(danger);
          for (const e of g.enemies) if (e.hp > 0) enemy(e);
          events.forEach(fx);
          Ring.cells.forEach((p, i) => {
            const n = g.slots[i];
            if (n > 0 && drag?.i !== i) at(p.x, p.y, 1, () => hub(n));
          });
          if (drag && g.slots[drag.i] > 0) {
            const n = g.slots[drag.i],
              p = Ring.cells[drag.target] || drag;
            dot(p.x, p.y, Ring.blades[n].reach, '#3effda25', '#fffec7', 2);
            if (drag.target >= 0 && g.slots[drag.target] >= 0)
              rect(p.x - 37, p.y - 37, 74, 74, 8, null, '#fffdd5', 4);
            at(drag.x, drag.y, 1.15, () => hub(n));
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
        (e) =>
          e.age <
          (e.type === 'hit' ? 0.18 : e.type === 'chain' ? 0.25 : e.type === 'short' ? 0.34 : 0.65),
      );
      flash = Math.max(0, flash - dt);
      hurt = Math.max(0, hurt - dt);
      shake = Math.max(0, shake - dt);
    }
    function reset() {
      events = [];
      shake = flash = hurt = 0;
    }
    const api = { draw, resize, button, controls, world, action, cellAt, safe, effect, reset };
    return api;
  };
})();
