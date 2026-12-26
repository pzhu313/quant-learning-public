(() => {
  const packName = 'quant-study-downloaded-course';
  const courseUrl = new URL('./course.json', location.href).href;
  const canCache = window.isSecureContext && 'caches' in window && 'serviceWorker' in navigator;
  const registration = canCache
    ? navigator.serviceWorker.register('./study-worker.js', { updateViaCache: 'none' }).catch(() => null)
    : Promise.resolve(null);
  let promptEvent;
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
  });
  window.addEventListener('appinstalled', () => { promptEvent = null; });
  window.installStudyApp = async () => {
    if (promptEvent) {
      const pending = promptEvent;
      promptEvent = null;
      await pending.prompt();
      await pending.userChoice;
      return;
    }
    let message;
    if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
      message = '你已在独立窗口中使用量化自学。';
    } else if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      message = '在 Safari 中打开本页，点「分享」，选择「添加到主屏幕」，开启「作为网页 App 打开」，再点「添加」。';
    } else if (/Android/.test(navigator.userAgent)) {
      message = '请在 Chrome 中打开本页，点右上角菜单，选择「添加到主屏幕」或「安装应用」，确认添加。';
    } else {
      message = '用 Chrome 或 Edge 打开本页，在地址栏或浏览器菜单中选择安装应用。若在内置浏览器里阅读，请先复制网址到系统浏览器。';
    }
    document.getElementById('install-message').textContent = message;
    document.getElementById('install-help').showModal();
  };

  async function fetchPack() {
    const response = await fetch(courseUrl, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw Error('暂时无法读取课程。');
    const body = await response.json();
    if (!body.revision || !body.units?.length) throw Error('课程文件不完整。');
    return body;
  }
  async function cachedPack() {
    if (!canCache) return null;
    try {
      const cached = await caches.match(courseUrl, { cacheName: packName });
      return cached ? await cached.json() : null;
    } catch {
      return null;
    }
  }
  async function status() {
    const data = await cachedPack();
    return data
      ? { saved: true, bytes: new Blob([JSON.stringify(data)]).size, revision: data.revision, updated: data.updated }
      : { saved: false, bytes: 0 };
  }
  window.studyPack = {
    status,
    async read() {
      if (navigator.onLine === false) {
        const downloaded = await cachedPack();
        if (downloaded) return downloaded;
      }
      try {
        return await fetchPack();
      } catch (error) {
        const stored = await cachedPack();
        if (stored) return stored;
        throw error;
      }
    },
    async save() {
      if (!await registration) throw Error('当前浏览器未开放离线存储，请在系统浏览器中重试。');
      const ready = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise(resolve => setTimeout(() => resolve(null), 12000))
      ]);
      if (!ready) throw Error('离线组件未就绪，请刷新重试。');
      const data = await fetchPack();
      const cache = await caches.open(packName);
      await cache.put(courseUrl, new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
      return status();
    },
    async remove() {
      if (canCache) await caches.delete(packName);
    }
  };
})();
