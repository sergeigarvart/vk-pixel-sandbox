/* =============================================================================
   Песочница: единый слой аналитики
   -----------------------------------------------------------------------------
   - загружает официальные коды Яндекс Метрики и VK Pixel (если заданы ID
     и autoLoad !== false);
   - если сниппеты уже стоят в index.html (ручной режим), находит готовые
     ym и _tmr и не загружает их повторно;
   - отправляет JS-события в оба счётчика;
   - складывает ecommerce-покупку в window.dataLayer (формат GA/Metrica,
     его же умеет читать пиксель VK при включённом сборе dataLayer);
   - ведёт локальную ленту событий для отладчика.

   Публичный API:
     SandboxAnalytics.track(name, params)
     SandboxAnalytics.purchase({ tariff, name, price, orderId? })
     SandboxAnalytics.getEvents()
     SandboxAnalytics.clearEvents()
     SandboxAnalytics.subscribe(fn)
     SandboxAnalytics.getUtm()
     SandboxAnalytics.diagnostics()
     SandboxAnalytics.config
   ========================================================================== */
(function (global) {
  'use strict';

  var cfg = global.SANDBOX_CONFIG || {};
  var CURRENCY = cfg.currency || 'RUB';
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var UTM_STORAGE_KEY = 'sandbox.utm';
  var MAX_EVENTS = 200;

  var events = [];
  var listeners = [];
  var eventSeq = 0;
  var counters = { metrica: false, vk: false };
  var utm = readUtm();

  global.dataLayer = global.dataLayer || [];

  /* ---------------------------------------------------------------- утилиты */

  function readUtm() {
    var found = {};
    var params;

    try {
      params = new URLSearchParams(global.location.search);
    } catch (error) {
      params = null;
    }

    if (params) {
      UTM_KEYS.forEach(function (key) {
        var value = params.get(key);
        if (value) found[key] = value;
      });
    }

    if (Object.keys(found).length) {
      try {
        global.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(found));
      } catch (error) {
        /* приватный режим — просто не запоминаем */
      }
      return found;
    }

    try {
      var saved = global.sessionStorage.getItem(UTM_STORAGE_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (error) {
      /* ignore */
    }

    return {};
  }

  function isObject(value) {
    return value !== null && typeof value === 'object';
  }

  function scalarParams(params) {
    var result = {};

    if (!isObject(params)) return result;

    Object.keys(params).forEach(function (key) {
      var value = params[key];

      if (typeof value === 'string') {
        result[key] = value.slice(0, 120);
      } else if (typeof value === 'number' && isFinite(value)) {
        result[key] = value;
      } else if (typeof value === 'boolean') {
        result[key] = value;
      } else if (Array.isArray(value)) {
        result[key] = value.join(',').slice(0, 120);
      }
    });

    return result;
  }

  function nowTime(ts) {
    try {
      return new Date(ts).toLocaleTimeString('ru-RU', { hour12: false });
    } catch (error) {
      return '';
    }
  }

  function emit(entry) {
    entry.id = 'evt-' + (++eventSeq);
    entry.time = nowTime(entry.at);
    entry.channels = entry.channels.length ? entry.channels : ['demo'];

    events.push(entry);
    if (events.length > MAX_EVENTS) events.shift();

    if (cfg.debug && global.console && global.console.debug) {
      global.console.debug('[sandbox]', entry.name, entry.params, entry.channels.join(', '));
    }

    listeners.slice().forEach(function (listener) {
      try {
        listener(entry);
      } catch (error) {
        if (global.console && global.console.warn) {
          global.console.warn('[sandbox] listener error', error);
        }
      }
    });
  }

  /* ------------------------------------------------------- загрузка счётчиков */

  /* Метрика уже на странице: сниппет создаёт ym-заглушку синхронно */
  function hasMetricaStub() {
    return typeof global.ym === 'function';
  }

  /* VK Pixel уже на странице: массив-очередь до загрузки code.js,
     затем объект с методом push */
  function hasVkQueue() {
    var queue = global._tmr;
    return !!queue && typeof queue.push === 'function';
  }

  /* Проверяем, не отправлен ли уже pageView для этого пикселя */
  function vkPageViewSent(id) {
    if (!Array.isArray(global._tmr)) return false;

    var wanted = String(id);

    for (var i = 0; i < global._tmr.length; i++) {
      var item = global._tmr[i];
      if (item && String(item.id) === wanted && item.type === 'pageView') return true;
    }

    return false;
  }

  /* Пиксель уже на странице: успел поставить #tmr-code или pageView в очередь */
  function vkInstalled() {
    if (document.getElementById('tmr-code')) return true;
    return vkPageViewSent(cfg.vkPixelId);
  }

  function loadMetrica(id) {
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () {
        (m[i].a = m[i].a || []).push(arguments);
      };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) {
        if (document.scripts[j].src === r) return;
      }
      k = e.createElement(t);
      a = e.getElementsByTagName(t)[0];
      k.async = 1;
      k.src = r;
      a.parentNode.insertBefore(k, a);
    })(global, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');

    var initOptions = {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
      webvisor: true,
      ecommerce: true,
      triggerEvent: true
    };

    if (Object.keys(utm).length) initOptions.params = utm;

    global.ym(id, 'init', initOptions);
    counters.metrica = true;
  }

  function loadVkPixel(id) {
    var _tmr = global._tmr || (global._tmr = []);

    _tmr.push({
      id: String(id),
      type: 'pageView',
      start: new Date().getTime()
    });

    (function (d, w, name) {
      if (d.getElementById(name)) return;
      var ts = d.createElement('script');
      ts.type = 'text/javascript';
      ts.async = true;
      ts.id = name;
      ts.src = 'https://top-fwz1.mail.ru/js/code.js';
      var insert = function () {
        var first = d.getElementsByTagName('script')[0];
        first.parentNode.insertBefore(ts, first);
      };
      if (w.opera === '[object Opera]') {
        d.addEventListener('DOMContentLoaded', insert, false);
      } else {
        insert();
      }
    })(document, global, 'tmr-code');

    counters.vk = true;
  }

  function init() {
    var problems = [];

    if (!cfg.metricaId && hasMetricaStub()) {
      problems.push('Метрика есть на странице, но metricaId не задан в config.js — цели не уйдут');
    }

    if (!cfg.vkPixelId && hasVkQueue()) {
      problems.push('VK Pixel есть на странице, но vkPixelId не задан в config.js');
    }

    if (cfg.metricaId) {
      if (hasMetricaStub()) {
        /* Сниппет уже в index.html — повторно не инициализируем */
        counters.metrica = true;
      } else if (cfg.autoLoad !== false) {
        loadMetrica(cfg.metricaId);
      } else {
        problems.push('Метрика: autoLoad=false, но в index.html нет кода счётчика');
      }
    }

    if (cfg.vkPixelId) {
      if (vkInstalled()) {
        /* Сниппет уже в index.html — повторно не загружаем */
        counters.vk = true;
      } else if (cfg.autoLoad !== false) {
        loadVkPixel(cfg.vkPixelId);
      } else {
        problems.push('VK Pixel: autoLoad=false, но в index.html нет кода пикселя');
      }
    }

    if (problems.length && global.console && global.console.warn) {
      problems.forEach(function (text) {
        global.console.warn('[sandbox] ' + text);
      });
    }

    var channels = [];
    if (counters.metrica) channels.push('metrica');
    if (counters.vk) channels.push('vk');

    emit({
      name: 'page_view',
      params: {
        path: global.location.pathname,
        referrer: document.referrer || 'direct',
        utm: Object.keys(utm).length ? utm : undefined
      },
      channels: channels,
      automatic: true,
      at: Date.now()
    });
  }

  /* -------------------------------------------------------------- отправка */

  function track(name, params) {
    if (!name) return;

    params = isObject(params) ? params : {};
    var channels = [];

    if (counters.metrica && typeof global.ym === 'function') {
      try {
        global.ym(cfg.metricaId, 'reachGoal', name, scalarParams(params));
        channels.push('metrica');
      } catch (error) {
        channels.push('metrica:error');
      }
    }

    if (counters.vk && hasVkQueue()) {
      try {
        global._tmr.push({
          id: String(cfg.vkPixelId),
          type: 'reachGoal',
          goal: name
        });
        channels.push('vk');
      } catch (error) {
        channels.push('vk:error');
      }
    }

    emit({
      name: name,
      params: params,
      channels: channels,
      at: Date.now()
    });
  }

  function purchase(details) {
    details = isObject(details) ? details : {};

    var orderId = details.orderId || ('SB-' + Date.now().toString(36).toUpperCase());
    var price = Number(details.price) || 0;
    var product = {
      id: details.tariff || 'demo',
      name: details.name || 'Демо-тариф',
      price: price,
      quantity: 1,
      category: 'demo-tariffs'
    };

    global.dataLayer.push({
      ecommerce: {
        currencyCode: CURRENCY,
        purchase: {
          actionField: {
            id: orderId,
            revenue: price
          },
          products: [product]
        }
      }
    });

    emit({
      name: 'ecommerce:purchase',
      params: {
        order_id: orderId,
        value: price,
        currency: CURRENCY,
        products: 1,
        tariff: product.id
      },
      channels: ['dataLayer'],
      at: Date.now()
    });

    track('purchase', {
      order_id: orderId,
      value: price,
      currency: CURRENCY,
      tariff: product.id
    });

    return orderId;
  }

  function diagnostics() {
    var manual = cfg.autoLoad === false;
    var connected = (counters.metrica ? 1 : 0) + (counters.vk ? 1 : 0);

    return {
      metricaId: cfg.metricaId || null,
      vkPixelId: cfg.vkPixelId || null,
      autoLoad: cfg.autoLoad !== false,
      delivery: manual ? 'manual' : 'auto',
      mode: connected === 2 ? 'full' : (connected === 1 ? 'partial' : 'demo'),
      metricaLoaded: typeof global.ym === 'function',
      metricaScript: !!document.querySelector('script[src*="mc.yandex.ru/metrika/tag.js"]'),
      vkScript: !!document.getElementById('tmr-code'),
      vkInstalled: vkInstalled(),
      vkReady: hasVkQueue(),
      vkQueue: Array.isArray(global._tmr) ? global._tmr.length : 0,
      dataLayer: Array.isArray(global.dataLayer) ? global.dataLayer.length : 0,
      utm: Object.assign({}, utm)
    };
  }

  function getEvents() {
    return events.slice();
  }

  function clearEvents() {
    events.length = 0;
    eventSeq = 0;
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return function () {};
    listeners.push(listener);
    return function () {
      var index = listeners.indexOf(listener);
      if (index !== -1) listeners.splice(index, 1);
    };
  }

  global.SandboxAnalytics = {
    config: cfg,
    track: track,
    purchase: purchase,
    getEvents: getEvents,
    clearEvents: clearEvents,
    subscribe: subscribe,
    getUtm: function () { return Object.assign({}, utm); },
    diagnostics: diagnostics
  };

  init();
})(window);
