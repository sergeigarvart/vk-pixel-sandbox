/* =============================================================================
   Песочница: интерфейс, форма, демо-оплата и панель отладки
   ========================================================================== */
(function () {
  'use strict';

  var A = window.SandboxAnalytics;
  if (!A) return;

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function parseParams(raw) {
    if (!raw) return {};
    try {
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function safeStorageGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (error) {
      /* ignore */
    }
  }

  function formatPrice(value) {
    try {
      return new Intl.NumberFormat('ru-RU').format(value);
    } catch (error) {
      return String(value);
    }
  }

  /* ------------------------------------------------------------ отладчик */

  var debugPanel = $('#debug-panel');
  var debugToggle = $('#debug-toggle');
  var debugList = $('#debug-list');
  var debugEmpty = $('#debug-empty');
  var debugCount = $('#debug-count');
  var debugConfig = $('#debug-config');
  var heroName = $('#hero-event-name');
  var heroTime = $('#hero-event-time');
  var heroStatus = $('.code-window__status');

  var debugOpen = safeStorageGet('sandbox.debug') === '1';

  function channelLabel(channel) {
    if (channel === 'metrica') return 'YM';
    if (channel === 'vk') return 'VK';
    if (channel === 'dataLayer') return 'DL';
    if (channel === 'metrica:error') return 'YM !';
    if (channel === 'vk:error') return 'VK !';
    return 'demo';
  }

  function addChip(parent, text, modifier) {
    var chip = document.createElement('span');
    chip.className = 'debug-chip' + (modifier ? ' debug-chip--' + modifier : '');
    chip.textContent = text;
    parent.appendChild(chip);
    return chip;
  }

  function makeEntry(entry) {
    var item = document.createElement('li');
    item.className = 'debug-item';

    var head = document.createElement('div');
    head.className = 'debug-item__head';

    var time = document.createElement('time');
    time.className = 'debug-item__time';
    time.textContent = entry.time || '';

    var name = document.createElement('code');
    name.className = 'debug-item__name';
    name.textContent = entry.name;

    var channels = document.createElement('span');
    channels.className = 'debug-item__channels';
    entry.channels.forEach(function (channel) {
      var modifier = channel === 'demo' ? 'demo' : channel.replace(':error', '-error');
      addChip(channels, channelLabel(channel), modifier);
    });

    head.appendChild(time);
    head.appendChild(name);
    head.appendChild(channels);
    item.appendChild(head);

    if (entry.automatic) {
      var auto = document.createElement('span');
      auto.className = 'debug-item__auto';
      auto.textContent = 'автоматическое событие';
      item.appendChild(auto);
    }

    var params = entry.params && Object.keys(entry.params).length ? entry.params : null;
    if (params) {
      var details = document.createElement('details');
      details.className = 'debug-item__details';
      var summary = document.createElement('summary');
      summary.textContent = 'параметры';
      var pre = document.createElement('pre');
      try {
        pre.textContent = JSON.stringify(params, null, 2);
      } catch (error) {
        pre.textContent = String(params);
      }
      details.appendChild(summary);
      details.appendChild(pre);
      item.appendChild(details);
    }

    return item;
  }

  function updateCount() {
    if (!debugCount) return;
    var total = A.getEvents().length;
    debugCount.textContent = total > 99 ? '99+' : String(total);
  }

  function addEntry(entry, flash) {
    if (!debugList) return;
    debugList.prepend(makeEntry(entry));
    if (debugEmpty) debugEmpty.hidden = true;
    updateCount();

    if (flash && heroName && heroTime) {
      heroName.textContent = entry.name;
      heroTime.textContent = entry.time || 'только что';
      if (heroStatus) {
        heroStatus.classList.remove('is-flash');
        void heroStatus.offsetWidth;
        heroStatus.classList.add('is-flash');
      }
    }
  }

  function renderAll() {
    if (!debugList) return;
    debugList.replaceChildren();
    var all = A.getEvents();
    all.forEach(function (entry) {
      debugList.prepend(makeEntry(entry));
    });
    if (debugEmpty) debugEmpty.hidden = all.length > 0;
    updateCount();

    var last = all[all.length - 1];
    if (last && heroName && heroTime) {
      heroName.textContent = last.name;
      heroTime.textContent = last.time || 'только что';
    }
  }

  function updateDiagnostics() {
    if (!debugConfig) return;
    var d = A.diagnostics();
    debugConfig.replaceChildren();

    addChip(debugConfig, d.metricaId ? 'Метрика ' + d.metricaId : 'Метрика не задана', d.metricaId ? 'ok' : 'miss');
    addChip(debugConfig, d.vkPixelId ? 'VK ' + d.vkPixelId : 'VK не задан', d.vkPixelId ? 'ok' : 'miss');
    addChip(debugConfig, 'ym ' + (d.metricaLoaded ? 'ok' : '—'), d.metricaLoaded ? 'ok' : 'miss');
    addChip(debugConfig, d.delivery === 'manual' ? 'подключение ручное' : 'подключение авто', 'ok');
    addChip(debugConfig, 'dataLayer ' + d.dataLayer, d.dataLayer ? 'ok' : 'miss');
    addChip(debugConfig, '_tmr ' + (d.vkInstalled ? 'ok' : '—'), d.vkInstalled ? 'ok' : 'miss');

    var utmKeys = Object.keys(d.utm || {});
    if (utmKeys.length) {
      addChip(debugConfig, 'UTM ' + utmKeys.length, 'utm');
    }
  }

  function setDebug(open) {
    if (!debugPanel || !debugToggle) return;
    debugOpen = !!open;
    debugPanel.hidden = !debugOpen;
    debugToggle.setAttribute('aria-expanded', String(debugOpen));
    safeStorageSet('sandbox.debug', debugOpen ? '1' : '0');
    if (debugOpen) {
      updateDiagnostics();
      updateCount();
    }
  }

  if (debugToggle) {
    debugToggle.addEventListener('click', function () {
      setDebug(!debugOpen);
    });
  }

  var debugClose = $('#debug-close');
  if (debugClose) {
    debugClose.addEventListener('click', function () {
      setDebug(false);
    });
  }

  var debugClear = $('#debug-clear');
  if (debugClear) {
    debugClear.addEventListener('click', function () {
      A.clearEvents();
      if (debugList) debugList.replaceChildren();
      if (debugEmpty) debugEmpty.hidden = false;
      updateCount();
      if (heroName) heroName.textContent = '—';
      if (heroTime) heroTime.textContent = 'лента очищена';
      updateDiagnostics();
    });
  }

  var debugCopy = $('#debug-copy');
  if (debugCopy) {
    debugCopy.addEventListener('click', function () {
      var text = JSON.stringify(A.getEvents(), null, 2);
      var done = function () {
        var previous = debugCopy.textContent;
        debugCopy.textContent = 'Скопировано ✓';
        window.setTimeout(function () {
          debugCopy.textContent = previous;
        }, 1400);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {
          fallbackCopy(text);
          done();
        });
      } else {
        fallbackCopy(text);
        done();
      }
    });
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
    } catch (error) {
      /* ignore */
    }
    document.body.removeChild(area);
  }

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && debugOpen && !document.querySelector('dialog[open]')) {
      setDebug(false);
    }
    if (event.ctrlKey && event.shiftKey && (event.key === 'D' || event.key === 'd')) {
      event.preventDefault();
      setDebug(!debugOpen);
    }
  });

  setDebug(debugOpen);
  renderAll();
  updateDiagnostics();

  A.subscribe(function (entry) {
    addEntry(entry, true);
    updateDiagnostics();
  });

  /* -------------------------------------------------------------- навигация */

  var navToggle = $('#nav-toggle');
  var siteNav = $('#site-nav');

  if (navToggle && siteNav) {
    navToggle.addEventListener('click', function () {
      var open = siteNav.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    });

    $$('a', siteNav).forEach(function (link) {
      link.addEventListener('click', function () {
        siteNav.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ------------------------------------------------------- действия и треки */

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var closeButton = target.closest('[data-close-dialog]');
    if (closeButton) {
      var dialog = closeButton.closest('dialog');
      if (dialog) dialog.close();
      return;
    }

    var openDebugButton = target.closest('[data-open-debug]');
    if (openDebugButton) {
      setDebug(true);
    }

    var actionButton = target.closest('[data-action]');
    if (actionButton) {
      handleAction(actionButton);
    }

    var buyButton = target.closest('.js-buy');
    if (buyButton) {
      openCheckout(buyButton);
    }

    var fireButton = target.closest('[data-fire]');
    if (fireButton) {
      A.track(
        fireButton.getAttribute('data-fire'),
        parseParams(fireButton.getAttribute('data-fire-params'))
      );
      fireButton.classList.add('is-fired');
      window.setTimeout(function () {
        fireButton.classList.remove('is-fired');
      }, 650);
    }

    var trackElement = target.closest('[data-track]');
    if (trackElement) {
      A.track(
        trackElement.getAttribute('data-track'),
        parseParams(trackElement.getAttribute('data-track-params'))
      );
    }

    var contactLink = target.closest('[data-contact]');
    if (contactLink) {
      A.track(contactLink.getAttribute('data-contact'), {
        channel: contactLink.getAttribute('data-contact-channel') || '',
        place: contactLink.getAttribute('data-contact-place') || ''
      });
    }
  });

  function handleAction(button) {
    var action = button.getAttribute('data-action');

    if (action === 'open-checkout') {
      openCheckout(button);
    } else if (action === 'go-form') {
      goToForm(false);
    } else if (action === 'focus-form') {
      goToForm(true);
    } else if (action === 'open-faq') {
      var firstFaq = $('.faq__item');
      if (firstFaq) {
        firstFaq.open = true;
        firstFaq.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }

  function goToForm(focus) {
    var section = $('#lead');
    if (!section) return;
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focus) {
      window.setTimeout(function () {
        var nameInput = $('#name');
        if (nameInput) nameInput.focus({ preventScroll: true });
      }, 450);
    }
  }

  /* -------------------------------------------------------------- скролл */

  var firedScroll = {};
  var scrollTicking = false;

  function checkScroll() {
    scrollTicking = false;
    var doc = document.documentElement;
    var max = doc.scrollHeight - window.innerHeight;
    if (max <= 0) return;
    var depth = Math.min(100, Math.round((window.scrollY / max) * 100));

    [25, 50, 75, 90].forEach(function (threshold) {
      if (depth >= threshold && !firedScroll[threshold]) {
        firedScroll[threshold] = true;
        A.track('scroll_' + threshold, { depth: threshold });
      }
    });
  }

  window.addEventListener('scroll', function () {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(checkScroll);
  }, { passive: true });

  window.addEventListener('load', checkScroll);

  /* -------------------------------------------------------- просмотр тарифов */

  var pricing = $('#pricing');
  if (pricing && 'IntersectionObserver' in window) {
    var pricingFired = false;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && !pricingFired) {
          pricingFired = true;
          A.track('pricing_view', { section: 'pricing' });
          observer.disconnect();
        }
      });
    }, { threshold: 0.35 });
    observer.observe(pricing);
  }

  /* ------------------------------------------------------------------ FAQ */

  $$('.faq__item').forEach(function (item) {
    item.addEventListener('toggle', function () {
      if (!item.open) return;
      A.track('faq_open', {
        question: (item.getAttribute('data-question') || '').slice(0, 80)
      });
    });
  });

  /* ------------------------------------------------------------- демо-оплата */

  var checkoutDialog = $('#checkout-dialog');
  var checkoutView = $('#checkout-view');
  var checkoutSuccess = $('#checkout-success');
  var checkoutName = $('#checkout-name');
  var checkoutPrice = $('#checkout-price');
  var checkoutOrder = $('#checkout-order');
  var checkoutConfirm = $('#checkout-confirm');
  var currentTariff = null;

  function openCheckout(button) {
    if (!checkoutDialog) return;

    var tariff = button.getAttribute('data-tariff') || 'demo';
    var name = button.getAttribute('data-name') || 'Демо-тариф';
    var price = Number(button.getAttribute('data-price')) || 0;

    currentTariff = { tariff: tariff, name: name, price: price };

    if (checkoutName) checkoutName.textContent = name;
    if (checkoutPrice) checkoutPrice.textContent = formatPrice(price) + ' ₽';
    if (checkoutView) checkoutView.hidden = false;
    if (checkoutSuccess) checkoutSuccess.hidden = true;
    if (checkoutConfirm) checkoutConfirm.disabled = false;

    if (typeof checkoutDialog.showModal === 'function') {
      checkoutDialog.showModal();
    } else {
      checkoutDialog.setAttribute('open', '');
    }

    A.track('begin_checkout', {
      tariff: tariff,
      value: price,
      currency: 'RUB'
    });
  }

  if (checkoutConfirm) {
    checkoutConfirm.addEventListener('click', function () {
      if (!currentTariff) return;
      checkoutConfirm.disabled = true;

      var orderId = A.purchase({
        tariff: currentTariff.tariff,
        name: currentTariff.name,
        price: currentTariff.price
      });

      if (checkoutOrder) checkoutOrder.textContent = orderId;
      if (checkoutView) checkoutView.hidden = true;
      if (checkoutSuccess) checkoutSuccess.hidden = false;
    });
  }

  if (checkoutDialog) {
    checkoutDialog.addEventListener('close', function () {
      currentTariff = null;
      if (checkoutView) checkoutView.hidden = false;
      if (checkoutSuccess) checkoutSuccess.hidden = true;
      if (checkoutConfirm) checkoutConfirm.disabled = false;
    });
    checkoutDialog.addEventListener('click', function (event) {
      if (event.target === checkoutDialog) checkoutDialog.close();
    });
  }

  var privacyDialog = $('#privacy-dialog');
  var privacyOpen = $('#privacy-open');

  if (privacyOpen && privacyDialog) {
    privacyOpen.addEventListener('click', function () {
      if (typeof privacyDialog.showModal === 'function') {
        privacyDialog.showModal();
      } else {
        privacyDialog.setAttribute('open', '');
      }
    });
  }

  if (privacyDialog) {
    privacyDialog.addEventListener('click', function (event) {
      if (event.target === privacyDialog) privacyDialog.close();
    });
  }

  /* ------------------------------------------------------------------ форма */

  var form = $('#lead-form');
  var nameInput = $('#name');
  var phoneInput = $('#phone');
  var consentInput = $('#consent');
  var errorName = $('#error-name');
  var errorPhone = $('#error-phone');
  var errorConsent = $('#error-consent');
  var leadSuccess = $('#lead-success');
  var leadSuccessId = $('#lead-success-id');
  var leadAgain = $('#lead-again');
  var formStarted = false;

  function normalizePhone(value) {
    var digits = String(value || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    if (digits.charAt(0) !== '7') digits = '7' + digits;
    return digits.slice(0, 11);
  }

  function formatPhone(value) {
    var digits = normalizePhone(value);
    if (!digits) return '';

    var result = '+7';
    if (digits.length > 1) result += ' (' + digits.slice(1, 4);
    if (digits.length >= 5) result += ') ' + digits.slice(4, 7);
    if (digits.length >= 8) result += '-' + digits.slice(7, 9);
    if (digits.length >= 10) result += '-' + digits.slice(9, 11);
    return result;
  }

  function maskPhone(digits) {
    if (!digits || digits.length < 11) return '***';
    return '+7 (***) ***-**-' + digits.slice(-2);
  }

  function setError(field, message) {
    var map = {
      name: [nameInput, errorName],
      phone: [phoneInput, errorPhone],
      consent: [consentInput, errorConsent]
    };
    var pair = map[field];
    if (!pair) return;
    if (pair[0]) pair[0].classList.toggle('is-invalid', Boolean(message));
    if (pair[1]) pair[1].textContent = message || '';
  }

  function clearErrors() {
    setError('name', '');
    setError('phone', '');
    setError('consent', '');
  }

  function saveLead(lead) {
    try {
      var raw = window.localStorage.getItem('sandbox.leads');
      var list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) list = [];
      list.push(lead);
      window.localStorage.setItem('sandbox.leads', JSON.stringify(list.slice(-20)));
    } catch (error) {
      /* localStorage может быть недоступен — заявка всё равно уходит в события */
    }
  }

  if (phoneInput) {
    phoneInput.addEventListener('input', function () {
      phoneInput.value = formatPhone(phoneInput.value);
      setError('phone', '');
    });
    phoneInput.addEventListener('blur', function () {
      if (phoneInput.value === '+7') phoneInput.value = '';
    });
  }

  if (nameInput) {
    nameInput.addEventListener('input', function () {
      setError('name', '');
    });
  }

  if (consentInput) {
    consentInput.addEventListener('change', function () {
      setError('consent', '');
    });
  }

  if (form) {
    form.addEventListener('focusin', function () {
      if (formStarted) return;
      formStarted = true;
      A.track('form_start', { form: 'lead' });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearErrors();

      var errors = [];
      var name = nameInput ? nameInput.value.trim() : '';
      var digits = normalizePhone(phoneInput ? phoneInput.value : '');
      var consent = consentInput ? consentInput.checked : false;

      if (name.length < 2) {
        errors.push('name');
        setError('name', 'Укажите имя — хотя бы 2 символа.');
      }

      if (digits.length !== 11) {
        errors.push('phone');
        setError('phone', 'Введите номер: +7 (999) 123-45-67.');
      }

      if (!consent) {
        errors.push('consent');
        setError('consent', 'Без согласия отправить нельзя.');
      }

      if (errors.length) {
        A.track('form_error', { form: 'lead', fields: errors });
        var first = errors[0];
        var focusMap = { name: nameInput, phone: phoneInput, consent: consentInput };
        if (focusMap[first]) focusMap[first].focus();
        return;
      }

      var leadId = 'LEAD-' + Date.now().toString(36).toUpperCase();

      saveLead({
        id: leadId,
        name: name,
        phone: maskPhone(digits),
        at: new Date().toISOString()
      });

      A.track('lead', {
        form: 'lead',
        lead_id: leadId,
        consent: true
      });

      if (leadSuccessId) leadSuccessId.textContent = leadId;
      if (form) form.hidden = true;
      if (leadSuccess) {
        leadSuccess.hidden = false;
        leadSuccess.setAttribute('tabindex', '-1');
        leadSuccess.focus({ preventScroll: true });
      }
    });
  }

  if (leadAgain) {
    leadAgain.addEventListener('click', function () {
      if (form) {
        form.reset();
        form.hidden = false;
      }
      clearErrors();
      if (leadSuccess) leadSuccess.hidden = true;
      if (nameInput) nameInput.focus();
    });
  }

  /* -------------------------------------------------------------------- год */

  var year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
