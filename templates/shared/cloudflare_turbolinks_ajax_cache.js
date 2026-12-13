(function() {
  'use strict';

  document.addEventListener('ajax:complete', function(event) {
    var form = event.target;
    var xhr = event.detail[0];
    var responseLocation, pageUrl, snapshot, contentType;

    if (form.tagName !== 'FORM' || !form.hasAttribute('data-turnstile-ajax-cache') || !xhr.responseURL) {
      return;
    }

    responseLocation = document.createElement('a');
    responseLocation.href = xhr.responseURL;

    if (responseLocation.protocol !== window.location.protocol || responseLocation.host !== window.location.host) {
      return;
    }

    contentType = (xhr.getResponseHeader('Content-Type') || '').split(';')[0].trim().toLowerCase();

    if (contentType !== 'text/html') {
      return;
    }

    pageUrl = window.location.href;
    snapshot = Turbolinks.Snapshot.wrap(xhr.response);
    Turbolinks.controller.cache.put(pageUrl, snapshot);
    Turbolinks.visit(pageUrl, {action: 'restore'});
  });
}());
