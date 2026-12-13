(function() {
  'use strict';

  var me, cfUrl, helper, nonce;

  function reinitializeTurnstile() {
    var elements, el, i;

    if (typeof turnstile !== 'undefined') {
      elements = document.querySelectorAll('.cf-turnstile');

      for (i = 0; i < elements.length; i++) {
        el = elements[i];

        if (!el.dataset.initialized && el.childElementCount === 0) {
          try {
            turnstile.render(el);
            el.dataset.initialized = 'true';
          }
          catch (e) {
            // eslint-disable-next-line no-console
            console.warn('cloudflare-turnstile-rails: turnstile.render failed', e);
          }
        }
      }
    }
  }

  function removeTurnstileBeforeCache() {
    var elements, el, i;

    if (typeof turnstile === 'undefined' || typeof turnstile.remove !== 'function') {
      return;
    }

    elements = document.querySelectorAll('.cf-turnstile');

    for (i = 0; i < elements.length; i++) {
      el = elements[i];

      if (el.childElementCount > 0) {
        turnstile.remove(el);
      }

      delete el.dataset.initialized;
    }
  }

  if (!window._turnstileHelperLoaded) {
    window._turnstileHelperLoaded = true;

    // read our data-attribute to know which CF script URL to use:
    me = document.currentScript;
    cfUrl = me.getAttribute('data-script-url');
    helper = document.createElement('script');
    helper.src = cfUrl;
    helper.async = true;
    helper.defer = true;

    /*
     * Use .nonce property instead of getAttribute('nonce') because browsers
     * hide the nonce attribute value from getAttribute() for security reasons
     */
    nonce = me.nonce;

    if (nonce) {
      helper.nonce = nonce;
    }

    // In implicit mode, Turnstile renders the initial page itself.
    if ((/[?&]render=explicit(&|$)/).test(cfUrl)) {
      helper.addEventListener('load', reinitializeTurnstile);
      document.addEventListener('DOMContentLoaded', reinitializeTurnstile);
    }

    document.head.appendChild(helper);

    // set up navigation hooks only once
    document.addEventListener('turbo:before-cache', removeTurnstileBeforeCache);
    document.addEventListener('turbolinks:before-cache', removeTurnstileBeforeCache);
    document.addEventListener('turbo:render', reinitializeTurnstile);
    document.addEventListener('turbolinks:load', reinitializeTurnstile);
    document.addEventListener('turbo:before-stream-render', function(event) {
      var orig = event.detail.render.bind(event.detail);

      event.detail.render = function() {
        return window.Promise.resolve(orig.apply(this, arguments)).then(reinitializeTurnstile);
      };
    });
  }

  // always try to render any containers already in the DOM
  reinitializeTurnstile();
}());
