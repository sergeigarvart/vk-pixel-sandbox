/* =============================================================================
   Песочница: конфигурация счётчиков
   -----------------------------------------------------------------------------
   Вставьте свои ID. Пока оба поля пусты, лендинг работает в демо-режиме:
   события видны в отладчике, но внешние счётчики не загружаются.

   Два способа подключения:

   1. Автоматический (по умолчанию). Заполните ID ниже, оставьте
      autoLoad: true — analytics.js сам загрузит официальные скрипты.

   2. Ручной. Вставьте официальные сниппеты Метрики и VK Pixel прямо в
      index.html, пропишите те же ID ниже и поставьте autoLoad: false.
      Подробно: COUNTERS.md.

   Быстрая проверка без правки файла:
     ?ym=12345678&vk=987654321&debug=1

   ID счётчика Метрики и пикселя VK не являются секретами: они видны в коде
   страницы. Не храните здесь ключи API и пароли.
   ========================================================================== */
(function (global) {
  'use strict';

  var config = {
    /* Номер счётчика Яндекс Метрики, например 12345678 */
    metricaId: 114951473,

    /* ID пикселя VK Рекламы: числовой (987654321) или строковый
       в формате VK-RTRG-96471-KZ24cpR */
    vkPixelId: 3826481,

    /* true  — analytics.js сам загружает официальные скрипты;
       false — счётчики подключены вручную сниппетами в index.html,
               обёртка только отправляет цели в уже готовые ym и _tmr */
    autoLoad: false,

    /* true — писать события в консоль браузера */
    debug: true,

    /* Валюта для ecommerce. Трёхбуквенный код ISO 4217 */
    currency: 'RUB'
  };

  var params = new URLSearchParams(global.location.search);

  function readMetricaId(raw) {
    if (!raw) return null;
    var value = String(raw).trim();
    return /^\d{5,12}$/.test(value) ? Number(value) : null;
  }

  function readVkId(raw) {
    if (!raw) return null;
    var value = String(raw).trim();
    /* Современный ID пикселя: VK-RTRG-96471-KZ24cpR */
    if (/^VK-RTRG-\d+-[A-Za-z0-9]+$/i.test(value)) return value;
    /* Старый числовой ID */
    if (/^\d{5,12}$/.test(value)) return Number(value);
    return null;
  }

  var ymFromQuery = readMetricaId(params.get('ym'));
  var vkFromQuery = readVkId(params.get('vk'));

  if (ymFromQuery) config.metricaId = ymFromQuery;
  if (vkFromQuery) config.vkPixelId = vkFromQuery;
  if (params.get('autoload') === '0') config.autoLoad = false;
  if (params.get('autoload') === '1') config.autoLoad = true;
  if (params.get('debug') === '1') config.debug = true;
  if (params.get('debug') === '0') config.debug = false;

  global.SANDBOX_CONFIG = config;
})(window);
