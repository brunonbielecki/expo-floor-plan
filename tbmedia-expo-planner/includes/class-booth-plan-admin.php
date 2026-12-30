<?php
/**
 * Admin panel: plan editor, saving, list columns, SVG file support.
 * @package BoothPlan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class BoothPlan_Admin {

	public static function init() {
		add_action( 'add_meta_boxes_' . BOOTH_PLAN_CPT, array( __CLASS__, 'meta_boxes' ) );
		add_action( 'save_post_' . BOOTH_PLAN_CPT, array( __CLASS__, 'save' ), 10, 2 );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
		add_filter( 'enter_title_here', array( __CLASS__, 'title_placeholder' ), 10, 2 );
		add_filter( 'post_updated_messages', array( __CLASS__, 'messages' ) );
		add_filter( 'manage_' . BOOTH_PLAN_CPT . '_posts_columns', array( __CLASS__, 'columns' ) );
		add_action( 'manage_' . BOOTH_PLAN_CPT . '_posts_custom_column', array( __CLASS__, 'column' ), 10, 2 );

		// SVG files (only for users with the unfiltered_html capability, i.e. administrators), cleaned on upload.
		add_filter( 'wp_handle_upload_prefilter', array( __CLASS__, 'svg_clean' ) );
		add_filter( 'wp_handle_sideload_prefilter', array( __CLASS__, 'svg_clean' ) );
		add_filter( 'upload_mimes', array( __CLASS__, 'svg_mime' ) );
		add_filter( 'wp_check_filetype_and_ext', array( __CLASS__, 'svg_check' ), 10, 4 );
		add_filter( 'wp_prepare_attachment_for_js', array( __CLASS__, 'svg_js' ), 10, 2 );
	}

	/* ------------------------------------------------------------------ */
	/* Meta boxes */
	/* ------------------------------------------------------------------ */

	public static function meta_boxes() {
		add_meta_box( 'bplan_editor', __( 'Plan editor', 'tbmedia-expo-planner' ), array( __CLASS__, 'box_editor' ), BOOTH_PLAN_CPT, 'normal', 'high' );
		add_meta_box( 'bplan_code', __( 'Code to embed on a page', 'tbmedia-expo-planner' ), array( __CLASS__, 'box_code' ), BOOTH_PLAN_CPT, 'side', 'high' );
		add_meta_box( 'bplan_opts', __( 'Display settings', 'tbmedia-expo-planner' ), array( __CLASS__, 'box_opts' ), BOOTH_PLAN_CPT, 'side', 'default' );
	}

	/**
	 * Shape icons in the toolbar.
	 */
	private static function shape_icon( $shape ) {
		$p = array(
			'circle'   => '<circle cx="12" cy="12" r="8"/>',
			'square'   => '<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"/>',
			'rect'     => '<rect x="2.5" y="7" width="19" height="10" rx="1.5"/>',
			'triangle' => '<path d="M12 4l8.5 15h-17z"/>',
			'hexagon'  => '<path d="M7.5 4.5h9l4.5 7.5-4.5 7.5h-9L3 12z"/>',
			'ellipse'  => '<ellipse cx="12" cy="12" rx="9.5" ry="6"/>',
			'diamond'  => '<path d="M12 3l9 9-9 9-9-9z"/>',
			'octagon'  => '<path d="M8.5 3.5h7l5 5v7l-5 5h-7l-5-5v-7z"/>',
		);
		return '<svg viewBox="0 0 24 24" aria-hidden="true">' . $p[ $shape ] . '</svg>';
	}

	/** Alignment buttons: key => [label, icon paths]. Keys with “|” are separators. */
	public static function align_buttons() {
		return array(
			'left'    => array( __( 'To the left edge', 'tbmedia-expo-planner' ), '<path d="M4 3v18"/><rect x="7" y="6" width="11" height="4" rx="1"/><rect x="7" y="14" width="7" height="4" rx="1"/>' ),
			'hcenter' => array( __( 'Center horizontally (shared vertical axis)', 'tbmedia-expo-planner' ), '<path d="M12 3v18"/><rect x="6" y="6" width="12" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>' ),
			'right'   => array( __( 'To the right edge', 'tbmedia-expo-planner' ), '<path d="M20 3v18"/><rect x="6" y="6" width="11" height="4" rx="1"/><rect x="10" y="14" width="7" height="4" rx="1"/>' ),
			'|1'      => null,
			'top'     => array( __( 'To the top edge', 'tbmedia-expo-planner' ), '<path d="M3 4h18"/><rect x="6" y="7" width="4" height="11" rx="1"/><rect x="14" y="7" width="4" height="7" rx="1"/>' ),
			'vmiddle' => array( __( 'Center vertically (shared horizontal axis)', 'tbmedia-expo-planner' ), '<path d="M3 12h18"/><rect x="6" y="6" width="4" height="12" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>' ),
			'bottom'  => array( __( 'To the bottom edge', 'tbmedia-expo-planner' ), '<path d="M3 20h18"/><rect x="6" y="6" width="4" height="11" rx="1"/><rect x="14" y="10" width="4" height="7" rx="1"/>' ),
			'|2'      => null,
			'dist-h'  => array( __( 'Equal horizontal spacing', 'tbmedia-expo-planner' ), '<path d="M3 4v16M21 4v16"/><rect x="6" y="8" width="4" height="8" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/>' ),
			'dist-v'  => array( __( 'Equal vertical spacing', 'tbmedia-expo-planner' ), '<path d="M4 3h16M4 21h16"/><rect x="8" y="6" width="8" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/>' ),
			'|3'      => null,
			'plan-h'  => array( __( 'To the plan center horizontally', 'tbmedia-expo-planner' ), '<rect x="3" y="4" width="18" height="16" rx="1.5" stroke-dasharray="2 2"/><path d="M12 4v16"/><rect x="9" y="9" width="6" height="6" rx="1"/>' ),
			'plan-v'  => array( __( 'To the plan center vertically', 'tbmedia-expo-planner' ), '<rect x="3" y="4" width="18" height="16" rx="1.5" stroke-dasharray="2 2"/><path d="M3 12h18"/><rect x="9" y="9" width="6" height="6" rx="1"/>' ),
			'size'    => array( __( 'Same size as the last clicked booth', 'tbmedia-expo-planner' ), '<rect x="3" y="7" width="8" height="10" rx="1"/><rect x="13" y="7" width="8" height="10" rx="1"/>' ),
		);
	}

	public static function label_rot_names() {
		return array(
			'auto'  => __( 'Automatic (follows booth rotation)', 'tbmedia-expo-planner' ),
			'h'     => __( 'Horizontal', 'tbmedia-expo-planner' ),
			'v'     => __( 'Vertical (bottom to top)', 'tbmedia-expo-planner' ),
			'd'     => __( 'Diagonal 45° up', 'tbmedia-expo-planner' ),
			'd2'    => __( 'Diagonal 45° down', 'tbmedia-expo-planner' ),
			'along' => __( 'Along the booth (same as shape rotation)', 'tbmedia-expo-planner' ),
		);
	}

	public static function shape_names() {
		return array(
			'rect'     => __( 'Rectangle', 'tbmedia-expo-planner' ),
			'square'   => __( 'Square', 'tbmedia-expo-planner' ),
			'circle'   => __( 'Circle', 'tbmedia-expo-planner' ),
			'triangle' => __( 'Triangle', 'tbmedia-expo-planner' ),
			'hexagon'  => __( 'Hexagon', 'tbmedia-expo-planner' ),
			'ellipse'  => __( 'Oval', 'tbmedia-expo-planner' ),
			'diamond'  => __( 'Diamond', 'tbmedia-expo-planner' ),
			'octagon'  => __( 'Octagon', 'tbmedia-expo-planner' ),
		);
	}

	public static function box_editor( $post ) {
		wp_nonce_field( 'booth_plan_save', 'booth_plan_nonce' );
		$shapes = self::shape_names();
		$d      = 'form="bplan-detached"';
		?>
		<div class="bplan-ed" id="bplan-ed">
			<div class="bplan-ed__bar">
				<div class="bplan-ed__group">
					<span class="bplan-ed__bginfo" data-bginfo hidden>
						<img alt="" data-bgthumb>
						<span data-bgname></span>
					</span>
					<button type="button" class="button" data-a="bg"><?php esc_html_e( 'Choose hall drawing', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-a="bg-adjust" hidden title="<?php esc_attr_e( 'Move or scale the drawing under the booths', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Adjust drawing', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button-link bplan-ed__link-del" data-a="bg-remove" hidden><?php esc_html_e( 'Remove drawing', 'tbmedia-expo-planner' ); ?></button>
					<span class="bplan-ed__dims" title="<?php esc_attr_e( 'Plan size in drawing units. Set automatically when you choose a drawing.', 'tbmedia-expo-planner' ); ?>">
						<input type="number" <?php echo $d; // phpcs:ignore ?> min="10" max="50000" step="1" data-dim="w" aria-label="<?php esc_attr_e( 'Plan width', 'tbmedia-expo-planner' ); ?>">
						<span aria-hidden="true">×</span>
						<input type="number" <?php echo $d; // phpcs:ignore ?> min="10" max="50000" step="1" data-dim="h" aria-label="<?php esc_attr_e( 'Plan height', 'tbmedia-expo-planner' ); ?>">
						<span class="bplan-ed__meters" data-meters></span>
					</span>
					<button type="button" class="button" data-a="scale"><?php esc_html_e( 'Scale in metres', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-a="hall" title="<?php esc_attr_e( 'Draw the hall, walls and rooms directly in the editor', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Draw hall', 'tbmedia-expo-planner' ); ?></button>
				</div>
				<div class="bplan-ed__group bplan-ed__shapes" role="group" aria-label="<?php esc_attr_e( 'Add booth', 'tbmedia-expo-planner' ); ?>">
					<span class="bplan-ed__label"><?php esc_html_e( 'Add booth:', 'tbmedia-expo-planner' ); ?></span>
					<?php foreach ( $shapes as $key => $label ) : ?>
						<button type="button" class="button bplan-ed__shape" data-add="<?php echo esc_attr( $key ); ?>" title="<?php echo esc_attr( $label ); ?>">
							<?php echo self::shape_icon( $key ); // phpcs:ignore ?>
							<span><?php echo esc_html( $label ); ?></span>
						</button>
					<?php endforeach; ?>
				</div>
				<div class="bplan-ed__group">
					<label class="bplan-ed__check"><input type="checkbox" <?php echo $d; // phpcs:ignore ?> data-a="grid" checked> <?php esc_html_e( 'Grid', 'tbmedia-expo-planner' ); ?></label>
					<button type="button" class="button" data-a="undo" disabled title="Ctrl+Z"><?php esc_html_e( 'Undo', 'tbmedia-expo-planner' ); ?></button>
				</div>
				<div class="bplan-ed__group bplan-ed__zoom">
					<button type="button" class="button" data-a="zoom-out" aria-label="<?php esc_attr_e( 'Zoom out', 'tbmedia-expo-planner' ); ?>">−</button>
					<span class="bplan-ed__zoomval" data-zoom>100%</span>
					<button type="button" class="button" data-a="zoom-in" aria-label="<?php esc_attr_e( 'Zoom in', 'tbmedia-expo-planner' ); ?>">+</button>
					<button type="button" class="button" data-a="fit"><?php esc_html_e( 'Adjust', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-a="max"><?php esc_html_e( 'Full view', 'tbmedia-expo-planner' ); ?></button>
				</div>
			</div>

			<div class="bplan-ed__adjust" data-adjust hidden>
				<strong data-adjust-title><?php esc_html_e( 'Adjusting the drawing', 'tbmedia-expo-planner' ); ?></strong>
				<span class="bplan-ed__adjust-hint"><?php esc_html_e( 'Drag the drawing to match the booths. Arrow keys move it by 1 unit, with Shift by one grid cell.', 'tbmedia-expo-planner' ); ?></span>
				<span class="bplan-ed__adjust-ctrl">
					<button type="button" class="button" data-a="adj-out" aria-label="<?php esc_attr_e( 'Shrink drawing', 'tbmedia-expo-planner' ); ?>">−</button>
					<label><span class="screen-reader-text"><?php esc_html_e( 'Drawing scale in percent', 'tbmedia-expo-planner' ); ?></span>
						<input type="number" <?php echo $d; // phpcs:ignore ?> data-adj="scale" min="5" max="2000" step="0.5">
					</label>%
					<button type="button" class="button" data-a="adj-in" aria-label="<?php esc_attr_e( 'Enlarge drawing', 'tbmedia-expo-planner' ); ?>">+</button>
					<label class="bplan-ed__adjust-rot"><?php esc_html_e( 'Rotation', 'tbmedia-expo-planner' ); ?>
						<input type="number" <?php echo $d; // phpcs:ignore ?> data-adj="rot" min="-360" max="360" step="0.5">°
					</label>
					<button type="button" class="button" data-a="adj-fit"><?php esc_html_e( 'Fit to plan', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button button-primary" data-a="adj-done"><?php esc_html_e( 'Done', 'tbmedia-expo-planner' ); ?></button>
				</span>
			</div>

			<div class="bplan-ed__scalebar" data-scalebar hidden>
				<strong><?php esc_html_e( 'Plan scale', 'tbmedia-expo-planner' ); ?></strong>
				<span class="bplan-ed__scale-grp">
					<label><?php esc_html_e( 'The plan is', 'tbmedia-expo-planner' ); ?>
						<input type="number" <?php echo $d; // phpcs:ignore ?> data-sc="w" min="0.1" step="0.1" placeholder="<?php esc_attr_e( 'e.g. 60', 'tbmedia-expo-planner' ); ?>"> m
					</label>
					<span class="bplan-ed__scale-h" data-sc-h></span>
				</span>
				<span class="bplan-ed__scale-or"><?php esc_html_e( 'or', 'tbmedia-expo-planner' ); ?></span>
				<button type="button" class="button" data-a="measure"><?php esc_html_e( 'Measure a segment on the drawing', 'tbmedia-expo-planner' ); ?></button>
				<span class="bplan-ed__scale-grp" data-sc-measure hidden>
					<label><?php esc_html_e( 'The marked segment is', 'tbmedia-expo-planner' ); ?>
						<input type="number" <?php echo $d; // phpcs:ignore ?> data-sc="len" min="0.01" step="0.01"> m
					</label>
					<button type="button" class="button button-primary" data-a="measure-apply"><?php esc_html_e( 'Set scale', 'tbmedia-expo-planner' ); ?></button>
				</span>
				<label class="bplan-ed__check" title="<?php esc_attr_e( 'When the scale changes, booths keep their size in metres (their size on the drawing changes).', 'tbmedia-expo-planner' ); ?>">
					<input type="checkbox" <?php echo $d; // phpcs:ignore ?> data-sc="keep" checked> <?php esc_html_e( 'Keep booth sizes in metres', 'tbmedia-expo-planner' ); ?>
				</label>
				<span class="bplan-ed__scale-end">
					<button type="button" class="button-link bplan-ed__link-del" data-a="scale-off"><?php esc_html_e( 'Turn scale off', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button button-primary" data-a="scale-done"><?php esc_html_e( 'Done', 'tbmedia-expo-planner' ); ?></button>
				</span>
				<span class="bplan-ed__scale-info" data-sc-info></span>
			</div>

			<div class="bplan-ed__hallbar" data-hallbar hidden>
				<strong><?php esc_html_e( 'Hall drawing tools', 'tbmedia-expo-planner' ); ?></strong>
				<span class="bplan-ed__hall-tools" role="group" aria-label="<?php esc_attr_e( 'Drawing tools', 'tbmedia-expo-planner' ); ?>">
					<button type="button" class="button" data-hall-tool="select" title="<?php esc_attr_e( 'Select and edit drawn elements', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Select', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-hall-tool="wall" title="<?php esc_attr_e( 'Click successive wall points; double-click or Enter finishes', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Wall', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-hall-tool="rectwall" title="<?php esc_attr_e( 'Drag to draw four walls as a rectangle', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Rectangle of walls', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-hall-tool="floor" title="<?php esc_attr_e( 'Click the room corners; clicking the first point or Enter closes it', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Room', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-hall-tool="rectfloor" title="<?php esc_attr_e( 'Drag to draw a rectangular room or area', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Rectangular room', 'tbmedia-expo-planner' ); ?></button>
				</span>
				<span class="bplan-ed__hall-props" data-hall-props hidden>
					<label><?php esc_html_e( 'Color', 'tbmedia-expo-planner' ); ?>
						<input type="color" <?php echo $d; // phpcs:ignore ?> data-hf="c">
					</label>
					<span class="bplan-ed__swatches" data-hall-swatches></span>
					<label data-hf-box="wall"><?php esc_html_e( 'Wall thickness', 'tbmedia-expo-planner' ); ?><span data-unit></span>
						<input type="number" <?php echo $d; // phpcs:ignore ?> data-hf="wd" min="0.01" step="0.05">
					</label>
					<label data-hf-box="wall"><input type="checkbox" <?php echo $d; // phpcs:ignore ?> data-hf="cl"> <?php esc_html_e( 'Closed (outline)', 'tbmedia-expo-planner' ); ?></label>
					<label data-hf-box="floor"><?php esc_html_e( 'Name', 'tbmedia-expo-planner' ); ?>
						<input type="text" <?php echo $d; // phpcs:ignore ?> data-hf="n" maxlength="80" placeholder="<?php esc_attr_e( 'e.g. Stage, Gaming zone', 'tbmedia-expo-planner' ); ?>">
					</label>
					<label data-hf-box="floor"><?php esc_html_e( 'Opacity', 'tbmedia-expo-planner' ); ?>
						<input type="range" <?php echo $d; // phpcs:ignore ?> data-hf="op" min="10" max="100" step="5">
					</label>
					<span class="bplan-ed__hall-geom">
						<label><?php esc_html_e( 'Width', 'tbmedia-expo-planner' ); ?><span data-unit></span>
							<input type="number" <?php echo $d; // phpcs:ignore ?> data-hf="bw" min="0.01" step="0.1">
						</label>
						<label><?php esc_html_e( 'Length', 'tbmedia-expo-planner' ); ?><span data-unit></span>
							<input type="number" <?php echo $d; // phpcs:ignore ?> data-hf="bh" min="0.01" step="0.1">
						</label>
						<label>X<span data-unit></span>
							<input type="number" <?php echo $d; // phpcs:ignore ?> data-hf="bx" step="0.1">
						</label>
						<label>Y<span data-unit></span>
							<input type="number" <?php echo $d; // phpcs:ignore ?> data-hf="by" step="0.1">
						</label>
					</span>
					<span class="bplan-ed__hall-rot" role="group" aria-label="<?php esc_attr_e( 'Rotate element', 'tbmedia-expo-planner' ); ?>">
						<button type="button" class="button" data-a="hall-rot-l90" title="<?php esc_attr_e( 'Rotate 90° left', 'tbmedia-expo-planner' ); ?>">↺ 90°</button>
						<button type="button" class="button" data-a="hall-rot-l15" title="<?php esc_attr_e( 'Rotate 15° left', 'tbmedia-expo-planner' ); ?>">↺ 15°</button>
						<button type="button" class="button" data-a="hall-rot-r15" title="<?php esc_attr_e( 'Rotate 15° right', 'tbmedia-expo-planner' ); ?>">↻ 15°</button>
						<button type="button" class="button" data-a="hall-rot-r90" title="<?php esc_attr_e( 'Rotate 90° right', 'tbmedia-expo-planner' ); ?>">↻ 90°</button>
					</span>
					<button type="button" class="button" data-a="hall-front" title="<?php esc_attr_e( 'Bring to front (above other elements of the same kind)', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Bring to front', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-a="hall-back" title="<?php esc_attr_e( 'Send to back', 'tbmedia-expo-planner' ); ?>"><?php esc_html_e( 'Send to back', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button" data-a="hall-dup" title="Ctrl+D"><?php esc_html_e( 'Duplicate', 'tbmedia-expo-planner' ); ?></button>
					<button type="button" class="button bplan-ed__del" data-a="hall-del" title="Delete"><?php esc_html_e( 'Delete element', 'tbmedia-expo-planner' ); ?></button>
				</span>
				<span class="bplan-ed__scale-end">
					<button type="button" class="button button-primary" data-a="hall-done"><?php esc_html_e( 'Done', 'tbmedia-expo-planner' ); ?></button>
				</span>
				<span class="bplan-ed__hall-list" data-hall-list aria-label="<?php esc_attr_e( 'Hall elements', 'tbmedia-expo-planner' ); ?>"></span>
				<span class="bplan-ed__scale-info" data-hall-info></span>
			</div>

			<div class="bplan-ed__main">
				<div class="bplan-ed__canvas" tabindex="0" aria-label="<?php esc_attr_e( 'Plan canvas. Arrows move the selected booth, Delete removes it.', 'tbmedia-expo-planner' ); ?>">
					<p class="bplan-ed__empty" hidden><?php esc_html_e( 'Start with a hall drawing (SVG, PNG or JPG) or add booths straight away on a blank board.', 'tbmedia-expo-planner' ); ?></p>
				</div>

				<aside class="bplan-ed__side">
					<section class="bplan-ed__panel bplan-ed__props">
						<div class="bplan-ed__alignbar" data-alignbar hidden>
							<span class="bplan-ed__caption" data-align-title><?php esc_html_e( 'Align', 'tbmedia-expo-planner' ); ?></span>
							<div class="bplan-ed__alignbtns" role="group" aria-label="<?php esc_attr_e( 'Booth alignment', 'tbmedia-expo-planner' ); ?>">
								<?php foreach ( self::align_buttons() as $key => $btn ) : ?>
									<?php if ( '|' === $key[0] ) : ?>
										<span class="bplan-ed__alignsep" aria-hidden="true"></span>
									<?php else : ?>
										<button type="button" class="button bplan-ed__alignbtn" data-a="al-<?php echo esc_attr( $key ); ?>" title="<?php echo esc_attr( $btn[0] ); ?>" aria-label="<?php echo esc_attr( $btn[0] ); ?>">
											<svg viewBox="0 0 24 24" aria-hidden="true"><?php echo $btn[1]; // phpcs:ignore ?></svg>
										</button>
									<?php endif; ?>
								<?php endforeach; ?>
							</div>
						</div>

						<div class="bplan-ed__multi" data-multi hidden>
							<p class="bplan-ed__multi-count" data-multi-count></p>
							<label class="bplan-ed__row"><?php esc_html_e( 'Zone for selected', 'tbmedia-expo-planner' ); ?>
								<select <?php echo $d; // phpcs:ignore ?> data-multi-zone>
									<option value="__keep"><?php esc_html_e( '— no change —', 'tbmedia-expo-planner' ); ?></option>
									<option value=""><?php esc_html_e( 'No zone', 'tbmedia-expo-planner' ); ?></option>
								</select>
							</label>
							<div class="bplan-ed__row bplan-ed__grouprot">
								<span class="bplan-ed__caption"><?php esc_html_e( 'Rotate the whole group', 'tbmedia-expo-planner' ); ?></span>
								<span>
									<input type="number" <?php echo $d; // phpcs:ignore ?> data-group-rot value="15" step="1" min="-360" max="360" aria-label="<?php esc_attr_e( 'Group rotation angle in degrees', 'tbmedia-expo-planner' ); ?>">°
									<button type="button" class="button" data-a="grp-rot-l" title="<?php esc_attr_e( 'Rotate left', 'tbmedia-expo-planner' ); ?>">↺</button>
									<button type="button" class="button" data-a="grp-rot-r" title="<?php esc_attr_e( 'Rotate right', 'tbmedia-expo-planner' ); ?>">↻</button>
								</span>
							</div>
							<div class="bplan-ed__actions">
								<button type="button" class="button" data-a="copy-data" title="Ctrl+Shift+D"><?php esc_html_e( 'Copy with exhibitors', 'tbmedia-expo-planner' ); ?></button>
								<button type="button" class="button" data-a="dup" title="Ctrl+D"><?php esc_html_e( 'Duplicate shapes', 'tbmedia-expo-planner' ); ?></button>
								<button type="button" class="button bplan-ed__del" data-a="del" title="Delete"><?php esc_html_e( 'Delete selected', 'tbmedia-expo-planner' ); ?></button>
							</div>
							<p class="bplan-ed__multi-hint"><?php esc_html_e( 'Shift + click adds or removes a booth. Dragging on empty space selects an area, Ctrl+A selects all. Dragging a selected booth moves the whole group.', 'tbmedia-expo-planner' ); ?></p>
						</div>

						<p class="bplan-ed__none"><?php esc_html_e( 'Click a booth on the plan to enter the exhibitor, or add a new one with the buttons above.', 'tbmedia-expo-planner' ); ?></p>

						<div class="bplan-ed__form" hidden>
							<div class="bplan-ed__row bplan-ed__row--2">
								<label><?php esc_html_e( 'Number', 'tbmedia-expo-planner' ); ?>
									<input type="text" <?php echo $d; // phpcs:ignore ?> data-f="num" maxlength="20">
								</label>
								<label><?php esc_html_e( 'Shape', 'tbmedia-expo-planner' ); ?>
									<select <?php echo $d; // phpcs:ignore ?> data-f="shape">
										<?php foreach ( $shapes as $key => $label ) : ?>
											<option value="<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $label ); ?></option>
										<?php endforeach; ?>
									</select>
								</label>
							</div>
							<label class="bplan-ed__row"><?php esc_html_e( 'Exhibitor name', 'tbmedia-expo-planner' ); ?>
								<input type="text" <?php echo $d; // phpcs:ignore ?> data-f="name" maxlength="120" placeholder="<?php esc_attr_e( 'Empty = free booth', 'tbmedia-expo-planner' ); ?>">
							</label>
							<label class="bplan-ed__row"><?php esc_html_e( 'Name on the plan (line breaks)', 'tbmedia-expo-planner' ); ?>
								<textarea <?php echo $d; // phpcs:ignore ?> data-f="lname" rows="2" maxlength="200" placeholder="<?php esc_attr_e( 'Empty = exhibitor name wrapped automatically', 'tbmedia-expo-planner' ); ?>"></textarea>
								<small class="bplan-ed__count"><?php esc_html_e( 'Enter = new line. You can also type a short name used on the plan only.', 'tbmedia-expo-planner' ); ?></small>
							</label>
							<label class="bplan-ed__row"><?php esc_html_e( 'Zone', 'tbmedia-expo-planner' ); ?>
								<select <?php echo $d; // phpcs:ignore ?> data-f="zone">
									<option value=""><?php esc_html_e( 'No zone', 'tbmedia-expo-planner' ); ?></option>
								</select>
							</label>
							<label class="bplan-ed__row"><?php esc_html_e( 'Short description (on hover)', 'tbmedia-expo-planner' ); ?>
								<textarea <?php echo $d; // phpcs:ignore ?> data-f="desc" rows="4" maxlength="1000"></textarea>
								<small class="bplan-ed__count" data-count>0 / 1000</small>
							</label>
							<div class="bplan-ed__row bplan-ed__logo">
								<span class="bplan-ed__caption"><?php esc_html_e( 'Logo (optional)', 'tbmedia-expo-planner' ); ?></span>
								<div class="bplan-ed__logo-box">
									<img alt="" data-logo-img hidden>
									<button type="button" class="button" data-a="logo"><?php esc_html_e( 'Choose logo', 'tbmedia-expo-planner' ); ?></button>
									<button type="button" class="button-link bplan-ed__link-del" data-a="logo-remove" hidden><?php esc_html_e( 'Delete', 'tbmedia-expo-planner' ); ?></button>
								</div>
							</div>
							<label class="bplan-ed__row"><?php esc_html_e( 'Exhibitor website (optional)', 'tbmedia-expo-planner' ); ?>
								<input type="text" <?php echo $d; // phpcs:ignore ?> data-f="link" inputmode="url" placeholder="https://">
							</label>
							<label class="bplan-ed__check bplan-ed__row"><input type="checkbox" <?php echo $d; // phpcs:ignore ?> data-f="list"> <?php esc_html_e( 'Show on the exhibitor list', 'tbmedia-expo-planner' ); ?></label>

							<div class="bplan-ed__row">
								<span class="bplan-ed__caption"><?php esc_html_e( 'Color', 'tbmedia-expo-planner' ); ?></span>
								<small class="bplan-ed__zone-note" data-zone-note hidden></small>
								<div class="bplan-ed__colors" data-colors>
									<input type="color" <?php echo $d; // phpcs:ignore ?> data-f="color" aria-label="<?php esc_attr_e( 'Any color', 'tbmedia-expo-planner' ); ?>">
									<span class="bplan-ed__swatches" data-swatches></span>
								</div>
							</div>

							<div class="bplan-ed__row bplan-ed__row--4">
								<label>X<span data-unit></span> <input type="number" <?php echo $d; // phpcs:ignore ?> data-f="x" step="any"></label>
								<label>Y<span data-unit></span> <input type="number" <?php echo $d; // phpcs:ignore ?> data-f="y" step="any"></label>
								<label><?php esc_html_e( 'W', 'tbmedia-expo-planner' ); ?><span data-unit></span> <input type="number" <?php echo $d; // phpcs:ignore ?> data-f="w" min="0" step="any"></label>
								<label><?php esc_html_e( 'D', 'tbmedia-expo-planner' ); ?><span data-unit></span> <input type="number" <?php echo $d; // phpcs:ignore ?> data-f="h" min="0" step="any"></label>
							</div>
							<small class="bplan-ed__area" data-area hidden></small>
							<div class="bplan-ed__row bplan-ed__rot">
								<span class="bplan-ed__caption"><?php esc_html_e( 'Rotation', 'tbmedia-expo-planner' ); ?></span>
								<input type="range" <?php echo $d; // phpcs:ignore ?> data-f="r" min="0" max="359.5" step="0.5" aria-label="<?php esc_attr_e( 'Rotation in degrees', 'tbmedia-expo-planner' ); ?>">
								<input type="number" <?php echo $d; // phpcs:ignore ?> data-f="r2" min="-360" max="360" step="any" aria-label="<?php esc_attr_e( 'Rotation in degrees', 'tbmedia-expo-planner' ); ?>">°
							</div>
							<div class="bplan-ed__rotbtns">
								<button type="button" class="button" data-a="rot-l90" title="<?php esc_attr_e( 'Rotate 90° left', 'tbmedia-expo-planner' ); ?>">↺ 90°</button>
								<button type="button" class="button" data-a="rot-l15" title="<?php esc_attr_e( 'Rotate 15° left (Shift + [)', 'tbmedia-expo-planner' ); ?>">↺ 15°</button>
								<button type="button" class="button" data-a="rot-r15" title="<?php esc_attr_e( 'Rotate 15° right (Shift + ])', 'tbmedia-expo-planner' ); ?>">↻ 15°</button>
								<button type="button" class="button" data-a="rot-r90" title="<?php esc_attr_e( 'Rotate 90° right', 'tbmedia-expo-planner' ); ?>">↻ 90°</button>
								<button type="button" class="button-link" data-a="rot-0"><?php esc_html_e( 'No rotation', 'tbmedia-expo-planner' ); ?></button>
							</div>

							<label class="bplan-ed__row"><?php esc_html_e( 'Label rotation', 'tbmedia-expo-planner' ); ?>
								<select <?php echo $d; // phpcs:ignore ?> data-f="lrot">
									<option value=""><?php esc_html_e( 'As in plan settings', 'tbmedia-expo-planner' ); ?></option>
									<?php foreach ( self::label_rot_names() as $k => $label ) : ?>
										<option value="<?php echo esc_attr( $k ); ?>"><?php echo esc_html( $label ); ?></option>
									<?php endforeach; ?>
								</select>
							</label>

							<div class="bplan-ed__actions">
								<button type="button" class="button" data-a="copy-data" title="Ctrl+Shift+D"><?php esc_html_e( 'Copy with exhibitor', 'tbmedia-expo-planner' ); ?></button>
								<button type="button" class="button" data-a="dup" title="Ctrl+D"><?php esc_html_e( 'Duplicate shape', 'tbmedia-expo-planner' ); ?></button>
								<button type="button" class="button bplan-ed__del" data-a="del" title="Delete"><?php esc_html_e( 'Delete booth', 'tbmedia-expo-planner' ); ?></button>
							</div>
						</div>
					</section>

					<section class="bplan-ed__panel bplan-ed__booths">
						<div class="bplan-ed__booths-head">
							<strong data-total><?php esc_html_e( 'Booths', 'tbmedia-expo-planner' ); ?></strong>
							<input type="search" <?php echo $d; // phpcs:ignore ?> data-a="search" placeholder="<?php esc_attr_e( 'Search…', 'tbmedia-expo-planner' ); ?>" aria-label="<?php esc_attr_e( 'Search booths', 'tbmedia-expo-planner' ); ?>">
						</div>
						<ul class="bplan-ed__list" data-list></ul>
					</section>
				</aside>
			</div>

			<section class="bplan-ed__zones bplan-ed__layers-sec" aria-labelledby="bplan-layers-title">
				<div class="bplan-ed__zones-head">
					<div>
						<strong id="bplan-layers-title"><?php esc_html_e( 'Drawing layers', 'tbmedia-expo-planner' ); ?></strong>
						<span class="bplan-ed__zones-desc"><?php esc_html_e( 'Extra images above the hall drawing, e.g. your changes drawn in a separate file (ideally PNG or SVG with a transparent background). Each layer can be moved, scaled, rotated and given its own opacity. A layer without “On the page” is only a tracing guide in the editor.', 'tbmedia-expo-planner' ); ?></span>
					</div>
					<button type="button" class="button button-secondary" data-a="layer-add"><?php esc_html_e( 'Add layer from file', 'tbmedia-expo-planner' ); ?></button>
				</div>
				<p class="bplan-ed__zones-empty" data-layers-empty><?php esc_html_e( 'No extra layers.', 'tbmedia-expo-planner' ); ?></p>
				<div class="bplan-ed__layer-list" data-layers></div>
			</section>

			<section class="bplan-ed__zones" aria-labelledby="bplan-zones-title">
				<div class="bplan-ed__zones-head">
					<div>
						<strong id="bplan-zones-title"><?php esc_html_e( 'Zones', 'tbmedia-expo-planner' ); ?></strong>
						<span class="bplan-ed__zones-desc"><?php esc_html_e( 'Booths in a zone take its color. On the page the exhibitor list is grouped by zone, and clicking a zone shows it on the plan.', 'tbmedia-expo-planner' ); ?></span>
					</div>
					<button type="button" class="button button-secondary" data-a="zone-add"><?php esc_html_e( 'Add zone', 'tbmedia-expo-planner' ); ?></button>
				</div>
				<p class="bplan-ed__zones-empty" data-zones-empty><?php esc_html_e( 'No zones yet. Add a zone, e.g. “Retro Zone”, choose its color and assign booths to it.', 'tbmedia-expo-planner' ); ?></p>
				<div class="bplan-ed__zone-grid" data-zones></div>
			</section>

			<p class="bplan-ed__help">
				<?php esc_html_e( 'Drag a booth to move it; the corner handle resizes it (Shift keeps proportions, Alt turns off grid snapping). Rotation: round handle above the booth (Shift = 15° steps), keys [ ] by 1° (Shift by 15°) or the “Rotation” field. Several booths: Shift + click or drag on empty space, Ctrl+A selects all; the handle above a group rotates it. Pan with Space + drag or the middle mouse button. Keyboard: arrows move (Shift by one grid cell), Delete removes, Ctrl+D duplicates the shape, Ctrl+Shift+D copies with exhibitor, Ctrl+Z undoes, Esc deselects. Ctrl + mouse wheel zooms. “Draw hall” lets you draw walls and rooms (Shift = 45° angles, Alt = no snapping); double-click a drawn element to edit its shape, size, position, rotation, color, name and order. Save with “Publish” / “Update”.', 'tbmedia-expo-planner' ); ?>
			</p>

			<input type="hidden" name="booth_plan_data" id="bplan-data" value="">
			<noscript><p><?php esc_html_e( 'The plan editor requires JavaScript.', 'tbmedia-expo-planner' ); ?></p></noscript>
		</div>
		<?php
	}

	public static function box_code( $post ) {
		$code = '[booth_plan id="' . (int) $post->ID . '"]';
		?>
		<div class="bplan-code">
			<p><?php esc_html_e( 'Paste this code anywhere on a page: in Divi use a Text or Code module, in Gutenberg the Shortcode block.', 'tbmedia-expo-planner' ); ?></p>
			<div class="bplan-code__row">
				<input type="text" readonly value="<?php echo esc_attr( $code ); ?>" onfocus="this.select()" aria-label="<?php esc_attr_e( 'Plan code', 'tbmedia-expo-planner' ); ?>">
				<button type="button" class="button" data-bplan-copy="<?php echo esc_attr( $code ); ?>"><?php esc_html_e( 'Copy', 'tbmedia-expo-planner' ); ?></button>
			</div>
			<?php if ( 'publish' !== $post->post_status ) : ?>
				<p class="bplan-code__note"><?php esc_html_e( 'The plan will appear on the page once published.', 'tbmedia-expo-planner' ); ?></p>
			<?php endif; ?>

			<details class="bplan-code__more">
				<summary><?php esc_html_e( 'More shortcode options', 'tbmedia-expo-planner' ); ?></summary>
				<p><?php esc_html_e( 'Add attributes to change the look in one place only:', 'tbmedia-expo-planner' ); ?></p>
				<ul>
					<li><code>labels="number"</code> — <?php esc_html_e( 'numbers only (or “none”, “full”)', 'tbmedia-expo-planner' ); ?></li>
					<li><code>list="no"</code> — <?php esc_html_e( 'no exhibitor list below the plan', 'tbmedia-expo-planner' ); ?></li>
					<li><code>full_screen="no"</code> — <?php esc_html_e( 'no full screen button', 'tbmedia-expo-planner' ); ?></li>
					<li><code>height="70vh"</code> — <?php esc_html_e( 'maximum plan height', 'tbmedia-expo-planner' ); ?></li>
					<li><code>align="left"</code> — <?php esc_html_e( 'labels on booths (left, center, right)', 'tbmedia-expo-planner' ); ?></li>
					<li><code>description_align="center"</code> — <?php esc_html_e( 'text in the exhibitor description', 'tbmedia-expo-planner' ); ?></li>
					<li><code>view="3d"</code> — <?php esc_html_e( '3D illustration view (or “flat”)', 'tbmedia-expo-planner' ); ?></li>
					<li><code>label_rotation="vertical"</code> — <?php esc_html_e( 'auto, horizontal, vertical, diagonal, diagonal-down, along', 'tbmedia-expo-planner' ); ?></li>
				</ul>
				<p><?php esc_html_e( 'Example:', 'tbmedia-expo-planner' ); ?> <code>[booth_plan id="<?php echo (int) $post->ID; ?>" labels="number" height="80vh"]</code></p>
			</details>

			<?php if ( 'publish' === $post->post_status ) : ?>
				<?php $url = get_permalink( $post ); ?>
				<p class="bplan-code__page">
					<strong><?php esc_html_e( 'Standalone plan page', 'tbmedia-expo-planner' ); ?></strong><br>
					<?php esc_html_e( 'Full screen without menu and footer, for a TV at the entrance or a QR code.', 'tbmedia-expo-planner' ); ?><br>
					<a href="<?php echo esc_url( $url ); ?>" target="_blank" rel="noopener"><?php esc_html_e( 'Open plan page', 'tbmedia-expo-planner' ); ?></a>
					<br><button type="button" class="button-link" data-bplan-copy="<?php echo esc_attr( $url ); ?>"><?php esc_html_e( 'Copy address', 'tbmedia-expo-planner' ); ?></button>
				</p>
				<p class="bplan-code__note"><?php esc_html_e( 'Add ?booth=12 to the address so the plan opens on that booth (e.g. a QR code at the booth).', 'tbmedia-expo-planner' ); ?></p>
			<?php endif; ?>
		</div>
		<?php
	}

	public static function box_opts( $post ) {
		$opts = BoothPlan_Data::get( $post->ID )['opts'];
		?>
		<div class="bplan-opts">
			<p>
				<label for="bplan-opt-labels"><strong><?php esc_html_e( 'Booth labels', 'tbmedia-expo-planner' ); ?></strong></label><br>
				<select id="bplan-opt-labels" name="booth_plan_opts[labels]">
					<option value="both" <?php selected( $opts['labels'], 'both' ); ?>><?php esc_html_e( 'Number and exhibitor name', 'tbmedia-expo-planner' ); ?></option>
					<option value="num" <?php selected( $opts['labels'], 'num' ); ?>><?php esc_html_e( 'Number only', 'tbmedia-expo-planner' ); ?></option>
					<option value="none" <?php selected( $opts['labels'], 'none' ); ?>><?php esc_html_e( 'No labels', 'tbmedia-expo-planner' ); ?></option>
				</select>
			</p>
			<?php
			$aligns = array(
				'left'   => __( 'Left', 'tbmedia-expo-planner' ),
				'center' => __( 'Center', 'tbmedia-expo-planner' ),
				'right'  => __( 'Right', 'tbmedia-expo-planner' ),
			);
			?>
			<p>
				<label for="bplan-opt-view"><strong><?php esc_html_e( 'Plan view', 'tbmedia-expo-planner' ); ?></strong></label><br>
				<select id="bplan-opt-view" name="booth_plan_opts[view]">
					<option value="flat" <?php selected( $opts['view'], 'flat' ); ?>><?php esc_html_e( 'Flat (from above)', 'tbmedia-expo-planner' ); ?></option>
					<option value="3d" <?php selected( $opts['view'], '3d' ); ?>><?php esc_html_e( '3D illustration (isometric)', 'tbmedia-expo-planner' ); ?></option>
				</select>
				<span class="description"><?php esc_html_e( 'In 3D view taken booths are solid blocks and free ones are floor markings. The editor always shows the plan from above; you will see the 3D view on the page after saving.', 'tbmedia-expo-planner' ); ?></span>
			</p>
			<p>
				<label for="bplan-opt-num-pos"><strong><?php esc_html_e( 'Booth number on the plan', 'tbmedia-expo-planner' ); ?></strong></label><br>
				<select id="bplan-opt-num-pos" name="booth_plan_opts[num_pos]">
					<option value="above" <?php selected( $opts['num_pos'], 'above' ); ?>><?php esc_html_e( 'Above the name (larger)', 'tbmedia-expo-planner' ); ?></option>
					<option value="inline" <?php selected( $opts['num_pos'], 'inline' ); ?>><?php esc_html_e( 'Before the name, on the same line', 'tbmedia-expo-planner' ); ?></option>
				</select>
			</p>
			<p>
				<label for="bplan-opt-lrot"><strong><?php esc_html_e( 'Label rotation on booths', 'tbmedia-expo-planner' ); ?></strong></label><br>
				<select id="bplan-opt-lrot" name="booth_plan_opts[label_rot]">
					<?php foreach ( self::label_rot_names() as $k => $label ) : ?>
						<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $opts['label_rot'], $k ); ?>><?php echo esc_html( $label ); ?></option>
					<?php endforeach; ?>
				</select>
				<span class="description"><?php esc_html_e( 'Automatic: the label rotates with the booth (always readable, never upside down). An unrotated booth has a horizontal label, and if it would be too small, vertical or diagonal, so all names keep the same size.', 'tbmedia-expo-planner' ); ?></span>
			</p>
			<fieldset class="bplan-opts__group">
				<legend><strong><?php esc_html_e( 'Title and description', 'tbmedia-expo-planner' ); ?></strong></legend>
				<?php
				$fonts = BoothPlan_Data::font_stacks();
				foreach ( array(
					'title' => array( __( 'Title font', 'tbmedia-expo-planner' ), __( 'exhibitor names on the plan and in the description, numbers, list headings', 'tbmedia-expo-planner' ), 10, 60 ),
					'desc'  => array( __( 'Description font', 'tbmedia-expo-planner' ), __( 'exhibitor description, exhibitor list, link', 'tbmedia-expo-planner' ), 10, 36 ),
				) as $part => $cfg ) :
					?>
					<label for="bplan-opt-font-<?php echo esc_attr( $part ); ?>"><?php echo esc_html( $cfg[0] ); ?></label>
					<select id="bplan-opt-font-<?php echo esc_attr( $part ); ?>" name="booth_plan_opts[font_<?php echo esc_attr( $part ); ?>]" data-font-select="<?php echo esc_attr( $part ); ?>">
						<?php foreach ( $fonts as $k => $fnt ) : ?>
							<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $opts[ 'font_' . $part ], $k ); ?> style="<?php echo esc_attr( $fnt[1] ? 'font-family:' . $fnt[1] : '' ); ?>"><?php echo esc_html( $fnt[0] ); ?></option>
						<?php endforeach; ?>
					</select>
					<span class="bplan-opts__custom" data-font-custom="<?php echo esc_attr( $part ); ?>" <?php echo 'custom' === $opts[ 'font_' . $part ] ? '' : 'hidden'; ?>>
						<input type="text" id="bplan-opt-font-<?php echo esc_attr( $part ); ?>-custom" name="booth_plan_opts[font_<?php echo esc_attr( $part ); ?>_custom]" value="<?php echo esc_attr( $opts[ 'font_' . $part . '_custom' ] ); ?>" placeholder="<?php esc_attr_e( 'e.g. Poppins', 'tbmedia-expo-planner' ); ?>" class="widefat">
					</span>
					<label for="bplan-opt-size-<?php echo esc_attr( $part ); ?>" class="bplan-opts__inline">
						<?php echo esc_html( 'title' === $part ? __( 'Title size in the description', 'tbmedia-expo-planner' ) : __( 'Description size', 'tbmedia-expo-planner' ) ); ?>
						<input type="number" id="bplan-opt-size-<?php echo esc_attr( $part ); ?>" name="booth_plan_opts[size_<?php echo esc_attr( $part ); ?>]" value="<?php echo esc_attr( $opts[ 'size_' . $part ] ); ?>" min="<?php echo (int) $cfg[2]; ?>" max="<?php echo (int) $cfg[3]; ?>" step="1" placeholder="<?php esc_attr_e( 'auto', 'tbmedia-expo-planner' ); ?>"> px
					</label>
					<span class="description bplan-opts__note"><?php echo esc_html( $cfg[1] ); ?></span>
				<?php endforeach; ?>
				<span class="description"><?php esc_html_e( 'Empty size = automatic, depending on the screen. Booth labels size themselves. System fonts are not loaded from external servers; “Custom” works if the theme already loads that font.', 'tbmedia-expo-planner' ); ?></span>
			</fieldset>
			<fieldset class="bplan-opts__group">
				<legend><strong><?php esc_html_e( 'Exhibitor description and logo', 'tbmedia-expo-planner' ); ?></strong></legend>
				<label for="bplan-opt-card-layout"><?php esc_html_e( 'Description layout', 'tbmedia-expo-planner' ); ?></label>
				<select id="bplan-opt-card-layout" name="booth_plan_opts[card_layout]">
					<option value="vertical" <?php selected( $opts['card_layout'], 'vertical' ); ?>><?php esc_html_e( 'Vertical (stacked)', 'tbmedia-expo-planner' ); ?></option>
					<option value="horizontal" <?php selected( $opts['card_layout'], 'horizontal' ); ?>><?php esc_html_e( 'Horizontal (logo left, text right)', 'tbmedia-expo-planner' ); ?></option>
				</select>
				<label for="bplan-opt-logo-pos"><?php esc_html_e( 'Logo in vertical layout', 'tbmedia-expo-planner' ); ?></label>
				<select id="bplan-opt-logo-pos" name="booth_plan_opts[logo_pos]">
					<option value="side" <?php selected( $opts['logo_pos'], 'side' ); ?>><?php esc_html_e( 'Next to the title', 'tbmedia-expo-planner' ); ?></option>
					<option value="above" <?php selected( $opts['logo_pos'], 'above' ); ?>><?php esc_html_e( 'Above the description', 'tbmedia-expo-planner' ); ?></option>
				</select>
				<label for="bplan-opt-logo-fit"><?php esc_html_e( 'In a 1:1 square', 'tbmedia-expo-planner' ); ?></label>
				<select id="bplan-opt-logo-fit" name="booth_plan_opts[logo_fit]">
					<option value="contain" <?php selected( $opts['logo_fit'], 'contain' ); ?>><?php esc_html_e( 'Whole logo, with margin', 'tbmedia-expo-planner' ); ?></option>
					<option value="cover" <?php selected( $opts['logo_fit'], 'cover' ); ?>><?php esc_html_e( 'Fill the square (crop edges)', 'tbmedia-expo-planner' ); ?></option>
				</select>
				<label for="bplan-opt-logo-size" class="bplan-opts__inline"><?php esc_html_e( 'Square size', 'tbmedia-expo-planner' ); ?>
					<input type="number" id="bplan-opt-logo-size" name="booth_plan_opts[logo_size]" value="<?php echo esc_attr( $opts['logo_size'] ); ?>" min="24" max="320" step="1" placeholder="<?php esc_attr_e( 'auto', 'tbmedia-expo-planner' ); ?>"> px
				</label>
				<span class="description"><?php esc_html_e( 'The logo always sits in a square, whatever the file proportions. Automatic: 52 px next to the title, 112 px above the description.', 'tbmedia-expo-planner' ); ?></span>
			</fieldset>
			<fieldset class="bplan-opts__align">
				<legend><strong><?php esc_html_e( 'Text alignment', 'tbmedia-expo-planner' ); ?></strong></legend>
				<label for="bplan-opt-align"><?php esc_html_e( 'On booths', 'tbmedia-expo-planner' ); ?></label>
				<select id="bplan-opt-align" name="booth_plan_opts[align]">
					<?php foreach ( $aligns as $k => $label ) : ?>
						<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $opts['align'], $k ); ?>><?php echo esc_html( $label ); ?></option>
					<?php endforeach; ?>
				</select>
				<label for="bplan-opt-card-align"><?php esc_html_e( 'In the exhibitor description', 'tbmedia-expo-planner' ); ?></label>
				<select id="bplan-opt-card-align" name="booth_plan_opts[card_align]">
					<?php foreach ( $aligns as $k => $label ) : ?>
						<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $opts['card_align'], $k ); ?>><?php echo esc_html( $label ); ?></option>
					<?php endforeach; ?>
				</select>
			</fieldset>
			<p>
				<input type="hidden" name="booth_plan_opts[list]" value="0">
				<label><input type="checkbox" name="booth_plan_opts[list]" value="1" <?php checked( $opts['list'] ); ?>> <?php esc_html_e( 'Exhibitor list with search', 'tbmedia-expo-planner' ); ?></label>
			</p>
			<p>
				<input type="hidden" name="booth_plan_opts[scalebar]" value="0">
				<label><input type="checkbox" name="booth_plan_opts[scalebar]" value="1" <?php checked( $opts['scalebar'] ); ?>> <?php esc_html_e( 'Scale bar (e.g. “10 m”) on the plan', 'tbmedia-expo-planner' ); ?></label><br>
				<input type="hidden" name="booth_plan_opts[dims]" value="0">
				<label><input type="checkbox" name="booth_plan_opts[dims]" value="1" <?php checked( $opts['dims'] ); ?>> <?php esc_html_e( 'Booth dimensions in the description (e.g. 3 × 2 m, 6 m²)', 'tbmedia-expo-planner' ); ?></label>
				<span class="description" style="display:block"><?php esc_html_e( 'Works when the plan has a scale in metres.', 'tbmedia-expo-planner' ); ?></span>
			</p>
			<p>
				<input type="hidden" name="booth_plan_opts[fullscreen]" value="0">
				<label><input type="checkbox" name="booth_plan_opts[fullscreen]" value="1" <?php checked( $opts['fullscreen'] ); ?>> <?php esc_html_e( 'Full screen button', 'tbmedia-expo-planner' ); ?></label>
			</p>
			<p>
				<label for="bplan-opt-height"><strong><?php esc_html_e( 'Maximum plan height', 'tbmedia-expo-planner' ); ?></strong></label><br>
				<input type="text" id="bplan-opt-height" name="booth_plan_opts[height]" value="<?php echo esc_attr( $opts['height'] ); ?>" placeholder="<?php esc_attr_e( 'e.g. 75vh or 700px', 'tbmedia-expo-planner' ); ?>" class="widefat">
				<span class="description"><?php esc_html_e( 'Empty = full width, height follows the drawing proportions.', 'tbmedia-expo-planner' ); ?></span>
			</p>
		</div>
		<?php
	}

	/* ------------------------------------------------------------------ */
	/* Saving */
	/* ------------------------------------------------------------------ */

	public static function save( $post_id, $post ) {
		if ( ! isset( $_POST['booth_plan_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['booth_plan_nonce'] ) ), 'booth_plan_save' ) ) {
			return;
		}
		if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		$current = BoothPlan_Data::get( $post_id );
		$data    = $current;

		// Editor data (JSON). Empty or broken = keep the existing plan.
		if ( isset( $_POST['booth_plan_data'] ) ) {
			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- sanitized in BoothPlan_Data::sanitize().
			$json = wp_unslash( $_POST['booth_plan_data'] );
			if ( is_string( $json ) && '' !== trim( $json ) ) {
				$decoded = json_decode( $json, true );
				if ( is_array( $decoded ) ) {
					$data['bg']     = isset( $decoded['bg'] ) ? $decoded['bg'] : 0;
					$data['bgt']    = isset( $decoded['bgt'] ) ? $decoded['bgt'] : array();
					$data['layers'] = isset( $decoded['layers'] ) && is_array( $decoded['layers'] ) ? $decoded['layers'] : array();
					$data['hall']   = isset( $decoded['hall'] ) && is_array( $decoded['hall'] ) ? $decoded['hall'] : array();
					$data['scale']  = isset( $decoded['scale'] ) ? $decoded['scale'] : 0;
					$data['w']      = isset( $decoded['w'] ) ? $decoded['w'] : $current['w'];
					$data['h']      = isset( $decoded['h'] ) ? $decoded['h'] : $current['h'];
					$data['booths'] = isset( $decoded['booths'] ) && is_array( $decoded['booths'] ) ? $decoded['booths'] : array();
					$data['zones']  = isset( $decoded['zones'] ) && is_array( $decoded['zones'] ) ? $decoded['zones'] : array();
				}
			}
		}

		if ( isset( $_POST['booth_plan_opts'] ) && is_array( $_POST['booth_plan_opts'] ) ) {
			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- sanitized in sanitize_opts().
			$data['opts'] = BoothPlan_Data::sanitize_opts( wp_unslash( $_POST['booth_plan_opts'] ) );
		}

		$clean = BoothPlan_Data::sanitize( $data );

		// update_post_meta() runs wp_unslash(), hence wp_slash(), so backslashes in descriptions are kept.
		update_post_meta( $post_id, BOOTH_PLAN_META, wp_slash( $clean ) );
	}

	/* ------------------------------------------------------------------ */
	/* Plan list and messages */
	/* ------------------------------------------------------------------ */

	public static function title_placeholder( $text, $post ) {
		if ( $post && BOOTH_PLAN_CPT === $post->post_type ) {
			return __( 'Plan name (e.g. Main hall)', 'tbmedia-expo-planner' );
		}
		return $text;
	}

	public static function messages( $messages ) {
		$m                          = __( 'Plan saved.', 'tbmedia-expo-planner' );
		$messages[ BOOTH_PLAN_CPT ] = array(
			0  => '',
			1  => $m,
			4  => $m,
			6  => __( 'Plan published. Copy the code from the “Code to embed on a page” box.', 'tbmedia-expo-planner' ),
			7  => $m,
			8  => __( 'Plan submitted for review.', 'tbmedia-expo-planner' ),
			10 => __( 'Plan draft saved.', 'tbmedia-expo-planner' ),
		);
		return $messages;
	}

	public static function columns( $cols ) {
		$out = array();
		foreach ( $cols as $k => $v ) {
			$out[ $k ] = $v;
			if ( 'title' === $k ) {
				$out['bplan_booths'] = __( 'Booths', 'tbmedia-expo-planner' );
				$out['bplan_code']   = __( 'Code', 'tbmedia-expo-planner' );
			}
		}
		return $out;
	}

	public static function column( $col, $post_id ) {
		if ( 'bplan_booths' === $col ) {
			$data  = BoothPlan_Data::get( $post_id );
			$total = count( $data['booths'] );
			$taken = 0;
			foreach ( $data['booths'] as $b ) {
				if ( '' !== $b['name'] ) {
					$taken++;
				}
			}
			/* translators: 1: taken, 2: all */
			/* translators: 1: number of taken booths, 2: number of all booths. */
			echo esc_html( sprintf( __( '%1$d of %2$d taken', 'tbmedia-expo-planner' ), $taken, $total ) );
		} elseif ( 'bplan_code' === $col ) {
			echo '<input type="text" readonly class="bplan-col-code" value="' . esc_attr( '[booth_plan id="' . (int) $post_id . '"]' ) . '" onfocus="this.select()" style="width:100%;max-width:230px;font-family:monospace">';
		}
	}

	/* ------------------------------------------------------------------ */
	/* Editor assets */
	/* ------------------------------------------------------------------ */

	public static function assets( $hook ) {
		if ( 'post.php' !== $hook && 'post-new.php' !== $hook ) {
			return;
		}
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || BOOTH_PLAN_CPT !== $screen->post_type ) {
			return;
		}

		$post = get_post();
		$data = $post ? BoothPlan_Data::get( $post->ID ) : BoothPlan_Data::defaults();

		$logos = array();
		foreach ( $data['booths'] as $b ) {
			if ( $b['logo'] && ! isset( $logos[ $b['logo'] ] ) ) {
				$logos[ $b['logo'] ] = BoothPlan_Data::img_url( $b['logo'], 'thumbnail' );
			}
		}

		wp_enqueue_media();
		wp_enqueue_style( 'booth-plan-editor', BOOTH_PLAN_URL . 'assets/admin/editor.css', array(), BOOTH_PLAN_VERSION );
		wp_enqueue_script( 'booth-plan-editor', BOOTH_PLAN_URL . 'assets/admin/editor.js', array( 'jquery', 'booth-plan-labels' ), BOOTH_PLAN_VERSION, true );

		$cfg = array(
			'data'   => array(
				'bg'     => $data['bg'],
				'bgt'    => $data['bgt'] ? $data['bgt'] : null,
				'scale'  => $data['scale'],
				'layers' => array_map(
					function ( $l ) {
						$l['url'] = BoothPlan_Data::img_url( $l['img'], 'full' );
						return $l;
					},
					$data['layers']
				),
				'hall'   => $data['hall'],
				'w'      => $data['w'],
				'h'      => $data['h'],
				'zones'  => $data['zones'],
				'booths' => $data['booths'],
			),
			'bgUrl'  => BoothPlan_Data::img_url( $data['bg'], 'full' ),
			'bgName' => $data['bg'] ? wp_basename( (string) get_attached_file( $data['bg'] ) ) : '',
			'logos'  => (object) $logos,
			'svgOk'  => current_user_can( 'unfiltered_html' ),
			'fonts'  => (object) array_map(
				function ( $x ) {
					return $x[1];
				},
				BoothPlan_Data::font_stacks()
			),
		);

		wp_add_inline_script(
			'booth-plan-editor',
			'window.BoothPlanEd = ' . wp_json_encode( $cfg, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE ) . ';',
			'before'
		);
	}

	/* ------------------------------------------------------------------ */
	/* SVG                                                                 */
	/* ------------------------------------------------------------------ */

	private static function can_svg() {
		return function_exists( 'wp_get_current_user' ) && current_user_can( 'unfiltered_html' );
	}

	public static function svg_clean( $file ) {
		return self::can_svg() ? BoothPlan_Svg::prefilter( $file ) : $file;
	}

	public static function svg_mime( $mimes ) {
		if ( self::can_svg() ) {
			$mimes['svg'] = 'image/svg+xml';
		}
		return $mimes;
	}

	public static function svg_check( $data, $file, $filename, $mimes ) {
		if ( ! self::can_svg() ) {
			return $data;
		}
		$ext = strtolower( pathinfo( (string) $filename, PATHINFO_EXTENSION ) );
		if ( 'svg' !== $ext ) {
			return $data;
		}
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		$head = is_readable( $file ) ? file_get_contents( $file, false, null, 0, 8192 ) : '';
		if ( $head && false !== stripos( $head, '<svg' ) ) {
			$data['ext']  = 'svg';
			$data['type'] = 'image/svg+xml';
			if ( empty( $data['proper_filename'] ) ) {
				$data['proper_filename'] = false;
			}
		}
		return $data;
	}

	public static function svg_js( $response, $attachment ) {
		if ( isset( $response['mime'] ) && 'image/svg+xml' === $response['mime'] ) {
			$size = BoothPlan_Data::svg_size( get_attached_file( $attachment->ID ) );
			if ( $size ) {
				$response['width']  = (int) round( $size[0] );
				$response['height'] = (int) round( $size[1] );
			}
			$full              = array(
				'url'         => $response['url'],
				'width'       => isset( $response['width'] ) ? $response['width'] : 0,
				'height'      => isset( $response['height'] ) ? $response['height'] : 0,
				'orientation' => ( isset( $response['width'], $response['height'] ) && $response['height'] > $response['width'] ) ? 'portrait' : 'landscape',
			);
			$response['sizes'] = array(
				'full'      => $full,
				'medium'    => $full,
				'thumbnail' => $full,
			);
			$response['image'] = array( 'src' => $response['url'] );
			$response['icon']  = $response['url'];
		}
		return $response;
	}
}
