<?php
/**
 * Standalone plan page: full screen without the theme (TVs, kiosks, QR codes).
 * @package BoothPlan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$bplan_id = get_queried_object_id();
BoothPlan_Frontend::enqueue();
$bplan_html = BoothPlan_Frontend::render( $bplan_id, array(), 'page' );
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, follow">
<title><?php echo esc_html( get_the_title( $bplan_id ) . ' – ' . get_bloginfo( 'name' ) ); ?></title>
<?php
if ( function_exists( 'wp_site_icon' ) ) {
	wp_site_icon();
}
wp_print_styles( 'booth-plan' );
?>
</head>
<body class="bplan-body">
<main class="bplan-page">
	<header class="bplan-page__head">
		<h1 class="bplan-page__title"><?php echo esc_html( get_the_title( $bplan_id ) ); ?></h1>
		<a class="bplan-page__site" href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php echo esc_html( get_bloginfo( 'name' ) ); ?></a>
	</header>
	<?php
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- zbudowane i escapowane w render().
	echo $bplan_html;
	?>
</main>
<?php wp_print_scripts( 'booth-plan' ); ?>
</body>
</html>
