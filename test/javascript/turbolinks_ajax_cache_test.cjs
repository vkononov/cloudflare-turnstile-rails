/* global __dirname, URL, EventTarget, CustomEvent */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../templates/shared/cloudflare_turbolinks_ajax_cache.js'), 'utf8');
const pageUrl = 'https://example.com/books/new';

function completeRemoteRequest({ optedIn, responseURL }) {
  const snapshots = new Map();
  const visits = [];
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
      Snapshot: { wrap: (html) => html },
      controller: { cache: { put: (url, snapshot) => snapshots.set(url, snapshot) } },
      visit: (url, options) => visits.push({ url, action: options.action })
    }
  });

  const html = '<p>Title cannot be blank</p>';
  const response = { responseURL, response: html, getResponseHeader: () => 'text/html; charset=utf-8' };
  const form = { tagName: 'FORM', hasAttribute: (name) => optedIn && name === 'data-turnstile-ajax-cache' };
  const event = new CustomEvent('ajax:complete', { detail: [response] });
  Object.defineProperty(event, 'target', { value: form });
  listeners.dispatchEvent(event);

  return { snapshot: snapshots.get(pageUrl), visits };
}

test('restores same-origin validation HTML from a form that opts in', () => {
  const result = completeRemoteRequest({ optedIn: true, responseURL: 'https://example.com/books' });

  assert.equal(result.snapshot, '<p>Title cannot be blank</p>');
  assert.deepEqual(result.visits, [{ url: pageUrl, action: 'restore' }]);
});

test('keeps unrelated, cross-origin, and unverifiable HTML out of the current page', () => {
  for (const request of [
    { optedIn: false, responseURL: 'https://example.com/books' },
    { optedIn: true, responseURL: 'https://forms.example.net/books' },
    { optedIn: true, responseURL: 'http://example.com/books' },
    { optedIn: true, responseURL: '' }
  ]) {
    assert.deepEqual(completeRemoteRequest(request), { snapshot: undefined, visits: [] });
  }
});
