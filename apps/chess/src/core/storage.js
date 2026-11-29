'use strict';
/** Persistência local (perfil e tokens por servidor). Só guarda nome, rating e token; nunca senha. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MariaStorage = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  class MemoryStorage {
    constructor() { this.m = new Map(); }
    get(k) { return this.m.has(k) ? this.m.get(k) : null; }
    set(k, v) { this.m.set(k, String(v)); }
    remove(k) { this.m.delete(k); }
  }
  class WebStorage {
    constructor(ls) { this.ls = ls; }
    get(k) { try { return this.ls.getItem(k); } catch (_) { return null; } }
    set(k, v) { try { this.ls.setItem(k, String(v)); } catch (_) { /* armazenamento indisponível */ } }
    remove(k) { try { this.ls.removeItem(k); } catch (_) { /* ignora */ } }
  }
  /** Perfil: nome e rating informados pelo participante. */
  function profileOf(store) {
    const raw = store.get('maria.profile');
    if (!raw) return null;
    try { const p = JSON.parse(raw); return p && typeof p.name === 'string' ? p : null; } catch (_) { return null; }
  }
  const tokenKey = (serverKey) => 'maria.token.' + serverKey;
  return {
    MemoryStorage, WebStorage, profileOf,
    saveProfile(store, name, rating) { store.set('maria.profile', JSON.stringify({ name, rating })); },
    tokenOf: (store, serverKey) => store.get(tokenKey(serverKey)),
    saveToken: (store, serverKey, token) => store.set(tokenKey(serverKey), token),
    forgetToken: (store, serverKey) => store.remove(tokenKey(serverKey)),
  };
});
