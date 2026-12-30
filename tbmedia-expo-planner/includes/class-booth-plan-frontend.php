<?php
/**
 * Displaying the plan: [booth_plan id="X"] shortcode, standalone page, assets.
 * @package BoothPlan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class BoothPlan_Frontend {

	/** Instance counter on the page (unique IDs). */
	private static $count = 0;

	public static function init() {
		add_action( 'init', array( __CLASS__, 'register_assets' ) );
		add_action( 'init', array( __CLASS__, 'register_shortcode' ) );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'maybe_enqueue' ) );
		add_filter( 'template_include', array( __CLASS__, 'template' ), 99 );
	}

	public static function register_assets() {
		wp_register_style( 'booth-plan', BOOTH_PLAN_URL . 'assets/public/plan.css', array(), BOOTH_PLAN_VERSION );
		wp_register_script( 'booth-plan-labels', BOOTH_PLAN_URL . 'assets/public/labels.js', array(), BOOTH_PLAN_VERSION, true );
		wp_register_script( 'booth-plan', BOOTH_PLAN_URL . 'assets/public/plan.js', array( 'booth-plan-labels' ), BOOTH_PLAN_VERSION, true );
	}

	public static function register_shortcode() {
		add_shortcode( 'booth_plan', array( __CLASS__, 'shortcode' ) );
	}

	public static function enqueue() {
		wp_enqueue_style( 'booth-plan' );
		wp_enqueue_script( 'booth-plan' );
	}

	/**
	 * Enqueue CSS early when the post contains the shortcode (no flash of unstyled content).
	 */
	public static function maybe_enqueue() {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		if ( isset( $_GET['et_fb'] ) ) {
			self::enqueue();
			return;
		}
		if ( is_singular() ) {
			$post = get_post();
			if ( $post && has_shortcode( (string) $post->post_content, 'booth_plan' ) ) {
				self::enqueue();
			}
		}
	}

	/**
	 * Shortcode.
	 * @param array|string $atts Attributes.
	 * @return string
	 */
	public static function shortcode( $atts ) {
		$atts = shortcode_atts(
			array(
				'id'         => 0,
				'labels'   => '',
				'list'      => '',
				'full_screen' => '',
				'height'   => '',
				'align' => '',
				'description_align' => '',
				'label_rotation' => '',
				'view'      => '',
			),
			$atts,
			'booth_plan'
		);
		self::enqueue();
		return self::render( absint( $atts['id'] ), $atts );
	}

	/**
	 * Convert shortcode attributes into settings.
	 */
	private static function merge_opts( $opts, $atts ) {
		$yes = array( 'yes', '1', 'true', 'on' );
		$no  = array( 'no', '0', 'false', 'off' );

		if ( ! empty( $atts['labels'] ) ) {
			$v   = sanitize_title( $atts['labels'] );
			$map = array(
				'number'    => 'num',
				'numbers'   => 'num',
				'full'      => 'both',
				'nr'        => 'num',
				'num'       => 'num',
				'none'      => 'none',
				'both'      => 'both',
			);
			if ( isset( $map[ $v ] ) ) {
				$opts['labels'] = $map[ $v ];
			}
		}
		foreach ( array( 'list' => 'list', 'full_screen' => 'fullscreen' ) as $att => $key ) {
			if ( isset( $atts[ $att ] ) && '' !== $atts[ $att ] ) {
				$v = strtolower( trim( (string) $atts[ $att ] ) );
				if ( in_array( $v, $yes, true ) ) {
					$opts[ $key ] = 1;
				} elseif ( in_array( $v, $no, true ) ) {
					$opts[ $key ] = 0;
				}
			}
		}
		$amap = array(
			'left'   => 'left',
			'center' => 'center',
			'right'  => 'right',
		);
		foreach ( array( 'align' => 'align', 'description_align' => 'card_align' ) as $att => $key ) {
			if ( ! empty( $atts[ $att ] ) ) {
				$v = sanitize_title( $atts[ $att ] );
				if ( isset( $amap[ $v ] ) ) {
					$opts[ $key ] = $amap[ $v ];
				}
			}
		}
		if ( ! empty( $atts['view'] ) ) {
			$v    = sanitize_title( $atts['view'] );
			$vmap = array(
				'3d'       => '3d',
				'3-d'      => '3d',
				'2d'       => 'flat',
				'flat'     => 'flat',
			);
			if ( isset( $vmap[ $v ] ) ) {
				$opts['view'] = $vmap[ $v ];
			}
		}
		if ( ! empty( $atts['label_rotation'] ) ) {
			$rmap = array(
				'auto'           => 'auto',
				'horizontal'     => 'h',
				'vertical'       => 'v',
				'diagonal'       => 'd',
				'diagonal-down'  => 'd2',
				'along'          => 'along',
				'45'             => 'd',
				'-45'            => 'd2',
			);
			$v    = sanitize_title( $atts['label_rotation'] );
			if ( isset( $rmap[ $v ] ) ) {
				$opts['label_rot'] = $rmap[ $v ];
			}
		}
		if ( isset( $atts['height'] ) && '' !== $atts['height'] ) {
			$opts['height'] = BoothPlan_Data::css_len( $atts['height'] );
		}
		return $opts;
	}

	/**
	 * Render the plan.
	 * @param int $id Plan ID.
	 * @param array $atts Attributes (labels, list, full_screen, height).
	 * @param string $mode 'embed' or 'page'.
	 * @return string
	 */
	public static function render( $id, $atts = array(), $mode = 'embed' ) {
		$post = $id ? get_post( $id ) : null;

		if ( ! $post || BOOTH_PLAN_CPT !== $post->post_type ) {
			return current_user_can( 'edit_posts' )
				? '<p class="bplan-error">' . esc_html__( 'Hall plan: no plan found with this ID. Check the code in the “Hall plans” panel.', 'tbmedia-expo-planner' ) . '</p>'
				: '';
		}
		if ( 'publish' !== $post->post_status && ! current_user_can( 'edit_post', $post->ID ) ) {
			return '';
		}
		if ( post_password_required( $post ) ) {
			return get_the_password_form( $post );
		}

		$data   = BoothPlan_Data::get( $post->ID );
		$opts   = self::merge_opts( $data['opts'], (array) $atts );
		$W      = (float) $data['w'];
		$H      = (float) $data['h'];
		$f      = array( 'BoothPlan_Data', 'f' );
		$title  = get_the_title( $post );
		$bg_url = BoothPlan_Data::img_url( $data['bg'], 'full' );
		$uid    = 'bplan-' . $post->ID . '-' . ( ++self::$count );

		$booths = $data['booths'];
		$zones  = array();
		foreach ( $data['zones'] as $z ) {
			$zones[ $z['id'] ] = $z;
		}

		// The zone color overrides the booth color.
		foreach ( $booths as $i => $b ) {
			$booths[ $i ]['color'] = BoothPlan_Data::booth_color( $b, $zones );
		}

		$payload = array(
			'w'      => $W,
			'h'      => $H,
			'labels' => $opts['labels'],
			'align'  => $opts['align'],
			'lrot'   => $opts['label_rot'],
			'logoPos' => $opts['logo_pos'],
			'cardLayout' => $opts['card_layout'],
			'numPos' => $opts['num_pos'],
			'scale'  => (float) $data['scale'],
			'scalebar' => $opts['scalebar'] && $data['scale'] > 0 && '3d' !== $opts['view'] ? 1 : 0,
			'dims'   => $opts['dims'] && $data['scale'] > 0 ? 1 : 0,
			'zones'  => (object) array_map(
				function ( $z ) {
					return array(
						'name'  => $z['name'],
						'color' => $z['color'],
					);
				},
				$zones
			),
			'booths' => array(),
		);
		$labels  = BoothPlan_Labels::layout_all( $booths, $opts['labels'], $opts['align'], $opts['label_rot'], $opts['num_pos'] );
		$listed  = array();

		$is3d  = '3d' === $opts['view'];
		$Z     = $is3d ? self::iso_height( $booths, $W, $H ) : 0;
		$parts = array();
		foreach ( $booths as $b ) {
			$tc = BoothPlan_Data::text_color( $b['color'] );

			$payload['booths'][ $b['id'] ] = array(
				'shape' => $b['shape'],
				'x'     => $b['x'],
				'y'     => $b['y'],
				'w'     => $b['w'],
				'h'     => $b['h'],
				'r'     => $b['r'],
				'num'   => $b['num'],
				'name'  => $b['name'],
				'desc'  => $b['desc'],
				'link'  => $b['link'],
				'color' => $b['color'],
				'tc'    => $tc,
				'logo'  => $b['logo'] ? BoothPlan_Data::img_url( $b['logo'], 'medium' ) : '',
				'zone'  => $b['zone'],
				'lrot'  => $b['lrot'],
				'lname' => $b['lname'],
			);

			if ( $b['list'] && ( '' !== $b['name'] || '' !== $b['num'] ) ) {
				$listed[] = $b;
			}

			$label = trim(
				/* translators: %s: booth number. */
				( '' !== $b['num'] ? sprintf( __( 'Booth %s', 'tbmedia-expo-planner' ), $b['num'] ) : __( 'Booth', 'tbmedia-expo-planner' ) )
				. ( '' !== $b['name'] ? ': ' . $b['name'] : ', ' . __( 'free', 'tbmedia-expo-planner' ) )
				. ( $b['zone'] && '' !== $zones[ $b['zone'] ]['name'] ? ', ' . $zones[ $b['zone'] ]['name'] : '' )
			);

			$cls = 'bplan-booth' . ( '' === $b['name'] ? ' is-free' : '' );

			$open = '<g class="' . esc_attr( $cls ) . '" data-id="' . esc_attr( $b['id'] ) . '" tabindex="0" role="button" aria-label="' . esc_attr( $label ) . '">';
			if ( $is3d ) {
				$parts[] = array( $b['x'] + $b['w'] / 2 + $b['y'] + $b['h'] / 2, $open . self::booth_3d( $b, $tc, $labels[ $b['id'] ], $Z ) . '</g>' );
			} else {
				$parts[] = array( 0, $open . self::shape_svg( $b ) . self::labels_svg( $labels[ $b['id'] ], $tc ) . '</g>' );
			}
		}
		if ( $is3d && ! empty( $data['hall'] ) ) {
			foreach ( self::hall_walls_3d( $data['hall'], $W, $H, $Z ) as $wall_part ) {
				$parts[] = $wall_part;
			}
		}
		if ( $is3d ) {
			// Drawing order: farthest first (top of the projection) to nearest.
			usort(
				$parts,
				function ( $a, $b ) {
					return $a[0] <=> $b[0];
				}
			);
		}
		$svg_booths = implode( '', wp_list_pluck( $parts, 1 ) );
		$vb         = $is3d ? self::iso_viewbox( $W, $H, $Z ) : array( 0, 0, $W, $H );
		$payload['vb'] = array_map( 'floatval', $vb );

		usort(
			$listed,
			function ( $a, $b ) {
				$c = strnatcasecmp( $a['num'], $b['num'] );
				return 0 !== $c ? $c : strnatcasecmp( $a['name'], $b['name'] );
			}
		);

		$classes = array( 'bplan', 'bplan--labels-' . $opts['labels'], 'bplan--card-' . $opts['card_align'], 'bplan--' . ( $is3d ? '3d' : 'flat' ) );
		if ( 'page' === $mode ) {
			$classes[] = 'bplan--page';
		}
		// Only booths with an exhibitor go on the exhibitor list.
		$listed = array_filter(
			$listed,
			function ( $b ) {
				return '' !== $b['name'];
			}
		);
		if ( $opts['list'] && $listed ) {
			$classes[] = 'has-list';
		}

		$style = $opts['height'] ? '--bplan-max-h:' . $opts['height'] . ';' : '';
		if ( $is3d ) {
			$style .= '--bplan-lift:' . $f( -$Z * 0.18 ) . 'px;';
		}
		// Title and description font and size, logo size.
		$ft = BoothPlan_Data::font_css( $opts['font_title'], $opts['font_title_custom'] );
		$fd = BoothPlan_Data::font_css( $opts['font_desc'], $opts['font_desc_custom'] );
		if ( $ft ) {
			$style    .= '--bplan-font-title:' . $ft . ';';
			$classes[] = 'bplan--ft';
		}
		if ( $fd ) {
			$style    .= '--bplan-font-desc:' . $fd . ';';
			$classes[] = 'bplan--fd';
		}
		if ( '' !== $opts['size_title'] ) {
			$style .= '--bplan-fs-title:' . (int) $opts['size_title'] . 'px;';
		}
		if ( '' !== $opts['size_desc'] ) {
			$style .= '--bplan-fs-body:' . (int) $opts['size_desc'] . 'px;';
		}
		if ( '' !== $opts['logo_size'] ) {
			$style .= '--bplan-logo:' . (int) $opts['logo_size'] . 'px;';
		}
		$classes[] = 'bplan--logo-' . $opts['logo_pos'];
		if ( 'cover' === $opts['logo_fit'] ) {
			$classes[] = 'bplan--logo-cover';
		}

		$icons = array(
			'in'    => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
			'out'   => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
			'reset' => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/></svg>',
			'fs'    => '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="bplan-i-open" d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path class="bplan-i-close" d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>',
		);

		$o  = '<div class="' . esc_attr( implode( ' ', $classes ) ) . '" id="' . esc_attr( $uid ) . '"';
		$o .= $style ? ' style="' . esc_attr( $style ) . '"' : '';
		$o .= ' data-plan="' . htmlspecialchars( (string) wp_json_encode( $payload ), ENT_QUOTES, 'UTF-8' ) . '">';

		$o .= '<div class="bplan-map">';
		$o .= '<div class="bplan-stage">';
		/* translators: %s: hall plan name. */
		$o .= '<svg class="bplan-svg" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' . implode( ' ', array_map( $f, $vb ) ) . '" preserveAspectRatio="xMidYMid meet" style="aspect-ratio:' . $f( $vb[2] ) . '/' . $f( $vb[3] ) . '" role="group" aria-label="' . esc_attr( sprintf( __( 'Hall plan: %s', 'tbmedia-expo-planner' ), $title ) ) . '">';

		$bt    = $data['bgt'] ? $data['bgt'] : array( 'x' => 0, 'y' => 0, 'w' => $W, 'h' => $H );
		$floor = '<rect class="bplan-board" x="0" y="0" width="' . $f( $W ) . '" height="' . $f( $H ) . '"/>';
		$clip = $is3d ? ' clip-path="url(#' . esc_attr( $uid ) . '-clip)"' : '';
		if ( $bg_url ) {
			$floor .= self::image_svg( 'bplan-bg', $bg_url, $bt, 1, $clip );
		}
		// Extra drawing layers (visible on the page).
		foreach ( $data['layers'] as $layer ) {
			if ( ! $layer['pub'] ) {
				continue;
			}
			$lurl = BoothPlan_Data::img_url( $layer['img'], 'full' );
			if ( $lurl ) {
				$floor .= self::image_svg( 'bplan-layer', $lurl, $layer['t'], $layer['op'], $clip );
			}
		}
		// Hall drawn in the editor: rooms under booths (in 3D walls are blocks, below).
		$floor .= self::hall_svg( $data['hall'], $W, $H, ! $is3d );
		if ( $is3d ) {
			$o .= self::floor_3d( $floor, $W, $H, $Z, $booths, $uid );
		} else {
			$o .= $floor;
		}
		$o .= '<g class="bplan-booths">' . $svg_booths . '</g>';
		$o .= '</svg>';

		$o .= '<div class="bplan-controls" role="toolbar" aria-label="' . esc_attr__( 'Plan zoom', 'tbmedia-expo-planner' ) . '">';
		$o .= '<button type="button" class="bplan-btn" data-act="in" aria-label="' . esc_attr__( 'Zoom in', 'tbmedia-expo-planner' ) . '" title="' . esc_attr__( 'Zoom in', 'tbmedia-expo-planner' ) . '">' . $icons['in'] . '</button>';
		$o .= '<button type="button" class="bplan-btn" data-act="out" aria-label="' . esc_attr__( 'Zoom out', 'tbmedia-expo-planner' ) . '" title="' . esc_attr__( 'Zoom out', 'tbmedia-expo-planner' ) . '">' . $icons['out'] . '</button>';
		$o .= '<button type="button" class="bplan-btn" data-act="reset" aria-label="' . esc_attr__( 'Show the whole plan', 'tbmedia-expo-planner' ) . '" title="' . esc_attr__( 'Show the whole plan', 'tbmedia-expo-planner' ) . '">' . $icons['reset'] . '</button>';
		if ( $opts['fullscreen'] && 'page' !== $mode ) {
			$o .= '<button type="button" class="bplan-btn" data-act="fs" aria-label="' . esc_attr__( 'Full screen', 'tbmedia-expo-planner' ) . '" title="' . esc_attr__( 'Full screen', 'tbmedia-expo-planner' ) . '">' . $icons['fs'] . '</button>';
		}
		$o .= '</div>';
		$o .= '<div class="bplan-toast" aria-live="polite"></div>';
		if ( $opts['scalebar'] && $data['scale'] > 0 && ! $is3d ) {
			$o .= '<div class="bplan-scale" aria-hidden="true" hidden><span class="bplan-scale__bar"></span><span class="bplan-scale__t"></span></div>';
		}
		$o .= '</div>'; // .bplan-stage

		$o .= '<div class="bplan-card" hidden></div>';
		$o .= '<p class="bplan-hint">' . esc_html__( 'Hover over a booth or tap it to see the exhibitor description.', 'tbmedia-expo-planner' ) . '</p>';
		$o .= '</div>'; // .bplan-map

		if ( $opts['list'] && $listed ) {
			// Groups: zones in editor order, then booths without a zone.
			$groups = array();
			foreach ( $zones as $zid => $z ) {
				$groups[ $zid ] = array();
			}
			$groups[''] = array();
			foreach ( $listed as $b ) {
				$groups[ $b['zone'] ][] = $b;
			}
			$grouped = count( $zones ) > 0;

			$o .= '<div class="bplan-list">';
			$o .= '<div class="bplan-list__head">';
			/* translators: %d: number of exhibitors. */
			$o .= '<h3 class="bplan-list__title">' . esc_html( sprintf( __( 'Exhibitors (%d)', 'tbmedia-expo-planner' ), count( $listed ) ) ) . '</h3>';
			$o .= '<label class="bplan-search"><span class="bplan-sr">' . esc_html__( 'Search exhibitor, booth number or zone', 'tbmedia-expo-planner' ) . '</span>';
			$o .= '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
			$o .= '<input type="search" class="bplan-search__input" placeholder="' . esc_attr__( 'Search exhibitor or number…', 'tbmedia-expo-planner' ) . '" autocomplete="off" enterkeyhint="search"></label>';
			$o .= '</div>';
			$o .= '<div class="bplan-groups' . ( $grouped ? ' bplan-groups--zoned' : '' ) . '">';

			foreach ( $groups as $zid => $items ) {
				if ( ! $items ) {
					continue;
				}
				$zone = '' !== $zid ? $zones[ $zid ] : null;
				$o   .= '<section class="bplan-group' . ( $zone ? ' bplan-group--zone' : '' ) . '"' . ( $zone ? ' data-zone="' . esc_attr( $zid ) . '" style="--bplan-zone:' . esc_attr( $zone['color'] ) . '"' : '' ) . '>';

				if ( $zone ) {
					$zname = '' !== $zone['name'] ? $zone['name'] : __( 'Zone', 'tbmedia-expo-planner' );
					$o    .= '<h4 class="bplan-group__title"><button type="button" class="bplan-zone" data-zone="' . esc_attr( $zid ) . '" aria-pressed="false" title="' . esc_attr__( 'Show zone on the plan', 'tbmedia-expo-planner' ) . '">';
					$o    .= '<span class="bplan-zone__sw" aria-hidden="true"></span>';
					$o    .= '<span class="bplan-zone__name">' . esc_html( $zname ) . '</span>';
					$o    .= '<span class="bplan-zone__count">' . (int) count( $items ) . '</span>';
					$o    .= '</button></h4>';
				} elseif ( $grouped ) {
					$o .= '<h4 class="bplan-group__title bplan-group__title--rest">' . esc_html__( 'Other exhibitors', 'tbmedia-expo-planner' ) . '</h4>';
				}

				$o .= '<ul class="bplan-list__items">';
				foreach ( $items as $b ) {
					$tc = BoothPlan_Data::text_color( $b['color'] );
					$o .= '<li><button type="button" class="bplan-item" data-id="' . esc_attr( $b['id'] ) . '">';
					$o .= '<span class="bplan-item__num" style="background:' . esc_attr( $b['color'] ) . ';color:' . esc_attr( $tc ) . '">' . esc_html( '' !== $b['num'] ? $b['num'] : '•' ) . '</span>';
					$o .= '<span class="bplan-item__name">' . esc_html( '' !== $b['name'] ? $b['name'] : __( 'Free booth', 'tbmedia-expo-planner' ) ) . '</span>';
					$o .= '</button></li>';
				}
				$o .= '</ul></section>';
			}

			$o .= '</div>';
			$o .= '<p class="bplan-list__empty" hidden>' . esc_html__( 'No results. Check the spelling or type a booth number.', 'tbmedia-expo-planner' ) . '</p>';
			$o .= '</div>';
		}

		$o .= '</div>';

		return $o;
	}

	/**
	 * Image on the plan (hall drawing or layer): position, rotation around the center, opacity.
	 */
	private static function image_svg( $cls, $url, $t, $op, $extra = '' ) {
		$f  = array( 'BoothPlan_Data', 'f' );
		$r  = isset( $t['r'] ) ? (float) $t['r'] : 0;
		$cx = $t['x'] + $t['w'] / 2;
		$cy = $t['y'] + $t['h'] / 2;
		$o  = '<image class="' . esc_attr( $cls ) . '" href="' . esc_url( $url ) . '" xlink:href="' . esc_url( $url ) . '"'
			. ' x="' . $f( $t['x'] ) . '" y="' . $f( $t['y'] ) . '" width="' . $f( $t['w'] ) . '" height="' . $f( $t['h'] ) . '" preserveAspectRatio="xMidYMid meet"';
		if ( $r ) {
			$o .= ' transform="rotate(' . $f( $r ) . ' ' . $f( $cx ) . ' ' . $f( $cy ) . ')"';
		}
		if ( $op < 1 ) {
			$o .= ' opacity="' . $f( $op ) . '"';
		}
		return $o . $extra . '/>';
	}

	/* ------------------------------------------------------------------ */
	/* Hall drawn in the editor */
	/* ------------------------------------------------------------------ */

	/**
	 * Rooms (always) and walls (flat view only) as SVG under the booths.
	 */
	private static function hall_svg( $hall, $W, $H, $with_walls ) {
		if ( empty( $hall ) ) {
			return '';
		}
		$f     = array( 'BoothPlan_Data', 'f' );
		$ref   = min( $W, $H );
		$floors = '';
		$walls  = '';
		foreach ( $hall as $h ) {
			if ( 'floor' === $h['k'] ) {
				$stroke  = BoothPlan_Data::shade( $h['c'], -0.32 );
				$floors .= '<polygon class="bplan-hall-floor" points="' . self::pts_attr( $h['pts'] ) . '" fill="' . esc_attr( $h['c'] ) . '" fill-opacity="' . $f( $h['op'] ) . '" stroke="' . esc_attr( $stroke ) . '" stroke-width="' . $f( max( $ref * 0.0015, 0.5 ) ) . '" stroke-linejoin="round"/>';
				$floors .= self::hall_name_svg( $h, $ref );
			} elseif ( $with_walls ) {
				$attrs = ' fill="none" stroke="' . esc_attr( $h['c'] ) . '" stroke-width="' . $f( $h['wd'] ) . '" stroke-linejoin="miter" stroke-linecap="square"';
				if ( $h['cl'] ) {
					$walls .= '<polygon class="bplan-hall-wall"' . $attrs . ' points="' . self::pts_attr( $h['pts'] ) . '"/>';
				} else {
					$walls .= '<polyline class="bplan-hall-wall"' . $attrs . ' points="' . self::pts_attr( $h['pts'] ) . '"/>';
				}
			}
		}
		return '<g class="bplan-hall" aria-hidden="true">' . $floors . $walls . '</g>';
	}

	/** Room name in its middle, sized to the room. */
	private static function hall_name_svg( $h, $ref ) {
		if ( '' === $h['n'] ) {
			return '';
		}
		$xs = wp_list_pluck( $h['pts'], 0 );
		$ys = wp_list_pluck( $h['pts'], 1 );
		$bw = max( $xs ) - min( $xs );
		$bh = max( $ys ) - min( $ys );
		// Polygon centroid (area formula); for degenerate ones the bounding box center.
		$a = 0;
		$cx = 0;
		$cy = 0;
		$n  = count( $h['pts'] );
		for ( $i = 0; $i < $n; $i++ ) {
			$p  = $h['pts'][ $i ];
			$q  = $h['pts'][ ( $i + 1 ) % $n ];
			$cr = $p[0] * $q[1] - $q[0] * $p[1];
			$a  += $cr;
			$cx += ( $p[0] + $q[0] ) * $cr;
			$cy += ( $p[1] + $q[1] ) * $cr;
		}
		if ( abs( $a ) < 1e-6 ) {
			$cx = min( $xs ) + $bw / 2;
			$cy = min( $ys ) + $bh / 2;
		} else {
			$cx /= 3 * $a;
			$cy /= 3 * $a;
		}
		$chars = max( 1, function_exists( 'mb_strlen' ) ? mb_strlen( $h['n'] ) : strlen( $h['n'] ) );
		$fs    = min( $bw * 0.9 / ( $chars * 0.6 ), $bh * 0.35, $ref / 18 );
		if ( $fs < $ref / 220 ) {
			return '';
		}
		$f = array( 'BoothPlan_Data', 'f' );
		return '<text class="bplan-hall-name" x="' . $f( $cx ) . '" y="' . $f( $cy ) . '" font-size="' . $f( $fs ) . '" text-anchor="middle" dominant-baseline="central" fill="' . esc_attr( BoothPlan_Data::text_color( $h['c'] ) ) . '">' . esc_html( $h['n'] ) . '</text>';
	}

	/**
	 * Walls in 3D view: blocks with shaded sides, cut into pieces so they can be depth-sorted with booths.
	 * @return array List of [depth key, SVG].
	 */
	private static function hall_walls_3d( $hall, $W, $H, $Z ) {
		$out  = array();
		$hz   = $Z * 1.2;
		$maxl = max( min( $W, $H ) / 14, 1 );
		foreach ( $hall as $h ) {
			if ( 'wall' !== $h['k'] ) {
				continue;
			}
			$pts = $h['pts'];
			$n   = count( $pts );
			$cnt = $h['cl'] ? $n : $n - 1;
			$wd  = $h['wd'];
			for ( $i = 0; $i < $cnt; $i++ ) {
				$p   = $pts[ $i ];
				$q   = $pts[ ( $i + 1 ) % $n ];
				$dx  = $q[0] - $p[0];
				$dy  = $q[1] - $p[1];
				$len = sqrt( $dx * $dx + $dy * $dy );
				if ( $len < 1e-6 ) {
					continue;
				}
				$ux = $dx / $len;
				$uy = $dy / $len;
				$nx = -$uy;
				$ny = $ux;
				// Segment extended by half the thickness at both ends (like a square line cap).
				$t0     = -$wd / 2;
				$t1     = $len + $wd / 2;
				$pieces = max( 1, (int) ceil( ( $t1 - $t0 ) / $maxl ) );
				for ( $k = 0; $k < $pieces; $k++ ) {
					$a   = $t0 + ( $t1 - $t0 ) * $k / $pieces;
					$b   = $t0 + ( $t1 - $t0 ) * ( $k + 1 ) / $pieces;
					$box = array(
						array( $p[0] + $ux * $a + $nx * $wd / 2, $p[1] + $uy * $a + $ny * $wd / 2 ),
						array( $p[0] + $ux * $b + $nx * $wd / 2, $p[1] + $uy * $b + $ny * $wd / 2 ),
						array( $p[0] + $ux * $b - $nx * $wd / 2, $p[1] + $uy * $b - $ny * $wd / 2 ),
						array( $p[0] + $ux * $a - $nx * $wd / 2, $p[1] + $uy * $a - $ny * $wd / 2 ),
					);
					$mx    = $p[0] + $ux * ( $a + $b ) / 2;
					$my    = $p[1] + $uy * ( $a + $b ) / 2;
					$out[] = array( $mx + $my, self::wall_piece_3d( $box, $mx, $my, $h['c'], $hz, $W, $H ) );
				}
			}
		}
		return $out;
	}

	/** One wall piece: visible sides and top. */
	private static function wall_piece_3d( $box, $cx, $cy, $color, $hz, $W, $H ) {
		$sw    = BoothPlan_Data::f( max( min( $W, $H ) * 0.0006, 0.2 ) );
		$sides = '';
		for ( $i = 0; $i < 4; $i++ ) {
			$p  = $box[ $i ];
			$q  = $box[ ( $i + 1 ) % 4 ];
			$nx = $q[1] - $p[1];
			$ny = -( $q[0] - $p[0] );
			if ( ( ( $p[0] + $q[0] ) / 2 - $cx ) * $nx + ( ( $p[1] + $q[1] ) / 2 - $cy ) * $ny < 0 ) {
				$nx = -$nx;
				$ny = -$ny;
			}
			$len = sqrt( $nx * $nx + $ny * $ny );
			if ( $len < 1e-9 ) {
				continue;
			}
			$nx /= $len;
			$ny /= $len;
			if ( $nx + $ny <= 0.001 ) {
				continue;
			}
			$t     = ( $nx - $ny ) / ( abs( $nx ) + abs( $ny ) );
			$fill  = BoothPlan_Data::shade( $color, -0.27 + 0.1 * $t );
			$quad  = array( self::iso( $p[0], $p[1] ), self::iso( $q[0], $q[1] ), self::iso( $q[0], $q[1], $hz ), self::iso( $p[0], $p[1], $hz ) );
			$sides .= '<polygon points="' . self::pts_attr( $quad ) . '" fill="' . esc_attr( $fill ) . '" stroke="' . esc_attr( $fill ) . '" stroke-width="' . $sw . '" stroke-linejoin="round"/>';
		}
		$top = array();
		foreach ( $box as $p ) {
			$top[] = self::iso( $p[0], $p[1], $hz );
		}
		$top_fill = BoothPlan_Data::shade( $color, 0.12 );
		return '<g class="bplan-hall bplan-hall-wall3" aria-hidden="true">' . $sides . '<polygon points="' . self::pts_attr( $top ) . '" fill="' . esc_attr( $top_fill ) . '" stroke="' . esc_attr( $top_fill ) . '" stroke-width="' . $sw . '" stroke-linejoin="round"/></g>';
	}

	/* ------------------------------------------------------------------ */
	/* 3D illustration view (isometric projection) */
	/* ------------------------------------------------------------------ */

	/** Projection matrix: plan (x, y) → screen (x', y'). */
	const ISO = '0.8660254 0.5 -0.8660254 0.5 0 0';

	private static function iso( $x, $y, $z = 0 ) {
		return array( ( $x - $y ) * 0.8660254, ( $x + $y ) * 0.5 - $z );
	}

	/** Block height: about 30% of the typical (median) smaller booth side. */
	private static function iso_height( $booths, $W, $H ) {
		$dims = array();
		foreach ( $booths as $b ) {
			$dims[] = min( $b['w'], $b['h'] );
		}
		sort( $dims );
		$ref = $dims ? $dims[ (int) floor( count( $dims ) / 2 ) ] : min( $W, $H ) * 0.1;
		return max( min( $W, $H ) * 0.012, min( $ref * 0.3, min( $W, $H ) * 0.08 ) );
	}

	/** viewBox covering the floor projection, blocks and floor thickness. */
	private static function iso_viewbox( $W, $H, $Z ) {
		$x1  = -$H * 0.8660254;
		$x2  = $W * 0.8660254;
		$y1  = -$Z * 1.3;
		$y2  = ( $W + $H ) * 0.5 + $Z * 0.8;
		$pad = ( $x2 - $x1 ) * 0.025;
		return array( $x1 - $pad, $y1 - $pad, $x2 - $x1 + 2 * $pad, $y2 - $y1 + 2 * $pad );
	}

	private static function pts_attr( $pts ) {
		$f   = array( 'BoothPlan_Data', 'f' );
		$out = array();
		foreach ( $pts as $p ) {
			$out[] = $f( $p[0] ) . ',' . $f( $p[1] );
		}
		return implode( ' ', $out );
	}

	/** Booth outline in plan coordinates (with rotation); a 28-sided polygon for circles. */
	private static function footprint( $b ) {
		$x = $b['x'];
		$y = $b['y'];
		$w = $b['w'];
		$h = $b['h'];
		switch ( $b['shape'] ) {
			case 'circle':
			case 'ellipse':
				$pts = array();
				for ( $i = 0; $i < 28; $i++ ) {
					$t     = 2 * M_PI * $i / 28;
					$pts[] = array( $x + $w / 2 + cos( $t ) * $w / 2, $y + $h / 2 + sin( $t ) * $h / 2 );
				}
				break;
			case 'triangle':
			case 'hexagon':
			case 'diamond':
			case 'octagon':
				$pts = self::polygon( $b['shape'], $x, $y, $w, $h );
				break;
			default:
				$pts = array( array( $x, $y ), array( $x + $w, $y ), array( $x + $w, $y + $h ), array( $x, $y + $h ) );
		}
		if ( $b['r'] && 'circle' !== $b['shape'] ) {
			$cx  = $x + $w / 2;
			$cy  = $y + $h / 2;
			$rad = deg2rad( $b['r'] );
			$c   = cos( $rad );
			$s   = sin( $rad );
			foreach ( $pts as $i => $p ) {
				$dx        = $p[0] - $cx;
				$dy        = $p[1] - $cy;
				$pts[ $i ] = array( $cx + $dx * $c - $dy * $s, $cy + $dx * $s + $dy * $c );
			}
		}
		return $pts;
	}

	/**
	 * Floor: slab with thickness, hall drawing in projection and block shadows.
	 */
	private static function floor_3d( $floor, $W, $H, $Z, $booths, $uid ) {
		$T    = $Z * 0.5;
		$edge = array(
			// Sides facing +x (right) and +y (left), visible to the viewer.
			array( array( $W, 0 ), array( $W, $H ), '#d5dbe2' ),
			array( array( 0, $H ), array( $W, $H ), '#bfc7d1' ),
		);
		$o = '<defs>';
		$o .= '<clipPath id="' . esc_attr( $uid ) . '-clip"><rect x="0" y="0" width="' . BoothPlan_Data::f( $W ) . '" height="' . BoothPlan_Data::f( $H ) . '"/></clipPath>';
		$o .= '<filter id="' . esc_attr( $uid ) . '-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="' . BoothPlan_Data::f( $Z * 0.22 ) . '"/></filter>';
		$o .= '</defs>';
		$o .= '<g class="bplan-slab">';
		foreach ( $edge as $e ) {
			$q  = array( self::iso( $e[0][0], $e[0][1] ), self::iso( $e[1][0], $e[1][1] ), self::iso( $e[1][0], $e[1][1], -$T ), self::iso( $e[0][0], $e[0][1], -$T ) );
			$o .= '<polygon class="bplan-slab__side" points="' . self::pts_attr( $q ) . '" fill="' . $e[2] . '"/>';
		}
		$o .= '</g>';
		$o .= '<g class="bplan-floor" transform="matrix(' . self::ISO . ')">' . $floor;

		// Block shadows on the floor (light from the top left).
		$sh = '';
		foreach ( $booths as $b ) {
			if ( '' === $b['name'] ) {
				continue;
			}
			$pts = self::footprint( $b );
			foreach ( $pts as $i => $p ) {
				$pts[ $i ] = array( $p[0] + $Z * 0.55, $p[1] + $Z * 0.2 );
			}
			$sh .= '<polygon points="' . self::pts_attr( $pts ) . '"/>';
		}
		if ( $sh ) {
			$o .= '<g class="bplan-shadows" filter="url(#' . esc_attr( $uid ) . '-soft)">' . $sh . '</g>';
		}
		$o .= '<rect class="bplan-floor__edge" x="0" y="0" width="' . BoothPlan_Data::f( $W ) . '" height="' . BoothPlan_Data::f( $H ) . '"/>';
		$o .= '</g>';
		return $o;
	}

	/**
	 * Booth as a block: visible walls + top with labels. A free booth (no name) is a floor marking without walls.
	 */
	private static function booth_3d( $b, $tc, $lines, $Z ) {
		$z     = '' === $b['name'] ? 0 : $Z;
		$pts   = self::footprint( $b );
		$cx    = $b['x'] + $b['w'] / 2;
		$cy    = $b['y'] + $b['h'] / 2;
		$ink   = BoothPlan_Data::shade( $b['color'], -0.58 );
		$walls = '';

		if ( $z > 0 ) {
			$n = count( $pts );
			for ( $i = 0; $i < $n; $i++ ) {
				$p  = $pts[ $i ];
				$q  = $pts[ ( $i + 1 ) % $n ];
				$nx = $q[1] - $p[1];
				$ny = -( $q[0] - $p[0] );
				if ( ( ( $p[0] + $q[0] ) / 2 - $cx ) * $nx + ( ( $p[1] + $q[1] ) / 2 - $cy ) * $ny < 0 ) {
					$nx = -$nx;
					$ny = -$ny;
				}
				$len = sqrt( $nx * $nx + $ny * $ny );
				if ( $len < 1e-9 ) {
					continue;
				}
				$nx /= $len;
				$ny /= $len;
				if ( $nx + $ny <= 0.001 ) {
					continue; // Wall facing away from the viewer.
				}
				$t      = ( $nx - $ny ) / ( abs( $nx ) + abs( $ny ) );
				$fill   = BoothPlan_Data::shade( $b['color'], -0.27 + 0.1 * $t );
				$quad   = array( self::iso( $p[0], $p[1] ), self::iso( $q[0], $q[1] ), self::iso( $q[0], $q[1], $z ), self::iso( $p[0], $p[1], $z ) );
				$walls .= '<polygon class="bplan-wall" points="' . self::pts_attr( $quad ) . '" fill="' . esc_attr( $fill ) . '" stroke="' . esc_attr( $ink ) . '"/>';
			}
		}

		$o  = $walls ? '<g class="bplan-walls">' . $walls . '</g>' : '';
		$o .= '<g class="bplan-top" transform="translate(0 ' . BoothPlan_Data::f( -$z ) . ') matrix(' . self::ISO . ')">';
		$o .= '<polygon class="bplan-fill" points="' . self::pts_attr( $pts ) . '" fill="' . esc_attr( $b['color'] ) . '" stroke="' . esc_attr( $ink ) . '"/>';
		$o .= self::labels_svg( $lines, $tc );
		$o .= '</g>';
		return $o;
	}

	/**
	 * Booth shape (rotated around its center).
	 */
	private static function shape_svg( $b ) {
		$f      = array( 'BoothPlan_Data', 'f' );
		$x      = $b['x'];
		$y      = $b['y'];
		$w      = $b['w'];
		$h      = $b['h'];
		$cx     = $x + $w / 2;
		$cy     = $y + $h / 2;
		$stroke = BoothPlan_Data::shade( $b['color'], -0.28 );
		$paint  = ' class="bplan-fill" fill="' . esc_attr( $b['color'] ) . '" stroke="' . esc_attr( $stroke ) . '"';

		switch ( $b['shape'] ) {
			case 'circle':
			case 'ellipse':
				$el = '<ellipse' . $paint . ' cx="' . $f( $cx ) . '" cy="' . $f( $cy ) . '" rx="' . $f( $w / 2 ) . '" ry="' . $f( $h / 2 ) . '"/>';
				break;
			case 'triangle':
			case 'hexagon':
			case 'diamond':
			case 'octagon':
				$pts = array();
				foreach ( self::polygon( $b['shape'], $x, $y, $w, $h ) as $p ) {
					$pts[] = $f( $p[0] ) . ',' . $f( $p[1] );
				}
				$el = '<polygon' . $paint . ' points="' . implode( ' ', $pts ) . '"/>';
				break;
			default:
				$rx = min( $w, $h ) * 0.06;
				$el = '<rect' . $paint . ' x="' . $f( $x ) . '" y="' . $f( $y ) . '" width="' . $f( $w ) . '" height="' . $f( $h ) . '" rx="' . $f( $rx ) . '"/>';
		}

		$tr = $b['r'] ? ' transform="rotate(' . $f( $b['r'] ) . ' ' . $f( $cx ) . ' ' . $f( $cy ) . ')"' : '';
		return '<g class="bplan-shape"' . $tr . '>' . $el . '</g>';
	}

	/**
	 * Triangle and hexagon vertices.
	 */
	public static function polygon( $shape, $x, $y, $w, $h ) {
		if ( 'triangle' === $shape ) {
			return array( array( $x + $w / 2, $y ), array( $x + $w, $y + $h ), array( $x, $y + $h ) );
		}
		if ( 'diamond' === $shape ) {
			return array( array( $x + $w / 2, $y ), array( $x + $w, $y + $h / 2 ), array( $x + $w / 2, $y + $h ), array( $x, $y + $h / 2 ) );
		}
		if ( 'octagon' === $shape ) {
			$c = 0.2929;
			return array(
				array( $x + $c * $w, $y ),
				array( $x + ( 1 - $c ) * $w, $y ),
				array( $x + $w, $y + $c * $h ),
				array( $x + $w, $y + ( 1 - $c ) * $h ),
				array( $x + ( 1 - $c ) * $w, $y + $h ),
				array( $x + $c * $w, $y + $h ),
				array( $x, $y + ( 1 - $c ) * $h ),
				array( $x, $y + $c * $h ),
			);
		}
		return array(
			array( $x + 0.25 * $w, $y ),
			array( $x + 0.75 * $w, $y ),
			array( $x + $w, $y + $h / 2 ),
			array( $x + 0.75 * $w, $y + $h ),
			array( $x + 0.25 * $w, $y + $h ),
			array( $x, $y + $h / 2 ),
		);
	}

	/**
	 * Booth labels: number and uppercase name (up to 3 lines). Layout from BoothPlan_Labels; in the browser labels.js refines it by measuring the font.
	 */
	private static function labels_svg( $lines, $tc ) {
		$f   = array( 'BoothPlan_Data', 'f' );
		$out = '';
		foreach ( $lines as $l ) {
			$out .= '<text class="bplan-t bplan-t--' . esc_attr( $l['cls'] ) . '" x="' . $f( $l['x'] ) . '" y="' . $f( $l['y'] ) . '" font-size="' . $f( $l['fs'] ) . '" fill="' . esc_attr( $tc ) . '"'
				. ' text-anchor="' . esc_attr( $l['anchor'] ) . '" dominant-baseline="central"'
				. ( $l['rot'] ? ' transform="rotate(' . $f( $l['rot'] ) . ' ' . $f( $l['rcx'] ) . ' ' . $f( $l['rcy'] ) . ')"' : '' )
				. ' aria-hidden="true">'
				. ( isset( $l['num'] ) ? '<tspan class="bplan-t--num">' . esc_html( $l['num'] ) . '</tspan>' . ( '' !== $l['text'] ? ' ' : '' ) : '' )
				. esc_html( $l['text'] ) . '</text>';
		}
		return $out;
	}

	/**
	 * Standalone plan page (without the theme), for screens, TVs and QR codes.
	 */
	public static function template( $template ) {
		if ( is_singular( BOOTH_PLAN_CPT ) ) {
			$custom = BOOTH_PLAN_DIR . 'templates/plan-page.php';
			if ( file_exists( $custom ) ) {
				return $custom;
			}
		}
		return $template;
	}
}
