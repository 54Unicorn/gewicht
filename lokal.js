// Speicher der eigenständigen App: ersetzt die Claude-Dienste durch IndexedDB auf dem Gerät.
// Es gibt keine Netzwerkzugriffe; alles bleibt im Browser.
(() => {
  const open = new Promise((ok, no) => {
    const r = indexedDB.open('gewicht', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('bilder'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  open.catch(() => {});
  const run = async (name, mode, work) => {
    const db = await open;
    return new Promise((ok, no) => {
      const t = db.transaction(name, mode), q = work(t.objectStore(name));
      const bad = () => { const e = t.error ?? q?.error; no({ code: e?.name === 'QuotaExceededError' ? (name === 'docs' ? 'quota_exceeded' : 'quota_or_state') : 'unavailable', message: String(e) }); };
      t.oncomplete = () => ok(q?.result); t.onabort = t.onerror = bad;
    });
  };
  const metadata = { fromCache: false, hasPendingWrites: false }, listeners = new Set();
  const changed = path => { for (const l of listeners) if (l.hit(path)) l.fire(); };
  const snap = (path, body) => ({ id: path.split('/').pop(), exists: body !== undefined, data: () => body, metadata });
  const listen = (hit, read, next, error) => {
    // Lesungen eines Zuhörers laufen nacheinander, damit nie ein älterer Stand zuletzt ankommt.
    let line = Promise.resolve();
    const l = { hit, fire: () => { line = line.then(read).then(next, e => error?.(e)); } };
    listeners.add(l); l.fire(); return () => listeners.delete(l);
  };
  const doc = path => ({
    id: path.split('/').pop(), path,
    get: async () => snap(path, await run('docs', 'readonly', s => s.get(path))),
    set: async data => { await run('docs', 'readwrite', s => s.put(JSON.parse(JSON.stringify(data)), path)); changed(path); },
    delete: async () => { await run('docs', 'readwrite', s => s.delete(path)); changed(path); },
    onSnapshot(next, error) { return listen(p => p === path, () => this.get(), next, error); },
    collection: name => collection(path + '/' + name),
  });
  const collection = path => {
    const pre = path + '/', own = p => p.startsWith(pre) && !p.slice(pre.length).includes('/');
    const get = async () => {
      const range = IDBKeyRange.bound(pre, pre + '\uffff'), out = [];
      await run('docs', 'readonly', s => { const c = s.openCursor(range); c.onsuccess = () => { const x = c.result; if (x) { if (own(x.key)) out.push(snap(x.key, x.value)); x.continue(); } }; });
      return { docs: out, size: out.length, empty: !out.length, metadata };
    };
    return { path, doc: id => doc(pre + id), get, onSnapshot: (next, error) => listen(own, get, next, error) };
  };
  const assets = {
    upload: async blob => { const id = crypto.randomUUID(), buf = await blob.arrayBuffer(); await run('bilder', 'readwrite', s => s.put({ type: blob.type || 'image/jpeg', buf }, id)); return { id }; },
    delete: async id => { await run('bilder', 'readwrite', s => s.delete(id)); return { deleted: true }; },
    list: async () => { const e = await navigator.storage?.estimate?.(); return { usage: { bytes: e?.usage ?? 0, maxBytes: 0 } }; },
  };
  window.lokal = {
    src: async id => { const x = await run('bilder', 'readonly', s => s.get(id)); if (!x) throw new Error('Foto fehlt'); return URL.createObjectURL(new Blob([x.buf], { type: x.type })); },
    save: async file => {
      if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
      const a = document.createElement('a'), u = URL.createObjectURL(file); a.href = u; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    },
  };
  window.claude = { use: async name => name === 'assets' ? open.then(() => assets) : name === 'user' ? { id: async () => 'ich' } : name === 'db' ? open.then(() => ({ doc, collection }), () => null) : null };

  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Safari und Home-Bildschirm haben getrennte Speicher. Darum zuerst installieren, dann eintragen.
  if (navigator.standalone === false) addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('dialog'); d.id = 'start';
    d.innerHTML = '<div class="box"><h2>Zuerst auf den Home-Bildschirm</h2><p>Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“. Öffne die App danach über das neue Symbol.</p><p class="soft">Safari und das Symbol speichern getrennt. Was du hier einträgst, fehlt dort.</p><button class="ghost">Trotzdem hier weitermachen</button></div>';
    d.querySelector('button').onclick = () => d.close(); document.body.append(d); d.showModal();
  });
})();
