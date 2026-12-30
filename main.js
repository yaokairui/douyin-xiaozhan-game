(() => {
  const ready = dy.deferFeedReady();
  const canvas = document.getElementById('game');
  const view = Ring.view(canvas);
  const key = 'ring-sleeper-v4';
  let visible = false,
    scene,
    wanted,
    loading = false,
    failed = false,
    snapshot = null;
  let frame = null,
    last = 0,
    lag = 0,
    saved = 0,
    reported = false,
    storage = true;
  function restore() {
    try {
      const g = JSON.parse(localStorage.getItem(key));
      if (Ring.resumable(g)) {
        for (const enemy of g.enemies) Object.assign(enemy, Ring.point(enemy.d));
        return g;
      }
    } catch (e) {
      console.warn('本地进度不可读，开始新局', e);
    }
    return Ring.start();
  }
  function save() {
    if (!storage) return;
    try {
      localStorage.setItem(key, JSON.stringify(app.game));
    } catch (e) {
      storage = false;
      console.warn('无法写入进度，本次继续在内存中运行', e);
    }
  }
  const app = {
    game: restore(),
    save,
    emit(type, p, data) {
      view.effect(type, p, data);
      Ring.sound.cue(type === 'chain' ? 'hit' : type);
    },
    restart() {
      app.game = Ring.start();
      view.reset();
      lag = 0;
      save();
    },
    world: (p) => view.world(p),
    safe: (p) => view.safe(p),
    action: (p) => view.action(p),
    cellAt: (p) => view.cellAt(p),
  };
  const scenes = { feed: Ring.feed(app) };
  function layout() {
    if (!scene) return;
    scene.cancel();
    view.resize(window.innerWidth, window.innerHeight, snapshot, scene);
  }
  function draw(time) {
    frame = null;
    if (!visible || !scene) return;
    const dt = last ? Math.min(0.15, Math.max(0, (time - last) / 1000)) : 0;
    last = time;
    lag += dt;
    const g = app.game;
    while (lag >= 1 / 60) {
      if (!loading && !failed) Ring.tick(g, 1 / 60, app.emit);
      lag -= 1 / 60;
    }
    view.draw(g, scene, dt, failed);
    if (!reported) {
      reported = true;
      ready();
    }
    if (time - saved >= 1000) {
      saved = time;
      save();
    }
    frame = requestAnimationFrame(draw);
  }
  function mount() {
    if (!visible) return;
    if (!scenes[wanted]) return requestDetail();
    scene = scenes[wanted];
    if (canvas.style) canvas.style.touchAction = scene.touch;
    snapshot = dy.refreshSafeArea();
    layout();
    if (frame === null) frame = requestAnimationFrame(draw);
  }
  function requestDetail() {
    if (loading) return;
    loading = true;
    // file: cannot load ES modules in standard browsers. The host uses a split import.
    const task =
      window.location?.protocol === 'file:'
        ? new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'scenes/detail.js';
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
          })
        : import('./scenes/detail.js');
    task
      .then(() => {
        scenes.detail = Ring.detail(app);
        loading = false;
        mount();
      })
      .catch((e) => {
        console.error('详情场景加载失败', e);
        loading = false;
        failed = true;
        scene = scenes.feed;
        layout();
        if (frame === null) frame = requestAnimationFrame(draw);
      });
  }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (e) => {
      if (!visible || !scene || loading || e.isPrimary === false) return;
      if (type === 'pointercancel') {
        scene.cancel();
        return;
      }
      if (type === 'pointerdown' && scene.touch === 'none') canvas.setPointerCapture?.(e.pointerId);
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const p = {
        x: ((e.clientX - rect.left) * innerWidth) / rect.width,
        y: ((e.clientY - rect.top) * innerHeight) / rect.height,
      };
      if (failed) {
        if (type === 'pointerup') {
          failed = false;
          mount();
        }
        return;
      }
      if (type === 'pointerdown' && view.safe(p)) Ring.sound.begin();
      scene.pointer(type, p, e.pointerId);
      if (type === 'pointerup') save();
    });
  }
  const sub = dy.watchSafeArea((next) => {
    snapshot = next;
    layout();
  });
  window.addEventListener('blur', () => scene?.cancel());
  window.addEventListener('resize', () => {
    snapshot = dy.refreshSafeArea();
    layout();
  });
  function lifecycle(state) {
    visible = state.visible;
    wanted = state.scene || 'feed';
    scene?.cancel();
    last = 0;
    failed = false;
    Ring.sound.visibility(visible);
    if (!visible) {
      save();
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    } else mount();
  }
  window.addEventListener('pagehide', (e) => {
    save();
    if (!e?.persisted) {
      sub.unsubscribe();
      dy.offLifecycleChange(lifecycle);
    }
  });
  dy.onLifecycleChange(lifecycle);
})();
