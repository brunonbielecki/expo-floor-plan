<?php
/**
 * Loads the plugin.
 *
 * @package BoothPlan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once BOOTH_PLAN_DIR . 'includes/class-booth-plan-data.php';
require_once BOOTH_PLAN_DIR . 'includes/class-booth-plan-svg.php';
require_once BOOTH_PLAN_DIR . 'includes/class-booth-plan-labels.php';
require_once BOOTH_PLAN_DIR . 'includes/class-booth-plan-frontend.php';

if ( is_admin() ) {
	require_once BOOTH_PLAN_DIR . 'includes/class-booth-plan-admin.php';
}

add_action( 'init', array( 'BoothPlan_Data', 'register_post_type' ) );
BoothPlan_Frontend::init();

if ( is_admin() ) {
	BoothPlan_Admin::init();
}

/**
 * Activation: register the post type and flush rewrite rules.
 */
function booth_plan_activate() {
	BoothPlan_Data::register_post_type();
	flush_rewrite_rules();
}
register_activation_hook( BOOTH_PLAN_FILE, 'booth_plan_activate' );

/**
 * Deactivation: flush rewrite rules (data stays in the database).
 */
function booth_plan_deactivate() {
	unregister_post_type( BOOTH_PLAN_CPT );
	flush_rewrite_rules();
}
register_deactivation_hook( BOOTH_PLAN_FILE, 'booth_plan_deactivate' );

/**
 * Template function for themes: echo booth_plan( 12 );
 * @param int $id Plan ID.
 * @param array $atts Attributes as in the shortcode.
 * @return string
 */
function booth_plan( $id, $atts = array() ) {
	BoothPlan_Frontend::enqueue();
	return BoothPlan_Frontend::render( (int) $id, (array) $atts );
}
