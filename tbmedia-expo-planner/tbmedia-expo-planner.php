<?php
/**
 * Plugin Name:       TBmedia Expo Planner
 * Description:       Interactive exhibition floor plan with hall drawing tools, zones, layers, 3D view and standalone page. Idea: Brunon Bielecki · code written with Claude.
 * Version:           1.0.1
 * Requires at least: 5.8
 * Requires PHP:      7.4
 * Author:            Brunon Bielecki (brunonbielecki@gmail.com)
 * Author URI:        https://github.com/brunonbielecki
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       tbmedia-expo-planner
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

// Only one copy of TBmedia Expo Planner can run at a time.
if ( defined( 'BOOTH_PLAN_VERSION' ) ) {
	add_action(
		'admin_notices',
		function () {
			echo '<div class="notice notice-warning"><p>' . esc_html__( 'Deactivate the other copy of TBmedia Expo Planner: only one can run at a time.', 'tbmedia-expo-planner' ) . '</p></div>';
		}
	);
	return;
}

define( 'BOOTH_PLAN_VERSION', '1.0.1' );
define( 'BOOTH_PLAN_FILE', __FILE__ );
define( 'BOOTH_PLAN_DIR', plugin_dir_path( __FILE__ ) );
define( 'BOOTH_PLAN_URL', plugin_dir_url( __FILE__ ) );
define( 'BOOTH_PLAN_CPT', 'booth_plan' );
define( 'BOOTH_PLAN_META', '_booth_plan_data' );

require BOOTH_PLAN_DIR . 'includes/bootstrap.php';

// Credit and support link, only on this plugin's admin screens.
add_filter( 'admin_footer_text', function ( $text ) {
	$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
	if ( ! $screen || 'booth_plan' !== $screen->post_type ) {
		return $text;
	}
	return 'TBmedia Expo Planner · Idea: Brunon Bielecki · code written with Claude · <a href="https://paypal.me/BrunonBielecki" target="_blank" rel="noopener">Support via PayPal</a>';
} );
