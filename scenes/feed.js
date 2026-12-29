(() => {
  window.Ring.feed = (app) => {
    let down = null,
      last = null;
    function cancel() {
      down = null;
    }
    return {
      margin: 0.16,
      bottom: 0.155,
      touch: 'pan-y',
      cancel,
      pointer(type, p, id) {
        if (type === 'pointerdown' && !down && app.safe(p)) {
          down = { ...p, id, time: performance.now() };
          return;
        }
        if (!down || down.id !== id) return;
        if (!app.safe(p) || type === 'pointercancel' || Math.hypot(p.x - down.x, p.y - down.y) > 9)
          return cancel();
        if (type !== 'pointerup') return;
        const now = performance.now(),
          start = down;
        cancel();
        if (
          now - start.time > 500 ||
          (last && now - last.time < 280 && Math.hypot(last.x - p.x, last.y - p.y) < 20)
        )
          return;
        last = { ...p, time: now };
        if (app.action(start) && app.action(p)) {
          app.save();
          return dy.enterDetail();
        }
        const i = app.boxAt(start);
        if (i >= 0 && app.boxAt(p) === i) Ring.open(app.game, i, app.emit);
      },
      draw(v) {
        v.button('守住他！', down && app.action(down));
      },
    };
  };
})();
