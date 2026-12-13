/* global __dirname, URL, EventTarget, CustomEvent */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../templates/shared/cloudflare_turbolinks_ajax_cache.js'), 'utf8');
const pageUrl = 'https://example.com/books/new';

const validationHtml = '<p>Title cannot be blank</p>';

function completeRemoteRequest(responseURL, html = validationHtml) {
  const snapshots = new Map();
  const visits = [];
  let renderedHtml;
  const view = { getSnapshot: () => ({}), markAsPreview: () => {} };
  const location = new URL(pageUrl);
  const listeners = new EventTarget();
  vm.runInNewContext(source, {
    document: {
      addEventListener: listeners.addEventListener.bind(listeners),
      createElement: () => ({
        set href(value) { this.url = new URL(value, pageUrl); },
        get host() { return this.url.host; },
        get protocol() { return this.url.protocol; }
      })
    },
    window: { location },
    Turbolinks: {
      Snapshot: { wrap: (html) => ({ html, isCacheable: () => !html.includes('content="no-cache"') }) },
      SnapshotRenderer: {
        render: (delegate, callback, currentSnapshot, snapshot) => {
          renderedHtml = snapshot.html;
          callback();
          delegate.viewRendered();
        }
      },
      controller: {
        view,
        cache: { put: (url, snapshot) => snapshots.set(url, snapshot.html) },
        viewWillRender: () => {},
        viewInvalidated: () => {},
        notifyApplicationAfterRender: () => {},
        pageLoaded: () => {}
      },
      visit: (url, options) => visits.push({ url, action: options.action })
    }
  });

  const response = { responseURL, response: html, getResponseHeader: () => 'text/html; charset=utf-8' };
  const event = new CustomEvent('ajax:complete', { detail: [response] });
  listeners.dispatchEvent(event);

  return { snapshot: snapshots.get(pageUrl), visits, renderedHtml };
}

test('restores same-origin validation HTML after a remote request', () => {
  const result = completeRemoteRequest('https://example.com/books');

  assert.equal(result.snapshot, validationHtml);
  assert.deepEqual(result.visits, [{ url: pageUrl, action: 'restore' }]);
});

test('keeps cross-origin and unverifiable HTML out of the current page', () => {
  for (const responseURL of [
    'https://forms.example.net/books',
    'http://example.com/books',
    'https://example.com:8443/books',
    ''
  ]) {
    assert.deepEqual(completeRemoteRequest(responseURL), { snapshot: undefined, visits: [], renderedHtml: undefined });
  }
});

test('displays no-cache validation HTML without retaining a snapshot', () => {
  const html = '<meta name="turbolinks-cache-control" content="no-cache">' + validationHtml;

  assert.deepEqual(completeRemoteRequest('https://example.com/books', html), {
    snapshot: undefined,
    visits: [],
    renderedHtml: html
  });
});
