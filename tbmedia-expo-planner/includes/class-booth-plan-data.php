<?php
/**
 * Plan data model: post type, defaults, sanitization and helpers.
 * @package BoothPlan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class BoothPlan_Data {

	const SHAPES     = array( 'circle', 'square', 'rect', 'triangle', 'hexagon', 'ellipse', 'diamond', 'octagon' );
	const MAX_LAYERS = 12;
	const MAX_BOOTHS = 2000;
	const MAX_ZONES  = 60;
	const MAX_HALL   = 400;
	const LABEL_ROTS = array( 'auto', 'h', 'v', 'd', 'd2', 'along' );

	/**
	 * Register the “Hall plans” post type.
	 */
	public static function register_post_type() {
		register_post_type(
			BOOTH_PLAN_CPT,
			array(
				'labels'              => array(
					'name'               => __( 'Hall plans', 'tbmedia-expo-planner' ),
					'singular_name'      => __( 'Hall plan', 'tbmedia-expo-planner' ),
					'menu_name'          => __( 'Hall plans', 'tbmedia-expo-planner' ),
					'add_new'            => __( 'Add plan', 'tbmedia-expo-planner' ),
					'add_new_item'       => __( 'Add new plan', 'tbmedia-expo-planner' ),
					'edit_item'          => __( 'Edit plan', 'tbmedia-expo-planner' ),
					'new_item'           => __( 'New plan', 'tbmedia-expo-planner' ),
					'view_item'          => __( 'View plan', 'tbmedia-expo-planner' ),
					'search_items'       => __( 'Search plans', 'tbmedia-expo-planner' ),
					'not_found'          => __( 'No plans yet.', 'tbmedia-expo-planner' ),
					'not_found_in_trash' => __( 'Trash is empty.', 'tbmedia-expo-planner' ),
					'all_items'          => __( 'All plans', 'tbmedia-expo-planner' ),
				),
				'public'              => false,
				'publicly_queryable'  => true,
				'exclude_from_search' => true,
				'show_ui'             => true,
				'show_in_menu'        => true,
				'show_in_nav_menus'   => false,
				'show_in_rest'        => false,
				'has_archive'         => false,
				'rewrite'             => array(
					'slug'       => 'booth-plan',
					'with_front' => false,
				),
				'menu_position'       => 25,
				'menu_icon'           => 'dashicons-grid-view',
				'supports'            => array( 'title' ),
				// Editors and administrators only.
				'capability_type'     => 'page',
				'map_meta_cap'        => true,
			)
		);
	}

	/**
	 * Default data structure.
	 * @return array
	 */
	public static function defaults() {
		return array(
			'bg'     => 0,
			'bgt'    => array(),
			'layers' => array(),
			'hall'   => array(),
			'scale'  => 0,
			'w'      => 1200,
			'h'      => 800,
			'zones'  => array(),
			'booths' => array(),
			'opts'   => self::default_opts(),
		);
	}

	/**
	 * Default display settings.
	 * @return array
	 */
	public static function default_opts() {
		return array(
			'labels'     => 'both',
			'align'      => 'center',
			'card_align' => 'left',
			'label_rot'  => 'auto',
			'view'       => 'flat',
			'font_title' => 'inherit',
			'font_title_custom' => '',
			'font_desc'  => 'inherit',
			'font_desc_custom' => '',
			'size_title' => '',
			'size_desc'  => '',
			'logo_pos'   => 'side',
			'card_layout' => 'vertical',
			'num_pos'    => 'above',
			'scalebar'   => 0,
			'dims'       => 0,
			'logo_fit'   => 'contain',
			'logo_size'  => '',
			'list'       => 1,
			'fullscreen' => 1,
			'height'     => '',
		);
	}

	/**
	 * Read plan data (always sanitized).
	 * @param int $post_id Plan ID.
	 * @return array
	 */
	public static function get( $post_id ) {
		$raw = get_post_meta( (int) $post_id, BOOTH_PLAN_META, true );
		if ( is_string( $raw ) && '' !== $raw ) {
			$decoded = json_decode( $raw, true );
			$raw     = is_array( $decoded ) ? $decoded : array();
		}
		if ( ! is_array( $raw ) ) {
			$raw = array();
		}
		return self::sanitize( $raw );
	}

	/**
	 * Full sanitization of plan data.
	 * @param mixed $raw Input.
	 * @return array
	 */
	public static function sanitize( $raw ) {
		$d   = self::defaults();
		$raw = is_array( $raw ) ? $raw : array();

		$d['bg'] = isset( $raw['bg'] ) ? absint( $raw['bg'] ) : 0;
		$d['w']  = self::clamp( isset( $raw['w'] ) ? $raw['w'] : 1200, 10, 50000, 1200 );
		// Scale: plan units per metre (0 = no scale).
		$sc         = isset( $raw['scale'] ) && is_numeric( $raw['scale'] ) ? (float) $raw['scale'] : 0;
		$d['scale'] = ( $sc > 0 && $sc < 1e6 ) ? round( $sc, 6 ) : 0;
		$d['h']  = self::clamp( isset( $raw['h'] ) ? $raw['h'] : 800, 10, 50000, 800 );

		$d['bgt']         = self::sanitize_bgt( isset( $raw['bgt'] ) ? $raw['bgt'] : null, $d['w'], $d['h'] );
		$d['layers']      = self::sanitize_layers( isset( $raw['layers'] ) && is_array( $raw['layers'] ) ? $raw['layers'] : array(), $d['w'], $d['h'] );
		$d['hall']        = self::sanitize_hall( isset( $raw['hall'] ) && is_array( $raw['hall'] ) ? $raw['hall'] : array(), $d['w'], $d['h'] );
		$opts             = isset( $raw['opts'] ) && is_array( $raw['opts'] ) ? $raw['opts'] : array();
		$d['opts']        = self::sanitize_opts( $opts );
		$d['zones']       = self::sanitize_zones( isset( $raw['zones'] ) && is_array( $raw['zones'] ) ? $raw['zones'] : array() );
		$zone_ids         = array_flip( wp_list_pluck( $d['zones'], 'id' ) );
		$booths           = isset( $raw['booths'] ) && is_array( $raw['booths'] ) ? $raw['booths'] : array();
		$d['booths']      = array();
		$used             = array();
		$max_pos          = max( $d['w'], $d['h'] ) * 3;

		foreach ( $booths as $b ) {
			if ( count( $d['booths'] ) >= self::MAX_BOOTHS ) {
				break;
			}
			if ( ! is_array( $b ) ) {
				continue;
			}

			$shape = isset( $b['shape'] ) && in_array( $b['shape'], self::SHAPES, true ) ? $b['shape'] : 'rect';

			$id = isset( $b['id'] ) ? sanitize_key( (string) $b['id'] ) : '';
			if ( '' === $id || ! preg_match( '/^[a-z]/', $id ) ) {
				$id = 'b' . ( '' === $id ? wp_generate_password( 8, false, false ) : $id );
				$id = sanitize_key( strtolower( $id ) );
			}
			$base = $id;
			$i    = 2;
			while ( isset( $used[ $id ] ) ) {
				$id = $base . '-' . $i;
				$i++;
			}
			$used[ $id ] = true;

			$w = self::clamp( isset( $b['w'] ) ? $b['w'] : 100, 0.5, 50000, 100 );
			$h = self::clamp( isset( $b['h'] ) ? $b['h'] : 70, 0.5, 50000, 70 );
			if ( 'circle' === $shape || 'square' === $shape ) {
				$h = $w;
			}

			$r = self::clamp( isset( $b['r'] ) ? $b['r'] : 0, -3600, 3600, 0 );
			$r = fmod( $r, 360 );
			if ( $r < 0 ) {
				$r += 360;
			}

			$color = isset( $b['color'] ) ? sanitize_hex_color( (string) $b['color'] ) : '';
			if ( ! $color ) {
				$color = '#2563eb';
			}

			$d['booths'][] = array(
				'id'    => $id,
				'shape' => $shape,
				'x'     => self::clamp( isset( $b['x'] ) ? $b['x'] : 0, -$max_pos, $max_pos, 0 ),
				'y'     => self::clamp( isset( $b['y'] ) ? $b['y'] : 0, -$max_pos, $max_pos, 0 ),
				'w'     => $w,
				'h'     => $h,
				'r'     => round( $r, 1 ),
				'num'   => self::text( isset( $b['num'] ) ? $b['num'] : '', 20 ),
				'name'  => self::text( isset( $b['name'] ) ? $b['name'] : '', 120 ),
				'desc'  => self::text( isset( $b['desc'] ) ? $b['desc'] : '', 1000, true ),
				'lname' => self::plan_name( isset( $b['lname'] ) ? $b['lname'] : '' ),
				'color' => strtolower( $color ),
				'logo'  => isset( $b['logo'] ) ? absint( $b['logo'] ) : 0,
				'link'  => isset( $b['link'] ) ? esc_url_raw( trim( (string) $b['link'] ) ) : '',
				'list'  => isset( $b['list'] ) ? ( empty( $b['list'] ) ? 0 : 1 ) : 1,
				'lrot'  => ( isset( $b['lrot'] ) && in_array( $b['lrot'], self::LABEL_ROTS, true ) ) ? $b['lrot'] : '',
				'zone'  => ( isset( $b['zone'] ) && isset( $zone_ids[ sanitize_key( (string) $b['zone'] ) ] ) ) ? sanitize_key( (string) $b['zone'] ) : '',
			);
		}

		return $d;
	}

	/**
	 * Position of the hall drawing on the plan (x, y, width, height in plan units). Empty array = fills the whole plan.
	 * @param mixed $t Data.
	 * @param float $W Plan width.
	 * @param float $H Plan height.
	 * @return array
	 */
	public static function sanitize_bgt( $t, $W, $H ) {
		if ( ! is_array( $t ) || ! isset( $t['w'], $t['h'] ) || ! is_numeric( $t['w'] ) || ! is_numeric( $t['h'] ) || $t['w'] <= 0 || $t['h'] <= 0 ) {
			return array();
		}
		$lim = max( $W, $H ) * 20;
		$w   = self::clamp( $t['w'], 1, $lim, 0 );
		$h   = self::clamp( $t['h'], 1, $lim, 0 );
		if ( $w <= 0 || $h <= 0 ) {
			return array();
		}
		return array(
			'x' => self::clamp( isset( $t['x'] ) ? $t['x'] : 0, -$lim, $lim, 0 ),
			'y' => self::clamp( isset( $t['y'] ) ? $t['y'] : 0, -$lim, $lim, 0 ),
			'w' => $w,
			'h' => $h,
			'r' => round( fmod( fmod( (float) self::clamp( isset( $t['r'] ) ? $t['r'] : 0, -3600, 3600, 0 ), 360 ) + 360, 360 ), 2 ),
		);
	}

	/**
	 * Extra drawing layers (images above the hall drawing).
	 * @return array List: id, img, name, t (x, y, w, h, r), op (opacity 0.05–1), pub (visible on the page).
	 */
	public static function sanitize_layers( $layers, $W, $H ) {
		$out  = array();
		$used = array();
		foreach ( (array) $layers as $l ) {
			if ( count( $out ) >= self::MAX_LAYERS ) {
				break;
			}
			if ( ! is_array( $l ) || empty( $l['img'] ) || ! absint( $l['img'] ) ) {
				continue;
			}
			$id = isset( $l['id'] ) ? sanitize_key( (string) $l['id'] ) : '';
			if ( '' === $id || ! preg_match( '/^[a-z]/', $id ) ) {
				$id = sanitize_key( 'l' . $id . wp_generate_password( 6, false, false ) );
			}
			while ( isset( $used[ $id ] ) ) {
				$id .= '-2';
			}
			$used[ $id ] = true;
			$t           = self::sanitize_bgt( isset( $l['t'] ) ? $l['t'] : null, $W, $H );
			$out[]       = array(
				'id'   => $id,
				'img'  => absint( $l['img'] ),
				'name' => self::text( isset( $l['name'] ) ? $l['name'] : '', 120 ),
				't'    => $t ? $t : array( 'x' => 0, 'y' => 0, 'w' => $W, 'h' => $H, 'r' => 0 ),
				'op'   => round( self::clamp( isset( $l['op'] ) ? $l['op'] : 1, 0.05, 1, 1 ), 2 ),
				'pub'  => isset( $l['pub'] ) ? ( empty( $l['pub'] ) ? 0 : 1 ) : 1,
			);
		}
		return $out;
	}

	/**
	 * Hall drawn in the editor: rooms (filled polygons) and walls (lines).
	 * @return array List: id, k (floor|wall), pts (list of [x, y]), c (color), wd (wall thickness), n (room name), op (opacity), cl (closed wall).
	 */
	public static function sanitize_hall( $items, $W, $H ) {
		$out    = array();
		$used   = array();
		$lim    = max( $W, $H ) * 3;
		$max_wd = max( 1, min( $W, $H ) * 0.2 );
		foreach ( (array) $items as $it ) {
			if ( count( $out ) >= self::MAX_HALL ) {
				break;
			}
			if ( ! is_array( $it ) || ! isset( $it['k'] ) || ! in_array( $it['k'], array( 'floor', 'wall' ), true ) ) {
				continue;
			}
			$k   = $it['k'];
			$pts = array();
			if ( isset( $it['pts'] ) && is_array( $it['pts'] ) ) {
				foreach ( $it['pts'] as $p ) {
					if ( count( $pts ) >= 500 ) {
						break;
					}
					if ( ! is_array( $p ) || ! isset( $p[0], $p[1] ) || ! is_numeric( $p[0] ) || ! is_numeric( $p[1] ) ) {
						continue;
					}
					$pts[] = array( self::clamp( $p[0], -$lim, $lim, 0 ), self::clamp( $p[1], -$lim, $lim, 0 ) );
				}
			}
			if ( count( $pts ) < ( 'floor' === $k ? 3 : 2 ) ) {
				continue;
			}
			$id = isset( $it['id'] ) ? sanitize_key( (string) $it['id'] ) : '';
			if ( '' === $id || ! preg_match( '/^[a-z]/', $id ) ) {
				$id = sanitize_key( 'h' . $id . wp_generate_password( 6, false, false ) );
			}
			$base = $id;
			$i    = 2;
			while ( isset( $used[ $id ] ) ) {
				$id = $base . '-' . $i;
				$i++;
			}
			$used[ $id ] = true;

			$color = isset( $it['c'] ) ? sanitize_hex_color( (string) $it['c'] ) : '';
			$out[] = array(
				'id'  => $id,
				'k'   => $k,
				'pts' => $pts,
				'c'   => strtolower( $color ? $color : ( 'wall' === $k ? '#334155' : '#e2e8f0' ) ),
				'wd'  => self::clamp( isset( $it['wd'] ) ? $it['wd'] : 4, 0.1, $max_wd, 4 ),
				'n'   => 'floor' === $k ? self::text( isset( $it['n'] ) ? $it['n'] : '', 80 ) : '',
				'op'  => round( self::clamp( isset( $it['op'] ) ? $it['op'] : 1, 0.1, 1, 1 ), 2 ),
				'cl'  => 'wall' === $k && ! empty( $it['cl'] ) && count( $pts ) >= 3 ? 1 : 0,
			);
		}
		return $out;
	}

	/** Name on the plan with manual line breaks: up to 6 lines, 200 characters. */
	public static function plan_name( $v ) {
		$v     = self::text( $v, 200, true );
		$lines = array_slice( array_filter( array_map( 'trim', preg_split( '/\r?\n/', $v ) ), 'strlen' ), 0, 6 );
		return implode( "\n", $lines );
	}

	/**
	 * Zones: title and color. Booths point to a zone by its id.
	 * @param array $zones Zones.
	 * @return array
	 */
	public static function sanitize_zones( $zones ) {
		$out  = array();
		$used = array();
		foreach ( $zones as $z ) {
			if ( count( $out ) >= self::MAX_ZONES ) {
				break;
			}
			if ( ! is_array( $z ) ) {
				continue;
			}
			$id = isset( $z['id'] ) ? sanitize_key( (string) $z['id'] ) : '';
			if ( '' === $id || ! preg_match( '/^[a-z]/', $id ) ) {
				$id = sanitize_key( 'z' . ( '' === $id ? wp_generate_password( 8, false, false ) : $id ) );
			}
			$base = $id;
			$i    = 2;
			while ( isset( $used[ $id ] ) ) {
				$id = $base . '-' . $i;
				$i++;
			}
			$used[ $id ] = true;

			$color = isset( $z['color'] ) ? sanitize_hex_color( (string) $z['color'] ) : '';
			$out[] = array(
				'id'    => $id,
				'name'  => self::text( isset( $z['name'] ) ? $z['name'] : '', 80 ),
				'color' => strtolower( $color ? $color : '#2563eb' ),
			);
		}
		return $out;
	}

	/**
	 * Booth color: zone color if it belongs to one, otherwise its own.
	 * @param array $b Booth.
	 * @param array $zones Zones indexed by id.
	 * @return string
	 */
	public static function booth_color( $b, $zones ) {
		if ( ! empty( $b['zone'] ) && isset( $zones[ $b['zone'] ] ) ) {
			return $zones[ $b['zone'] ]['color'];
		}
		return $b['color'];
	}

	/**
	 * Sanitize display settings.
	 * @param array $opts Settings.
	 * @return array
	 */
	public static function sanitize_opts( $opts ) {
		$def = self::default_opts();
		$out = $def;

		if ( isset( $opts['labels'] ) && in_array( $opts['labels'], array( 'both', 'num', 'none' ), true ) ) {
			$out['labels'] = $opts['labels'];
		}
		foreach ( array( 'align', 'card_align' ) as $k ) {
			if ( isset( $opts[ $k ] ) && in_array( $opts[ $k ], array( 'left', 'center', 'right' ), true ) ) {
				$out[ $k ] = $opts[ $k ];
			}
		}
		$stacks = self::font_stacks();
		foreach ( array( 'font_title', 'font_desc' ) as $k ) {
			if ( isset( $opts[ $k ] ) && isset( $stacks[ $opts[ $k ] ] ) ) {
				$out[ $k ] = $opts[ $k ];
			}
			$out[ $k . '_custom' ] = isset( $opts[ $k . '_custom' ] ) ? self::font_name( $opts[ $k . '_custom' ] ) : '';
		}
		$out['size_title'] = self::int_or_empty( isset( $opts['size_title'] ) ? $opts['size_title'] : '', 10, 60 );
		$out['size_desc']  = self::int_or_empty( isset( $opts['size_desc'] ) ? $opts['size_desc'] : '', 10, 36 );
		$out['logo_size']  = self::int_or_empty( isset( $opts['logo_size'] ) ? $opts['logo_size'] : '', 24, 320 );
		if ( isset( $opts['logo_pos'] ) && in_array( $opts['logo_pos'], array( 'side', 'above' ), true ) ) {
			$out['logo_pos'] = $opts['logo_pos'];
		}
		if ( isset( $opts['num_pos'] ) && in_array( $opts['num_pos'], array( 'above', 'inline' ), true ) ) {
			$out['num_pos'] = $opts['num_pos'];
		}
		if ( isset( $opts['card_layout'] ) && in_array( $opts['card_layout'], array( 'vertical', 'horizontal' ), true ) ) {
			$out['card_layout'] = $opts['card_layout'];
		}
		if ( isset( $opts['logo_fit'] ) && in_array( $opts['logo_fit'], array( 'contain', 'cover' ), true ) ) {
			$out['logo_fit'] = $opts['logo_fit'];
		}
		if ( isset( $opts['view'] ) && in_array( $opts['view'], array( 'flat', '3d' ), true ) ) {
			$out['view'] = $opts['view'];
		}
		if ( isset( $opts['label_rot'] ) && in_array( $opts['label_rot'], self::LABEL_ROTS, true ) ) {
			$out['label_rot'] = $opts['label_rot'];
		}
		foreach ( array( 'list', 'fullscreen', 'scalebar', 'dims' ) as $k ) {
			if ( isset( $opts[ $k ] ) ) {
				$out[ $k ] = empty( $opts[ $k ] ) ? 0 : 1;
			}
		}
		$out['height'] = isset( $opts['height'] ) ? self::css_len( $opts['height'] ) : '';

		return $out;
	}

	/**
	 * Fonts without downloading from external servers (GDPR): system stacks available on Windows, macOS, Android and Linux, the theme font or a custom one.
	 * @return array key => [name, font-family]
	 */
	public static function font_stacks() {
		return array(
			'inherit'   => array( __( 'Same as the page (theme font)', 'tbmedia-expo-planner' ), '' ),
			'system'    => array( __( 'System sans-serif', 'tbmedia-expo-planner' ), 'system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, "Helvetica Neue", Arial, sans-serif' ),
			'humanist'  => array( __( 'Humanist', 'tbmedia-expo-planner' ), 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans", source-sans-pro, sans-serif' ),
			'geometric' => array( __( 'Geometric', 'tbmedia-expo-planner' ), 'Avenir, "Avenir Next", Montserrat, Corbel, "URW Gothic", source-sans-pro, sans-serif' ),
			'rounded'   => array( __( 'Rounded', 'tbmedia-expo-planner' ), 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, Manjari, "Arial Rounded MT", "Arial Rounded MT Bold", Calibri, source-sans-pro, sans-serif' ),
			'condensed' => array( __( 'Narrow', 'tbmedia-expo-planner' ), '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", "Helvetica Neue Condensed", "Nimbus Sans Narrow", sans-serif-condensed, sans-serif' ),
			'slab'      => array( __( 'Slab serif', 'tbmedia-expo-planner' ), 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", "Sitka Small", serif' ),
			'serif'     => array( __( 'Serif', 'tbmedia-expo-planner' ), 'Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif' ),
			'mono'      => array( __( 'Technical (monospace)', 'tbmedia-expo-planner' ), 'ui-monospace, "Cascadia Code", "Source Code Pro", Menlo, Consolas, "DejaVu Sans Mono", monospace' ),
			'custom'    => array( __( 'Custom (font name from the theme)', 'tbmedia-expo-planner' ), '' ),
		);
	}

	/** Font family name: letters, digits, spaces, hyphens. */
	public static function font_name( $v ) {
		$v = preg_replace( '/[^\p{L}\p{N} _\-]/u', '', (string) $v );
		return self::cut( trim( preg_replace( '/\s+/u', ' ', $v ) ), 60 );
	}

	/** font-family for a setting (empty string = page font). */
	public static function font_css( $key, $custom ) {
		if ( 'custom' === $key ) {
			$n = self::font_name( $custom );
			return '' !== $n ? '"' . $n . '", system-ui, sans-serif' : '';
		}
		$stacks = self::font_stacks();
		return isset( $stacks[ $key ] ) ? $stacks[ $key ][1] : '';
	}

	/** Integer within a range or an empty string (= automatic). */
	public static function int_or_empty( $v, $min, $max ) {
		$v = trim( (string) $v );
		if ( '' === $v || ! is_numeric( $v ) ) {
			return '';
		}
		return (string) max( $min, min( $max, (int) round( (float) $v ) ) );
	}

	/**
	 * Safe CSS length (e.g. 70vh, 600px, 40rem). Empty = no limit.
	 * @param mixed $v Value.
	 * @return string
	 */
	public static function css_len( $v ) {
		$v = strtolower( trim( (string) $v ) );
		if ( '' === $v ) {
			return '';
		}
		if ( preg_match( '/^\d{1,5}$/', $v ) ) {
			return $v . 'px';
		}
		if ( preg_match( '/^\d{1,5}(\.\d{1,2})?(px|vh|dvh|svh|rem|em)$/', $v ) ) {
			return $v;
		}
		return '';
	}

	/**
	 * Number within a range.
	 */
	public static function clamp( $v, $min, $max, $fallback ) {
		if ( ! is_numeric( $v ) ) {
			return $fallback;
		}
		$v = (float) $v;
		if ( is_nan( $v ) || is_infinite( $v ) ) {
			return $fallback;
		}
		return round( max( $min, min( $max, $v ) ), 2 );
	}

	/**
	 * Plain text (no tags). Entities are decoded because every output escapes the data anyway.
	 */
	public static function text( $v, $len, $multiline = false ) {
		$v = is_scalar( $v ) ? (string) $v : '';
		$v = $multiline ? sanitize_textarea_field( $v ) : sanitize_text_field( $v );
		$v = wp_specialchars_decode( $v, ENT_QUOTES );
		return self::cut( $v, $len );
	}

	/**
	 * Multibyte-safe text truncation.
	 */
	public static function cut( $s, $len ) {
		if ( function_exists( 'mb_substr' ) ) {
			return mb_substr( $s, 0, $len );
		}
		return substr( $s, 0, $len );
	}

	/**
	 * Number format for SVG attributes (no trailing zeros, decimal point).
	 */
	public static function f( $n ) {
		$s = number_format( (float) $n, 2, '.', '' );
		$s = rtrim( rtrim( $s, '0' ), '.' );
		return ( '-0' === $s || '' === $s ) ? '0' : $s;
	}

	/**
	 * HEX color → [r, g, b].
	 */
	public static function rgb( $hex ) {
		$hex = ltrim( (string) $hex, '#' );
		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}
		if ( ! preg_match( '/^[0-9a-f]{6}$/i', $hex ) ) {
			return array( 37, 99, 235 );
		}
		return array( hexdec( substr( $hex, 0, 2 ) ), hexdec( substr( $hex, 2, 2 ) ), hexdec( substr( $hex, 4, 2 ) ) );
	}

	/**
	 * Readable text color on a given background.
	 */
	public static function text_color( $hex ) {
		list( $r, $g, $b ) = self::rgb( $hex );
		$lum               = ( 0.299 * $r + 0.587 * $g + 0.114 * $b ) / 255;
		return $lum > 0.62 ? '#111827' : '#ffffff';
	}

	/**
	 * Lighten (+) or darken (−) a color. $amt in -1..1.
	 */
	public static function shade( $hex, $amt ) {
		list( $r, $g, $b ) = self::rgb( $hex );
		$t                 = $amt < 0 ? 0 : 255;
		$p                 = abs( (float) $amt );
		$out               = '#';
		foreach ( array( $r, $g, $b ) as $c ) {
			$out .= str_pad( dechex( (int) round( ( $t - $c ) * $p + $c ) ), 2, '0', STR_PAD_LEFT );
		}
		return $out;
	}

	/**
	 * Image URL from an attachment (handles SVG, which has no thumbnails).
	 */
	public static function img_url( $id, $size = 'full' ) {
		$id = absint( $id );
		if ( ! $id ) {
			return '';
		}
		if ( 'image/svg+xml' === get_post_mime_type( $id ) ) {
			return (string) wp_get_attachment_url( $id );
		}
		// Images only: an ID of another file (PDF, archive) never reveals its address.
		if ( ! wp_attachment_is_image( $id ) ) {
			return '';
		}
		$src = wp_get_attachment_image_src( $id, $size );
		if ( $src && ! empty( $src[0] ) ) {
			return $src[0];
		}
		return (string) wp_get_attachment_url( $id );
	}

	/**
	 * SVG size read from viewBox or width/height.
	 * @param string $path File path.
	 * @return array{0:float,1:float}|null
	 */
	public static function svg_size( $path ) {
		if ( ! $path || ! is_readable( $path ) ) {
			return null;
		}
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		$head = file_get_contents( $path, false, null, 0, 16384 );
		if ( ! $head || ! preg_match( '/<svg\b[^>]*>/is', $head, $m ) ) {
			return null;
		}
		$tag = $m[0];
		if ( preg_match( '/viewBox\s*=\s*["\']\s*([-\d.eE]+)[\s,]+([-\d.eE]+)[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/i', $tag, $vb ) ) {
			$w = (float) $vb[3];
			$h = (float) $vb[4];
			if ( $w > 0 && $h > 0 ) {
				return array( $w, $h );
			}
		}
		$w = preg_match( '/\swidth\s*=\s*["\']\s*([\d.]+)\s*(px)?\s*["\']/i', $tag, $mw ) ? (float) $mw[1] : 0;
		$h = preg_match( '/\sheight\s*=\s*["\']\s*([\d.]+)\s*(px)?\s*["\']/i', $tag, $mh ) ? (float) $mh[1] : 0;
		if ( $w > 0 && $h > 0 ) {
			return array( $w, $h );
		}
		return null;
	}
}
