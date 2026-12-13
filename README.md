# Cloudflare Turnstile Rails

[![Gem Version](https://img.shields.io/gem/v/cloudflare-turnstile-rails.svg?label=Gem&logo=rubygems&logoColor=white)](https://rubygems.org/gems/cloudflare-turnstile-rails)
[![Ruby](https://img.shields.io/badge/Ruby-2.6%20to%204.0-CC342D?logo=ruby&logoColor=white)](https://github.com/vkononov/cloudflare-turnstile-rails/blob/main/.github/workflows/test.yml)
[![Rails](https://img.shields.io/badge/Rails-5.0%20to%208.1-D30001?logo=rubyonrails&logoColor=white)](https://github.com/vkononov/cloudflare-turnstile-rails/blob/main/Appraisals)
[![Test Matrix](https://img.shields.io/github/actions/workflow/status/vkononov/cloudflare-turnstile-rails/test.yml?branch=main&label=Test%20Matrix&logo=github)](https://github.com/vkononov/cloudflare-turnstile-rails/actions/workflows/test.yml)
[![Lint](https://img.shields.io/github/actions/workflow/status/vkononov/cloudflare-turnstile-rails/lint.yml?branch=main&label=Lint&logo=github)](https://github.com/vkononov/cloudflare-turnstile-rails/actions/workflows/lint.yml)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/license/MIT)

Cloudflare Turnstile gem for Ruby on Rails with built-in Turbo and Turbolinks support and CSP compliance.

Supports **Rails 5.0 → latest** and **Ruby 2.6 → latest**, with the full Rails/Ruby matrix tested daily in CI.

> [!TIP]
> **Using Devise?** [devise-cloudflare-turnstile](https://github.com/vkononov/devise-cloudflare-turnstile) protects every Devise form (sign in, sign up, password reset, and more) with no changes to your Devise views or controllers. It is built on this gem and shares its configuration, so you can use both to protect Devise and non-Devise forms in the same app.

## Features

* **One‑line integration**: `<%= cloudflare_turnstile_tag %>` in views, `valid_turnstile?(model:)` in controllers — no extra wiring.
* **Turbo & Turbo Streams aware**: Automatically re‑initializes widgets on `turbo:render` and `turbo:before-stream-render`.
* **Legacy Turbolinks support**: Includes a helper for Turbolinks to handle remote form submissions with validation errors.
* **CSP nonce support**: Honours Rails' `content_security_policy_nonce` for secure inline scripts.
* **Rails Engine & Asset pipeline**: Ships a precompiled JS helper via Railtie — no manual asset setup.
* **Lightweight**: Pure Ruby/Rails with only `net/http` and `json` dependencies.


## Table of Contents

- [Getting Started](#getting-started)
  - [Installation](#installation)
  - [Frontend Integration](#frontend-integration)
  - [Backend Validation](#backend-validation)
  - [CSP Nonce Support](#csp-nonce-support)
  - [Turbo & Turbo Streams Support](#turbo--turbo-streams-support)
  - [Turbolinks Support](#turbolinks-support)
- [Internationalization (I18n)](#internationalization-i18n)
  - [Overriding Translations](#overriding-translations)
  - [Locale Fallbacks](#locale-fallbacks)
  - [Adding New Languages](#adding-new-languages)
  - [Available Translation Keys](#available-translation-keys)
- [Automated Testing of Your Integration](#automated-testing-of-your-integration)
- [Upgrade Guide](#upgrade-guide)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Contributing](#contributing)
- [License](#license)


## Getting Started

### Installation

* Add the gem to your Gemfile and bundle:

  ```ruby
  gem 'cloudflare-turnstile-rails'
  ```

* Run the following command to install the gem:

  ```bash
  bundle install
  ```

* Generate the default initializer:

  ```bash
  bin/rails generate cloudflare_turnstile:install
  ```

* Configure your **Site Key** and **Secret Key** in `config/initializers/cloudflare_turnstile.rb`:

  ```ruby
  Cloudflare::Turnstile::Rails.configure do |config|
    # Set your Cloudflare Turnstile Site Key and Secret Key.
    config.site_key   = ENV.fetch('CLOUDFLARE_TURNSTILE_SITE_KEY', nil)
    config.secret_key = ENV.fetch('CLOUDFLARE_TURNSTILE_SECRET_KEY', nil)
  end
  ```

  If you don't have Cloudflare Turnstile keys yet, you can use dummy keys for development and testing. See the [Automated Testing of Your Integration](#automated-testing-of-your-integration) section for more details.

  > For production use, you can obtain your keys from the Cloudflare dashboard. Follow the instructions in the [Cloudflare Turnstile documentation](https://developers.cloudflare.com/turnstile/get-started/) to create a new site key and secret key.

### Frontend Integration

* Include the widget in your views or forms:

   ```erb
   <%= cloudflare_turnstile_tag %>
   ```

  That's it! By default the widget auto-detects the visitor's `theme` and `language`.

* To match your app's design and locale, set defaults once in the initializer and they'll apply to every `cloudflare_turnstile_tag` automatically:

  ```ruby
  Cloudflare::Turnstile::Rails.configure do |config|
    config.default_data = {
      theme: 'light',
      language: 'en'
    }
  end
  ```

  Values may also be a proc, evaluated at render time — useful for following the current locale:

  ```ruby
  config.default_data = { language: -> { I18n.locale } }
  ```

* You can still override any default (or add extra options) on an individual tag via the `data:` option. Per-tag values take precedence over the configured defaults:

   ```erb
   <%= cloudflare_turnstile_tag data: { theme: 'dark' } %>
   ```

* To drop a configured default on a single tag (so its attribute isn't rendered at all), pass `nil` for that key:

   ```erb
   <%= cloudflare_turnstile_tag data: { theme: nil } %>
   ```

* For all available **data-**\* options (e.g., `action`, `cdata`, `theme`, etc.), refer to the official Cloudflare client-side rendering docs:
  [https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/#configuration-options](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/#configuration-options)
* **Supported locales** for the widget UI can be found here:
  [https://developers.cloudflare.com/turnstile/reference/supported-languages/](https://developers.cloudflare.com/turnstile/reference/supported-languages/)

### Backend Validation

#### Simple Validation

* To validate a Turnstile response in your controller, use either `valid_turnstile?` or `turnstile_valid?`. Both methods behave identically and return a `boolean`. The `model` parameter is optional:

  ```ruby
  if valid_turnstile?(model: @user)
    # Passed: returns true
  else
    # Failed: returns false, adds errors to @user.errors
    render :new, status: :unprocessable_entity
  end
  ```

* When **no model is provided** and verification fails, `valid_turnstile?` automatically sets `flash[:alert]` with the error message. This is useful for redirect-based flows:

  ```ruby
  def create
    if valid_turnstile?
      # Passed: no model needed
      redirect_to dashboard_path, notice: 'Success!'
    else
      # Failed: flash[:alert] is automatically set
      redirect_to contact_path
    end
  end
  ```

  The automatic message is a regular flash, so it survives exactly one redirect. If you **re-render the form** instead of redirecting, pass `flash: :now` to scope the message to that render, so it doesn't also appear on the next page the visitor opens:

  ```ruby
  def create
    if valid_turnstile?(flash: :now)
      # Passed: no message is set either way
      redirect_to dashboard_path, notice: 'Success!'
    else
      # Failed: flash.now[:alert] is automatically set
      render :new, status: :unprocessable_entity
    end
  end
  ```

  Passing a `model` is the other option for a re-rendered form: the failure goes to `model.errors` and no flash is set at all.

* You may also pass additional **siteverify** parameters (e.g., `secret`, `response`, `remoteip`, `idempotency_key`) supported by Cloudflare's API:
  [Cloudflare Server-Side Validation Parameters](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/#required-parameters)

  For example, to pass a custom remote IP address:

  ```ruby
  if valid_turnstile?(model: @user, remoteip: request.remote_ip)
    # Passed with custom IP verification
  else
    # Failed
    render :new, status: :unprocessable_entity
  end
  ```

* Requests to Cloudflare time out after 5 seconds to connect, read, or write, so a slow Cloudflare can't tie up your app's request threads for long. A timeout raises `Cloudflare::Turnstile::Rails::ConfigurationError`. To change the limits:

  ```ruby
  Cloudflare::Turnstile::Rails.configure do |config|
    config.open_timeout = 5  # connecting to siteverify
    config.read_timeout = 5  # reading the response
    config.write_timeout = 5 # sending the verification POST
  end
  ```

#### Advanced Validation

* To inspect the entire verification payload, use `verify_turnstile`. It returns a `VerificationResponse` object with detailed information:

  ```ruby
  result = verify_turnstile(model: @user)
  ```

  This method adds errors to the model if verification fails, but unlike `valid_turnstile?`, it does **not** automatically set flash messages. This gives you full control over error handling:

  ```ruby
  if result.success?
    # Passed
  else
    # Failed — handle errors yourself
    flash[:error] = "Custom message: #{result.errors.join(', ')}"
  end
  ```

* If your controller requires a specific action or hostname, check the corresponding fields returned by `verify_turnstile`. Use expected values from your application configuration. Set the action on the widget in the form:

  ```erb
  <%= cloudflare_turnstile_tag data: { action: 'signup' } %>
  ```

  In the controller, reject a failed verification or a mismatch before processing the signup:

  ```ruby
  result = verify_turnstile

  if result.success? &&
     result.action == 'signup' &&
     result.hostname == 'accounts.example.com'
    # Process the signup.
  else
    flash.now[:alert] = Cloudflare::Turnstile::Rails::ErrorMessage.default
    render :new, status: :unprocessable_entity
  end
  ```

  See [Cloudflare's enhanced validation example](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/#advanced-validation-techniques).

* A missing, malformed, or oversized token fails immediately with `missing-input-response` or `invalid-input-response`, without a request to Cloudflare. The `VerificationResponse` for these failures only has `success` and `error-codes`; it doesn't carry `hostname`, `challenge_ts`, or the other fields a real siteverify call returns.

* The `VerificationResponse` object contains the raw response from Cloudflare:

  ```ruby
  # Success:
  Cloudflare::Turnstile::Rails::VerificationResponse @raw = {
    'success' => true,
    'error-codes' => [],
    'challenge_ts' => '2025-05-19T02:52:31.179Z',
    'hostname' => 'example.com',
    'metadata' => { 'result_with_testing_key' => true }
  }

  # Failure:
  Cloudflare::Turnstile::Rails::VerificationResponse @raw = {
    'success' => false,
    'error-codes' => ['invalid-input-response'],
    'messages' => [],
    'metadata' => { 'result_with_testing_key' => true }
  }
  ```

* The following instance methods are available in `VerificationResponse`:

  ```plaintext
  action, cdata, challenge_ts, errors, hostname, metadata, raw, success?, to_h
  ```

### CSP Nonce Support

The `cloudflare_turnstile_tag` helper injects the Turnstile widget and accompanying JavaScript inline by default (honouring Rails' `content_security_policy_nonce`), so there's no need to allow `unsafe-inline` in your CSP.

### Turbo & Turbo Streams Support

All widgets will re‑initialize automatically on Turbo navigations (`turbo:render`) and on `<turbo-stream>` renders (`turbo:before-stream-render`) — no extra wiring needed.

### Turbolinks Support

If your Rails app still uses Turbolinks (rather than Turbo), you can add a small helper to your JavaScript pack so that remote form submissions returning HTML correctly display validation errors without a full page reload. Simply copy the file:

```plaintext
templates/shared/cloudflare_turbolinks_ajax_cache.js
```

Import the file from your application's JavaScript entrypoint, for example `app/javascript/packs/application.js`. Add `data-turnstile-ajax-cache` to each Rails UJS remote form whose validation response should replace the current page.

```erb
<%= form_for @book, remote: true, html: { data: { type: 'html', turnstile_ajax_cache: true } } do |form| %>
  <%= cloudflare_turnstile_tag %>
  <%= form.submit %>
<% end %>
```

Return a full HTML page when rendering validation errors. The helper restores that page via Turbolinks when the final response URL has the same origin as the current page.

## Internationalization (I18n)

Error messages are fully internationalized using Rails I18n. See [all languages](lib/cloudflare/turnstile/rails/locales) bundled with the gem.

### Overriding Translations

To customize error messages, add your own translations in your application's locale files:

```yaml
# config/locales/cloudflare_turnstile/en.yml
en:
  cloudflare_turnstile:
    errors:
      default: "Verification failed. Please try again."
      timeout_or_duplicate: "Session expired. Please try again."
```

Your application's translations take precedence over the gem's defaults.

### Locale Fallbacks

This gem respects Rails' built-in I18n fallback configuration. When `config.i18n.fallbacks = true`, Rails will try fallback locales (including `default_locale`) before using the gem's default message.

For example, with fallbacks enabled and a chain of `:pt → :es`, if a Portuguese translation is missing, Rails will automatically try Spanish before falling back to the gem's default message.

> **Note:** If you use regional locales (e.g., `:pt-BR`, `:zh-CN`), you should enable fallbacks. Without `config.i18n.fallbacks = true`, a locale like `:pt-BR` will **not** automatically fall back to `:pt`, and users will see the generic fallback message instead of the Portuguese translation.

### Adding New Languages

To add a language not bundled with the gem (e.g. Yoruba), create a new locale file:

```yaml
# config/locales/cloudflare_turnstile/yo.yml
yo:
  cloudflare_turnstile:
    errors:
      default: "A ko le jẹrisi pe o jẹ ènìyàn. Jọwọ gbìyànjú lẹ́ẹ̀kansi."
      missing_input_secret: "Kọkọrọ̀ ìkọkọ Turnstile kò sí."
      invalid_input_secret: "Kọkọrọ̀ ìkọkọ Turnstile kò bófin mu, kò sí, tàbí pé ó jẹ́ akọsọ ìdánwò pẹ̀lú ìdáhùn tí kì í ṣe ìdánwò."
      missing_input_response: "A kò fi ìdáhùn Turnstile ránṣẹ́."
      invalid_input_response: "Ìbáṣepọ̀ ìdáhùn Turnstile kò bófin mu."
      bad_request: "Ìbéèrè Turnstile kọjá àṣìṣe nítorí pé a kọ ọ̀ ní ọna tí kò tó."
      timeout_or_duplicate: "Àmì-ẹ̀rí Turnstile ti lo tẹlẹ̀ tàbí pé ó ti parí."
      internal_error: "Àṣìṣe inú Turnstile ṣẹlẹ̀ nígbà ìmúdájú ìdáhùn. Jọwọ gbìyànjú lẹ́ẹ̀kansi."
```

### Available Translation Keys

| Key                      | Cloudflare Error Code      | Description                         |
|--------------------------|----------------------------|-------------------------------------|
| `default`                | —                          | Fallback message for unknown errors |
| `missing_input_secret`   | `missing-input-secret`     | Secret key not configured           |
| `invalid_input_secret`   | `invalid-input-secret`     | Invalid or missing secret key       |
| `missing_input_response` | `missing-input-response`   | Response parameter not provided     |
| `invalid_input_response` | `invalid-input-response`   | Invalid response parameter          |
| `bad_request`            | `bad-request`              | Malformed request                   |
| `timeout_or_duplicate`   | `timeout-or-duplicate`     | Token expired or already used       |
| `internal_error`         | `internal-error`           | Cloudflare internal error           |

For more details on these error codes, see Cloudflare's [error codes reference](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/#error-codes-reference).

## Automated Testing of Your Integration

Cloudflare provides dummy sitekeys and secret keys for development and testing. You can use these to simulate every possible outcome of a Turnstile challenge without touching your production configuration. For future updates, see [https://developers.cloudflare.com/turnstile/troubleshooting/testing/](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).

### Dummy Sitekeys

| Sitekey                    | Description                     | Visibility |
|----------------------------|---------------------------------|------------|
| `1x00000000000000000000AA` | Always passes                   | visible    |
| `2x00000000000000000000AB` | Always fails                    | visible    |
| `1x00000000000000000000BB` | Always passes                   | invisible  |
| `2x00000000000000000000BB` | Always fails                    | invisible  |
| `3x00000000000000000000FF` | Forces an interactive challenge | visible    |

### Dummy Secret Keys

| Secret key                            | Description                          |
|---------------------------------------|--------------------------------------|
| `1x0000000000000000000000000000000AA` | Always passes                        |
| `2x0000000000000000000000000000000AA` | Always fails                         |
| `3x0000000000000000000000000000000AA` | Yields a "token already spent" error |

Use these dummy values in your **development** environment to verify all flows. Ensure you match a dummy secret key with its corresponding sitekey when calling `verify_turnstile`. Development tokens will look like `XXXX.DUMMY.TOKEN.XXXX`.

### Overriding Configuration in Tests

You may also directly override site or secret keys at runtime within individual tests or in setup blocks:

```ruby
Cloudflare::Turnstile::Rails.configuration.site_key   = '1x00000000000000000000AA'
Cloudflare::Turnstile::Rails.configuration.secret_key = '2x0000000000000000000000000000000AA'
```

### Controller Tests

As long as `config.auto_populate_response_in_test_env` is set to `true` (default) in `cloudflare_turnstile.rb` and you're using a dummy secret key that always passes, your existing controller tests will pass without changes.

If `config.auto_populate_response_in_test_env` is set to `false`, then you will need to manually include the `cf-turnstile-response` parameter in your test cases with any `value`. For example:

```ruby
post :create, params: { 'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX' }
```

This will ensure that the Turnstile response is included in the request, allowing your controller to validate it as expected.

### Feature/System Tests

Assuming you're using a dummy key, you can confirm that the Turnstile widget is rendered correctly in Minitest with:

```ruby
assert_selector "input[name='cf-turnstile-response'][value*='DUMMY']", visible: :all, wait: 5
```

Or, if using RSpec:

```ruby
expect(page).to have_selector("input[name='cf-turnstile-response'][value*='DUMMY']", visible: :all, wait: 5)
```

This will cause the browser to wait up to 5 seconds for the widget to appear.

## Upgrade Guide

This gem is fully compatible with Rails **5.0 and above**, and no special upgrade steps are required:

* **Simply update Rails** in your application as usual.
* Continue using the same `cloudflare_turnstile_tag` helper in your views and `valid_turnstile?` in your controllers.
* All Turbo, Turbo Streams, and Turbolinks integrations continue to work without changes.

If you run into any issues after upgrading Rails, please [open an issue](https://github.com/vkononov/cloudflare-turnstile-rails/issues) so we can address it promptly.

## Troubleshooting

**Explicit Rendering**
- If you've configured explicit mode (`config.render = 'explicit'`) but widgets still auto-render, override the default container class:

  ```erb
  <%= cloudflare_turnstile_tag class: nil %>
  ```

  or

  ```erb
  <%= cloudflare_turnstile_tag class: 'my-widget-class' %>
  ```

- By default Turnstile targets elements with the `cf-turnstile` class. For more details, see Cloudflare's [https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/#explicit-rendering](https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/#explicit-rendering).

**Custom Response Fields**

The gem filters `cf-turnstile-response` from Rails request logs. If you set `data-response-field-name` to a custom name such as `captcha_response`, add that name to `config/initializers/filter_parameter_logging.rb` to keep the token out of request logs.

```ruby
Rails.application.config.filter_parameters += [:captcha_response]
```

Pass `response: params[:captcha_response]` to the controller verification helper so it reads the custom field.

**CSP Nonce Issues**
- When using Rails' CSP nonces, make sure `content_security_policy_nonce` is available in your view context — otherwise the Turnstile script may be blocked.

**Server Validation Errors**
- When Cloudflare rejects a token, the verification helper adds an error to the model if one was supplied. See Cloudflare's [server-side error codes](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/#error-codes-reference).
- Cloudflare's [token reuse detection](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/#token-reuse-and-network-convergence) is eventually consistent. Closely spaced submissions of the same token can both pass verification. If your application requires at most one accepted submission per token, enforce that atomically across application instances before performing the protected operation.

> Still stuck? Check the Cloudflare Turnstile docs: [https://developers.cloudflare.com/turnstile/get-started/](https://developers.cloudflare.com/turnstile/get-started/)

## Development

### Setup

Install the Ruby dependencies, then the JavaScript dependencies used by the ESLint step:

```bash
bin/setup
npm install
```

### Running the Test Suite

[Appraisal](https://github.com/thoughtbot/appraisal) is used to run the full test suite against multiple Rails versions by generating separate Gemfiles and isolating each environment.

Execute **all** tests (unit, integration, system) across every Ruby & Rails combination:

```bash
bundle exec appraisal install
bundle exec appraisal rake test
```

> **CI Note:** The GitHub Action [.github/workflows/test.yml](https://github.com/vkononov/cloudflare-turnstile-rails/blob/main/.github/workflows/test.yml) runs this command on each Ruby/Rails combo and captures screenshots from system specs.

### Code Linting

Run RuboCop and ESLint together (autocorrecting by default, or pass `--no-fix` to only report):

```bash
bin/lint
```

> **CI Note:** We run `bin/lint --no-fix` via [.github/workflows/lint.yml](https://github.com/vkononov/cloudflare-turnstile-rails/blob/main/.github/workflows/lint.yml) on the latest Ruby only.

### Generating Rails Apps Locally

To replicate the integration examples on your machine, you can generate a Rails app directly from the template:

```bash
rails new test_app \
  --skip-git --skip-action-mailer --skip-active-record \
  --skip-action-cable --skip-sprockets --skip-javascript \
  -m templates/template.rb
```

Get the exact command from the `test/integration/` folder, where each integration test has a corresponding Rails app template. For example, to replicate the `test/integration/rails7_template_test.rb` test for Rails `v7.0.4`, run:

```bash
gem install rails -v 7.0.4

rails _7.0.4_ new test_app \
  --skip-git --skip-keeps \
  --skip-action-mailer --skip-action-mailbox --skip-action-text \
  --skip-active-record --skip-active-job --skip-active-storage \
  --skip-action-cable --skip-jbuilder --skip-bootsnap --skip-api \
  -m templates/template.rb
```

Then:

```bash
cd test_app
bin/rails server
```

This bootstraps an app preconfigured for Cloudflare Turnstile matching the versions under `test/integration/`.

## Contributing

Bug reports and pull requests are welcome on GitHub at https://github.com/vkononov/cloudflare-turnstile-rails.

## License

The gem is available as open source under the terms of the [MIT License](https://opensource.org/license/MIT).
