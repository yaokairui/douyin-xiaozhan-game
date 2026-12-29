(() => {
  window.Ring.detail = (app) => {
    let press = null,
      drag = null;
    function cancel() {
      press = drag = null;
    }
    return {
      margin: 0.125,
      bottom: 0.105,
      touch: 'none',
      cancel,
      pointer(type, p, id) {
        const g = app.game;
        if (type === 'pointerdown' && !press && app.safe(p)) {
          press = { ...p, id, i: app.cellAt(p), value: g.slots[app.cellAt(p)] };
          return;
        }
        if (!press || press.id !== id) return;
        if (type === 'pointercancel' || !app.safe(p)) return cancel();
        const moved = Math.hypot(p.x - press.x, p.y - press.y) > 6;
        const target = app.cellAt(p);
        if ((moved || drag) && press.value > 0 && !g.end) drag = { i: press.i, target, ...app.world(p) };
        if (type !== 'pointerup') return;
        if (g.end) {
          if (!moved && app.action(press) && app.action(p)) app.restart();
        } else if (drag) Ring.drop(g, press.i, target, app.emit);
        else if (!moved && target === press.i && target >= 0 && press.value === g.slots[target]) {
          if (press.value === Ring.CHEST) Ring.open(g, target, app.emit);
          if (press.value === Ring.LOCK) Ring.unlock(g, target, app.emit);
        }
        cancel();
      },
      draw(v) {
        if (app.game.end) v.button('再来一局', press && app.action(press));
        else v.controls(drag);
      },
      drag: () => drag,
    };
  };
})();
