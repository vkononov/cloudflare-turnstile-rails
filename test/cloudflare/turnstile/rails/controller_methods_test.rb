require 'test_helper'
require 'webmock/minitest'

require 'cloudflare/turnstile/rails/controller_methods'
require 'cloudflare/turnstile/rails/constants/cloudflare'
require 'cloudflare/turnstile/rails/constants/error_code'
require 'cloudflare/turnstile/rails/constants/error_message'
require 'cloudflare/turnstile/rails/verification'

module Cloudflare
  module Turnstile
    module Rails
      class ControllerMethodsTest < Minitest::Test # rubocop:disable Metrics/ClassLength
        include ControllerMethods

        # –– Dummy model with minimal .errors interface ––#
        class DummyErrors
          attr_reader :added

          def initialize
            @added = []
          end

          def add(attr, msg)
            @added << [attr, msg]
          end
        end

        class DummyModel
          attr_reader :errors

          def initialize
            @errors = DummyErrors.new
          end
        end

        FakeRequest = Struct.new(:flash)

        def setup
          @model = DummyModel.new
          @params = {}
          @flash = ActionDispatch::Flash::FlashHash.new
          singleton_class.define_method(:params) { @params }
          singleton_class.define_method(:request) { FakeRequest.new(@flash) }
        end

        def teardown
          super
          singleton_class.send(:remove_method, :params)
          singleton_class.send(:remove_method, :request)
        end

        def test_missing_response_adds_default_error
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::MISSING_INPUT_RESPONSE] })
          Verification.stub(:verify, fake) do
            result = verify_turnstile(model: @model)

            assert_equal fake, result
            assert_equal [[:base, ErrorMessage.default]], @model.errors.added
          end
        end

        def test_missing_secret_raises
          Rails.configuration.secret_key = nil
          err = assert_raises(ConfigurationError) { verify_turnstile(model: @model, response: 'tok') }
          assert_equal ErrorMessage.for(ErrorCode::MISSING_INPUT_SECRET), err.message
        end

        def test_successful_verification_returns_response
          fake = VerificationResponse.new({ 'success' => true })
          Verification.stub(:verify, fake) do
            result = verify_turnstile(model: @model)

            assert_equal fake, result
            assert_empty @model.errors.added
          end
        end

        def test_valid_turnstile_on_success
          fake = VerificationResponse.new({ 'success' => true })

          Verification.stub(:verify, fake) do
            assert valid_turnstile?(model: @model)
          end
        end

        def test_verification_failure_adds_default_error
          code = ErrorCode::TIMEOUT_OR_DUPLICATE
          message = ErrorMessage.default

          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [code]})
          Verification.stub(:verify, fake) do
            result = verify_turnstile(model: @model)

            refute_predicate result, :success?
            assert_equal [[:base, message]], @model.errors.added
          end
        end

        def test_valid_turnstile_on_failure
          code = ErrorCode::INVALID_INPUT_RESPONSE
          fake = VerificationResponse.new({'success' => false, 'error-codes' => [code]})

          Verification.stub(:verify, fake) do
            refute valid_turnstile?(model: @model)
          end
        end

        def test_valid_turnstile_rejects_an_action_from_a_different_form
          @params[Cloudflare::RESPONSE_FIELD_NAME] = 'submitted-response'
          stub_request(:post, Cloudflare::SITE_VERIFY_URL)
            .with(body: { 'secret' => 'test-secret', 'response' => 'submitted-response' })
            .to_return(body: { 'success' => true, 'action' => 'contact' }.to_json)

          refute valid_turnstile?(model: @model, secret: 'test-secret', expected: { action: 'signup' })
          assert_equal [[:base, ErrorMessage.default]], @model.errors.added
        end

        def test_verify_turnstile_passes_options_to_verify # rubocop:disable Metrics/MethodLength
          captured = {}
          fake = VerificationResponse.new({ 'success' => true })

          Verification.stub(:verify, lambda { |**opts|
            captured.merge!(opts)
            fake
          }) do
            verify_turnstile(
              model: @model, secret: 'sk', response: 'explicit', remoteip: '1.2.3.4', idempotency_key: 'my-key'
            )

            assert_equal 'sk', captured[:secret]
            assert_equal 'explicit', captured[:response]
            assert_equal '1.2.3.4', captured[:remoteip]
            assert_equal 'my-key', captured[:idempotency_key]
          end
        end

        def test_turnstile_valid_alias_success
          fake = VerificationResponse.new({ 'success' => true })
          Verification.stub(:verify, fake) do
            assert valid_turnstile?(model: @model)
            assert turnstile_valid?(model: @model)
          end
        end

        def test_turnstile_valid_alias_failure
          fake = VerificationResponse.new({'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE]})
          Verification.stub(:verify, fake) do
            refute valid_turnstile?(model: @model)
            refute turnstile_valid?(model: @model)
          end
        end

        def test_alias_points_to_same_implementation
          m1 = method(:valid_turnstile?)
          m2 = method(:turnstile_valid?)

          assert_equal m1.owner, m2.owner
          assert_equal m1.source_location, m2.source_location
        end

        def test_response_is_injected_from_params_when_not_provided
          captured = {}
          fake = VerificationResponse.new({ 'success' => true })

          Verification.stub(:verify, lambda { |**opts|
            captured.merge!(opts)
            fake
          }) do
            @params[Cloudflare::RESPONSE_FIELD_NAME] = 'param-from-params'
            result = verify_turnstile(model: @model)

            assert_equal fake, result
            assert_equal 'param-from-params', captured[:response]
          end
        end

        def test_valid_turnstile_sets_flash_alert_when_no_model_and_failure
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, fake) do
            valid_turnstile?

            assert_equal ErrorMessage.default, @flash[:alert]
          end
        end

        def test_valid_turnstile_alert_survives_into_the_next_request_by_default
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, fake) do
            valid_turnstile?
            @flash.sweep

            assert_equal ErrorMessage.default, @flash[:alert]
          end
        end

        def test_valid_turnstile_with_flash_now_still_shows_the_alert_on_this_request
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, fake) do
            valid_turnstile?(flash: :now)

            assert_equal ErrorMessage.default, @flash[:alert]
          end
        end

        def test_valid_turnstile_with_flash_now_drops_the_alert_before_the_next_request
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, fake) do
            valid_turnstile?(flash: :now)
            @flash.sweep

            assert_nil @flash[:alert]
          end
        end

        def test_valid_turnstile_flash_option_is_not_sent_to_cloudflare
          captured = {}
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, lambda { |**opts|
            captured.merge!(opts)
            fake
          }) do
            valid_turnstile?(flash: :now)

            refute_includes captured.keys, :flash
          end
        end

        def test_valid_turnstile_does_not_set_flash_when_model_provided
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, fake) do
            valid_turnstile?(model: @model)

            assert_empty @flash
            assert_equal [[:base, ErrorMessage.default]], @model.errors.added
          end
        end

        def test_valid_turnstile_with_flash_now_and_a_model_still_reports_on_the_model_only
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, fake) do
            valid_turnstile?(model: @model, flash: :now)

            assert_empty @flash
            assert_equal [[:base, ErrorMessage.default]], @model.errors.added
          end
        end

        def test_valid_turnstile_does_not_set_flash_on_success
          fake = VerificationResponse.new({ 'success' => true })

          Verification.stub(:verify, fake) do
            valid_turnstile?

            assert_empty @flash
          end
        end

        def test_verify_turnstile_never_sets_flash
          fake = VerificationResponse.new({ 'success' => false, 'error-codes' => [ErrorCode::INVALID_INPUT_RESPONSE] })

          Verification.stub(:verify, fake) do
            verify_turnstile

            assert_empty @flash
          end
        end
      end
    end
  end
end
