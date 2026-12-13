/* global __dirname, console */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname,
  '../../lib/cloudflare/turnstile/rails/assets/javascripts/cloudflare_turnstile_helper.js'), 'utf8');

function loadHelper(scriptUrl) {
  const page = { events: {}, scriptEvents: {}, widgets: [{ dataset: {}, childElementCount: 0 }], renders: 0, appended: 0 };
  const context = {
    console,
    document: {
      currentScript: { getAttribute: () => scriptUrl, nonce: 'nonce' },
      createElement: () => ({ addEventListener: (name, callback) => { page.scriptEvents[name] = callback; } }),
      head: { appendChild: (script) => { page.appended++; page.apiScript = script; assert.equal(script.nonce, 'nonce'); } },
      addEventListener: (name, callback) => { page.events[name] = callback; },
      querySelectorAll: () => page.widgets
    }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(source, context);
  page.renderWidget = (widget) => {
    page.renders++;
    widget.childElementCount = 1;
    widget.token = `token-${page.renders}`;
  };
  // Like the real api.js, ready() refuses to run when the script was loaded async or deferred.
  page.loadApi = () => {
    context.turnstile = {
      ready: () => {
        if (page.apiScript.async || page.apiScript.defer) {
          throw new Error('Remove async/defer from the Turnstile api.js script tag before using turnstile.ready()');
        }
      },
      render: page.renderWidget,
      remove: (widget) => {
        widget.childElementCount = 0;
        delete widget.token;
      }
    };
    if (page.scriptEvents.load) {
      page.scriptEvents.load();
    }
  };
  page.rerun = () => vm.runInContext(source, context);
  return page;
}

test('explicit widgets render once api.js loads and on subsequent Turbolinks visits', () => {
  const page = loadHelper('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
  assert.equal(page.renders, 0);
  page.loadApi();
  assert.equal(page.renders, 1);
  page.events['turbolinks:load']();
  assert.equal(page.renders, 1);
  page.widgets = [{ dataset: {}, childElementCount: 0 }];
  page.events['turbolinks:load']();
  assert.equal(page.renders, 2);
  page.rerun();
  assert.equal(page.appended, 1);
  assert.equal(page.renders, 2);
});

test('implicit mode leaves the first page load to Turnstile and renders after Turbo visits', () => {
  const page = loadHelper('https://challenges.cloudflare.com/turnstile/v0/api.js');
  page.loadApi();
  page.events.DOMContentLoaded?.();
  assert.equal(page.renders, 0);
  page.widgets = [{ dataset: {}, childElementCount: 0 }];
  page.events['turbo:render']();
  assert.equal(page.renders, 1);
});

test('a form inserted by an async Turbo Stream can get a Turnstile token', async () => {
  const page = loadHelper('https://challenges.cloudflare.com/turnstile/v0/api.js');
  const widget = { dataset: {}, childElementCount: 0 };
  const event = { detail: { render: () => Promise.resolve().then(() => { page.widgets = [widget]; }) } };
  page.widgets = [];
  page.loadApi();

  page.events['turbo:before-stream-render'](event);
  await event.detail.render();

  assert.ok(widget.token);
});

test('Turbo receives async stream render failures', async () => {
  const page = loadHelper('https://challenges.cloudflare.com/turnstile/v0/api.js');
  const failure = new Error('stream render failed');
  const event = { detail: { render: () => Promise.reject(failure) } };

  page.events['turbo:before-stream-render'](event);

  await assert.rejects(event.detail.render(), (error) => error === failure);
});

for (const [beforeCache, restore, explicit] of [
  ['turbo:before-cache', 'turbo:render', false],
  ['turbolinks:before-cache', 'turbolinks:load', true]
]) {
  test(`restoring a page via ${restore} requests a fresh Turnstile token`, () => {
    const scriptUrl = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    const page = loadHelper(explicit ? `${scriptUrl}?render=explicit` : scriptUrl);
    page.loadApi();
    if (!explicit) {
      page.renderWidget(page.widgets[0]);
    }
    const oldToken = page.widgets[0].token;
    assert.ok(oldToken);

    page.events[beforeCache]();
    page.widgets = page.widgets.map((widget) => ({ ...widget, dataset: { ...widget.dataset } }));
    page.events[restore]();

    const newToken = page.widgets[0].token;
    assert.ok(newToken);
    assert.notEqual(newToken, oldToken);
  });
}
