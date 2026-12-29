// Browser preview only. The platform converter supplies the official runtime.
(() => {
  if (window.dy) return;
  const listeners = new Set();
  function notify() {
    const scene = location.hash === '#detail' ? 'detail' : 'feed';
    listeners.forEach((fn) => fn({ visible: !document.hidden, scene }));
  }
  window.dy = {
    deferFeedReady: () => () => {},
    watchSafeArea(fn) {
      fn(null);
      return { unsubscribe() {} };
    },
    refreshSafeArea: () => null,
    onLifecycleChange(fn) {
      listeners.add(fn);
      notify();
    },
    offLifecycleChange(fn) {
      listeners.delete(fn);
    },
    enterDetail() {
      location.hash = 'detail';
    },
  };
  window.addEventListener('hashchange', notify);
  document.addEventListener('visibilitychange', notify);
})();
