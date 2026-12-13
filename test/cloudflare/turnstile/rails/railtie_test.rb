require 'test_helper'

require 'cloudflare/turnstile/rails/railtie'

module Cloudflare
  module Turnstile
    module Rails
      class RailtieTest < ActiveSupport::TestCase
        setup do
          %w[controller_methods helpers].each do |name|
            initializer = Railtie.initializers.find { |entry| entry.name == "cloudflare.turnstile.rails.#{name}" }
            initializer.run(nil)
          end
        end

        test 'defines controller_methods initializer' do
          names = Railtie.initializers.map(&:name)

          assert_includes names, 'cloudflare.turnstile.rails.controller_methods'
        end

        test 'defines helpers initializer' do
          names = Railtie.initializers.map(&:name)

          assert_includes names, 'cloudflare.turnstile.rails.helpers'
        end

        test 'ControllerMethods get mixed into ActionController::Base' do
          ActiveSupport.run_load_hooks(:action_controller, ActionController::Base)

          assert_includes ActionController::Base.included_modules, ControllerMethods
        end

        test 'Helpers get mixed into ActionView::Base' do
          ActiveSupport.run_load_hooks(:action_view, ActionView::Base)

          assert_includes ActionView::Base.included_modules, Helpers
        end
      end
    end
  end
end
