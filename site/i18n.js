(function (global) {
  'use strict';

  const COOKIE = 'nebula_lang';
  const COOKIE_DAYS = 365;
  const SUPPORTED = ['en', 'fr'];
  const DEFAULT_LANG = 'en';

  let current = DEFAULT_LANG;

  function store() {
    if (!global.NEBULA_MESSAGES) global.NEBULA_MESSAGES = {};
    return global.NEBULA_MESSAGES;
  }

  function normalize(value) {
    const tag = String(value == null ? '' : value).trim().toLowerCase();
    if (!tag) return null;
    const base = tag.split(/[-_]/)[0];
    return SUPPORTED.indexOf(base) === -1 ? null : base;
  }

  function readCookie() {
    if (!global.document || typeof global.document.cookie !== 'string') return null;
    const parts = global.document.cookie.split(';');
    for (const part of parts) {
      const index = part.indexOf('=');
      if (index === -1) continue;
      if (part.slice(0, index).trim() !== COOKIE) continue;
      return decodeURIComponent(part.slice(index + 1).trim());
    }
    return null;
  }

  function writeCookie(lang) {
    if (!global.document) return;
    const expires = new Date(Date.now() + COOKIE_DAYS * 24 * 60 * 60 * 1000).toUTCString();
    global.document.cookie = `${COOKIE}=${encodeURIComponent(lang)}; Path=/; Max-Age=${COOKIE_DAYS * 86400}; Expires=${expires}; SameSite=Lax`;
  }

  function fromQuery() {
    if (!global.location || typeof global.location.search !== 'string') return null;
    try {
      return new global.URLSearchParams(global.location.search).get('lang');
    } catch {
      return null;
    }
  }

  function fromNavigator() {
    const nav = global.navigator;
    if (!nav) return null;
    const list = Array.isArray(nav.languages) && nav.languages.length ? nav.languages : [nav.language];
    for (const tag of list) {
      const lang = normalize(tag);
      if (lang) return lang;
    }
    return null;
  }

  function detect() {
    return normalize(fromQuery()) || normalize(readCookie()) || fromNavigator() || DEFAULT_LANG;
  }

  function t(key, lang) {
    const dictionaries = store();
    const chosen = normalize(lang) || current;
    const dict = dictionaries[chosen] || {};
    if (typeof dict[key] === 'string') return dict[key];

    const base = dictionaries[DEFAULT_LANG] || {};
    if (typeof base[key] === 'string') return base[key];

    return key;
  }

  function applyAttrs(element, spec) {
    for (const pair of String(spec).split(';')) {
      const [attr, key] = pair.split(':').map(part => part && part.trim());
      if (attr && key) element.setAttribute(attr, t(key));
    }
  }

  function apply(root) {
    const scope = root || global.document;
    if (!scope || typeof scope.querySelectorAll !== 'function') return;

    for (const element of scope.querySelectorAll('[data-i18n]')) {
      element.textContent = t(element.getAttribute('data-i18n'));
    }

    for (const element of scope.querySelectorAll('[data-i18n-html]')) {
      element.innerHTML = t(element.getAttribute('data-i18n-html'));
    }

    for (const element of scope.querySelectorAll('[data-i18n-attr]')) {
      applyAttrs(element, element.getAttribute('data-i18n-attr'));
    }

    const html = global.document.documentElement;
    if (html) {
      html.lang = current;
      const titleKey = html.getAttribute('data-i18n-title');
      if (titleKey) global.document.title = t(titleKey);
    }

    syncButtons(scope);
  }

  function syncButtons(root) {
    const scope = root || global.document;
    if (!scope || typeof scope.querySelectorAll !== 'function') return;
    for (const button of scope.querySelectorAll('[data-lang]')) {
      const active = normalize(button.getAttribute('data-lang')) === current;
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  function setLang(lang, options) {
    const persist = !options || options.persist !== false;
    current = normalize(lang) || DEFAULT_LANG;
    if (persist) writeCookie(current);
    if (global.document) apply(global.document);
    return current;
  }

  function wireSwitcher() {
    if (!global.document) return;
    for (const button of global.document.querySelectorAll('[data-lang]')) {
      button.addEventListener('click', () => {
        setLang(button.getAttribute('data-lang'));
      });
    }
  }

  function formatNumber(value, lang) {
    try {
      return new Intl.NumberFormat(normalize(lang) || current).format(value);
    } catch {
      return String(value);
    }
  }

  const api = {
    SUPPORTED,
    DEFAULT_LANG,
    detect,
    t,
    apply,
    setLang,
    wireSwitcher,
    formatNumber,
    get lang() {
      return current;
    }
  };

  function boot() {
    current = detect();
    wireSwitcher();
    apply(global.document);
  }

  global.NebulaI18n = api;

  if (global.document) {
    if (global.document.readyState === 'loading') {
      global.document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);

if (typeof module === 'object' && module.exports) {
  module.exports = typeof window !== 'undefined' ? window.NebulaI18n : globalThis.NebulaI18n;
}
