(() => {
  let music,
    started = false,
    last = -1;
  const clips = {};
  function play(a) {
    if (!a) return;
    try {
      a.play()?.catch((e) => {
        if (e.name !== 'AbortError') console.warn('播放受限', e.message);
      });
    } catch (e) {
      console.warn('音频不可用', e);
    }
  }
  function create(name, volume) {
    const a = new Audio('assets/' + name + '.mp3');
    a.volume = volume;
    a.onerror = () => console.warn('音频加载失败', name);
    return a;
  }
  Ring.sound = {
    begin() {
      if (!started) {
        try {
          music = create('forest', 0.29);
          music.loop = true;
          for (const name of ['open', 'hit', 'merge', 'bite'])
            clips[name] = create(name, name === 'hit' ? 0.26 : 0.85);
          started = true;
        } catch (e) {
          console.warn('音频初始化失败', e);
        }
      }
      if (music?.paused) play(music);
    },
    cue(name) {
      if (!started) return;
      if (name === 'hit') {
        const now = performance.now();
        if (now - last < 125) return;
        last = now;
      }
      const a = clips[name];
      if (a) {
        try {
          a.currentTime = 0;
        } catch (e) {
          console.warn('音频定位失败', e);
        }
        play(a);
      }
    },
    visibility(visible) {
      if (!started) return;
      if (visible) play(music);
      else {
        music.pause();
        Object.values(clips).forEach((a) => a.pause());
      }
    },
  };
})();
