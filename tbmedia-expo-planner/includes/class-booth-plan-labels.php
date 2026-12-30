<?php
/**
 * Booth label layout, the PHP counterpart of assets/public/labels.js. Numbers: one common size. Names: uppercase, up to 3 lines, one common size. Character widths are estimated here; labels.js measures them exactly.
 * @package BoothPlan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class BoothPlan_Labels {

	const LH        = 1.12;
	const GAP       = 0.34;
	const MAX_LINES = 3;
	const OUTLIER   = 0.55;

	/** Width of bold sans-serif capitals (em). */
	const CHARS = array(
		'A' => 0.722, 'B' => 0.722, 'C' => 0.722, 'D' => 0.722, 'E' => 0.667, 'F' => 0.611, 'G' => 0.778,
		'H' => 0.722, 'I' => 0.278, 'J' => 0.556, 'K' => 0.722, 'L' => 0.611, 'M' => 0.833, 'N' => 0.722,
		'O' => 0.778, 'P' => 0.667, 'Q' => 0.778, 'R' => 0.722, 'S' => 0.667, 'T' => 0.611, 'U' => 0.722,
		'V' => 0.667, 'W' => 0.944, 'X' => 0.667, 'Y' => 0.667, 'Z' => 0.611, ' ' => 0.278, '.' => 0.278,
		',' => 0.278, '-' => 0.333, ':' => 0.333, '&' => 0.722, '/' => 0.278, '"' => 0.474, "'" => 0.238,
		'(' => 0.333, ')' => 0.333, '!' => 0.333, '+' => 0.584,
	);

	const PL = array(
		'Ą' => 'A', 'Ć' => 'C', 'Ę' => 'E', 'Ł' => 'L', 'Ń' => 'N', 'Ó' => 'O', 'Ś' => 'S', 'Ź' => 'Z', 'Ż' => 'Z',
		'Ä' => 'A', 'Ö' => 'O', 'Ü' => 'U', 'É' => 'E', 'Č' => 'C', 'Š' => 'S', 'Ž' => 'Z',
	);

	public static function upper( $s ) {
		$s = trim( (string) $s );
		if ( function_exists( 'mb_strtoupper' ) ) {
			return mb_strtoupper( $s, 'UTF-8' );
		}
		// Server without mbstring: strtoupper() does not handle non-ASCII letters.
		return strtr(
			strtoupper( $s ),
			array( 'ą' => 'Ą', 'ć' => 'Ć', 'ę' => 'Ę', 'ł' => 'Ł', 'ń' => 'Ń', 'ó' => 'Ó', 'ś' => 'Ś', 'ź' => 'Ź', 'ż' => 'Ż', 'ä' => 'Ä', 'ö' => 'Ö', 'ü' => 'Ü', 'é' => 'É', 'č' => 'Č', 'š' => 'Š', 'ž' => 'Ž' )
		);
	}

	/** Words for wrapping; single letters are joined with the next word so they never end a line. */
	public static function words( $name ) {
		$out = array();
		$len = function ( $w ) {
			return function_exists( 'mb_strlen' ) ? mb_strlen( $w, 'UTF-8' ) : (int) preg_match_all( '/./u', $w );
		};
		foreach ( preg_split( '/\s+/u', trim( $name ) ) as $w ) {
			$last = count( $out ) - 1;
			if ( $last >= 0 && 1 === $len( $out[ $last ] ) ) {
				$out[ $last ] .= ' ' . $w;
			} elseif ( $last >= 0 && preg_match( '/ \S$/u', $out[ $last ] ) ) {
				$out[ $last ] .= ' ' . $w;
			} else {
				$out[] = $w;
			}
		}
		return $out;
	}

	/** Estimated text width at 1 px. */
	public static function width( $s ) {
		$w     = 0;
		$chars = preg_split( '//u', (string) $s, -1, PREG_SPLIT_NO_EMPTY );
		foreach ( $chars as $c ) {
			if ( isset( self::PL[ $c ] ) ) {
				$c = self::PL[ $c ];
			}
			if ( isset( self::CHARS[ $c ] ) ) {
				$w += self::CHARS[ $c ];
			} elseif ( ctype_digit( $c ) ) {
				$w += 0.556;
			} else {
				$w += 0.68;
			}
		}
		return $w;
	}

	private static function boxes( $b ) {
		$W   = $b['w'];
		$H   = $b['h'];
		$out = array();
		if ( 'circle' === $b['shape'] || 'ellipse' === $b['shape'] ) {
			foreach ( array( 16, 26, 36, 46, 56 ) as $deg ) {
				$t     = deg2rad( $deg );
				$out[] = array( 'w' => $W * cos( $t ) * 0.94, 'h' => $H * sin( $t ) * 0.94, 'dy' => 0 );
			}
		} elseif ( 'hexagon' === $b['shape'] ) {
			foreach ( array( 0.3, 0.5, 0.7, 0.88 ) as $k ) {
				$out[] = array( 'w' => $W * ( 1 - $k / 2 ) * 0.93, 'h' => $H * $k * 0.93, 'dy' => 0 );
			}
		} elseif ( 'diamond' === $b['shape'] ) {
			foreach ( array( 0.3, 0.45, 0.6 ) as $k ) {
				$out[] = array( 'w' => $W * ( 1 - $k ) * 0.92, 'h' => $H * $k * 0.92, 'dy' => 0 );
			}
		} elseif ( 'octagon' === $b['shape'] ) {
			foreach ( array( array( 1, 0.414 ), array( 0.707, 0.707 ), array( 0.414, 1 ) ) as $q ) {
				$out[] = array( 'w' => $W * $q[0] * 0.92, 'h' => $H * $q[1] * 0.92, 'dy' => 0 );
			}
		} elseif ( 'triangle' === $b['shape'] ) {
			foreach ( array( 0.4, 0.5, 0.6, 0.7 ) as $t ) {
				$out[] = array( 'w' => $W * $t * 0.9, 'h' => $H * ( 1 - $t ) * 0.84, 'dy' => $H * $t / 2 - $H * 0.03 );
			}
		} else {
			$pad   = min( $W, $H ) * 0.08;
			$out[] = array( 'w' => max( 1, $W - 2 * $pad ), 'h' => max( 1, $H - 2 * $pad ), 'dy' => 0 );
		}
		return $out;
	}

	private static function split( $words, $n, $m = null ) {
		if ( ! $m ) {
			$m = array( __CLASS__, 'width' );
		}
		$k = count( $words );
		if ( $n > $k ) {
			return null;
		}
		$lw   = function ( $a, $b ) use ( $words, $m ) {
			return call_user_func( $m, implode( ' ', array_slice( $words, $a, $b - $a ) ) );
		};
		$best = null;
		if ( 1 === $n ) {
			$best = array( 'w' => $lw( 0, $k ), 'cut' => array() );
		} elseif ( 2 === $n ) {
			for ( $i = 1; $i < $k; $i++ ) {
				$ww = max( $lw( 0, $i ), $lw( $i, $k ) );
				if ( ! $best || $ww < $best['w'] ) {
					$best = array( 'w' => $ww, 'cut' => array( $i ) );
				}
			}
		} else {
			for ( $i = 1; $i < $k - 1; $i++ ) {
				for ( $j = $i + 1; $j < $k; $j++ ) {
					$ww = max( $lw( 0, $i ), $lw( $i, $j ), $lw( $j, $k ) );
					if ( ! $best || $ww < $best['w'] ) {
						$best = array( 'w' => $ww, 'cut' => array( $i, $j ) );
					}
				}
			}
		}
		$cuts          = array_merge( array( 0 ), $best['cut'], array( $k ) );
		$best['lines'] = array();
		for ( $i = 0; $i < count( $cuts ) - 1; $i++ ) {
			$best['lines'][] = implode( ' ', array_slice( $words, $cuts[ $i ], $cuts[ $i + 1 ] - $cuts[ $i ] ) );
		}
		$best['n'] = count( $best['lines'] );
		return $best;
	}

	private static function max_size( $test, $hi ) {
		if ( $hi <= 0 ) {
			return 0;
		}
		if ( $test( $hi ) ) {
			return $hi;
		}
		$lo = 0;
		for ( $k = 0; $k < 22; $k++ ) {
			$mid = ( $lo + $hi ) / 2;
			if ( $test( $mid ) ) {
				$lo = $mid;
			} else {
				$hi = $mid;
			}
		}
		return $lo;
	}

	/** Label rotation: setting keys → angle in degrees (negative = up, read from the bottom). */
	const ROT  = array(
		'h'  => 0,
		'v'  => -90,
		'd'  => -45,
		'd2' => 45,
	);
	/* First along the booth rotation, then horizontal, vertical, diagonal. */
	const PREF = array( 'along', 'h', 'v', 'd', 'd2' );
	/*
	 * When to rotate a label in automatic mode: the booth drags the common size down (below 90% of the median) or rotating gives at least 40% larger letters. Only when it gives over 12% more than a more natural angle.
	 */
	const ROT_GAIN = 0.88;
	const ROT_DRAG = 0.9;
	const ROT_BIG  = 1.4;

	private static function shape_rot( $b ) {
		return 'circle' === $b['shape'] ? 0.0 : (float) $b['r'];
	}

	/** “Along the booth” angle in the readable range [-90°, 90°). */
	private static function along_angle( $b ) {
		$a = fmod( fmod( self::shape_rot( $b ), 180 ) + 180, 180 );
		return $a >= 90 ? $a - 180 : $a;
	}

	private static function angle_for( $key, $b ) {
		return 'along' === $key ? self::along_angle( $b ) : ( isset( self::ROT[ $key ] ) ? self::ROT[ $key ] : 0 );
	}

	private static function candidates( $b, $plan_rot ) {
		$key = ! empty( $b['lrot'] ) ? $b['lrot'] : ( $plan_rot ? $plan_rot : 'auto' );
		if ( 'auto' !== $key ) {
			return array( self::angle_for( $key, $b ) );
		}
		$out = array();
		foreach ( self::PREF as $k ) {
			$a = round( self::angle_for( $k, $b ), 2 );
			if ( ! in_array( $a, $out, true ) ) {
				$out[] = $a;
			}
		}
		return $out;
	}

	/**
	 * Booth analysis: name wrapping variants and a function returning the fit (fn_max, fit, fb_for) for a label angle.
	 */
	const NUMMARK = "\x01";

	/** Lines from “Name on the plan” (Enter = new line). */
	private static function manual_lines( $b ) {
		$t = isset( $b['lname'] ) ? (string) $b['lname'] : '';
		if ( '' === trim( $t ) ) {
			return null;
		}
		$out = array();
		foreach ( preg_split( '/\r?\n/', $t ) as $l ) {
			$l = trim( preg_replace( '/\s+/u', ' ', self::upper( $l ) ) );
			if ( '' !== $l ) {
				$out[] = $l;
			}
		}
		return $out ? array_slice( $out, 0, 6 ) : null;
	}

	private static function analyze( $b, $mode, $num_pos = 'above' ) {
		$num    = 'none' === $mode ? '' : trim( (string) $b['num'] );
		$manual = 'both' === $mode ? self::manual_lines( $b ) : null;
		$name   = 'both' === $mode ? ( $manual ? implode( ' ', $manual ) : self::upper( $b['name'] ) ) : '';
		if ( '' === $num && '' === $name ) {
			return array( 'empty' => true );
		}

		// Number before the name: starts the first name line, same size.
		$inline = '';
		if ( 'inline' === $num_pos && '' !== $num && '' !== $name ) {
			$inline = $num;
			$num    = '';
		}
		$mline = function ( $str ) use ( $inline ) {
			if ( '' !== $inline && 0 === strpos( $str, self::NUMMARK ) ) {
				return self::width( $inline ) + self::width( substr( $str, 1 + strlen( $inline ) ) );
			}
			return self::width( $str );
		};

		// Booth scale for label proportions. An elongated booth is not “small”: the label can run along it.
		$bx      = self::boxes( $b );
		$base    = min( sqrt( $b['w'] * $b['h'] ), 2 * min( $b['w'], $b['h'] ) );
		$numw    = '' !== $num ? self::width( $num ) : 0;
		$has_num = '' !== $num;

		$opts = array();
		if ( '' !== $name && $manual ) {
			if ( '' !== $inline ) {
				$manual[0] = self::NUMMARK . $inline . ' ' . $manual[0];
			}
			$mw = 0;
			foreach ( $manual as $l ) {
				$mw = max( $mw, $mline( $l ) );
			}
			$opts[] = array(
				'lines' => $manual,
				'n'     => count( $manual ),
				'w'     => $mw,
			);
		} elseif ( '' !== $name ) {
			$words = self::words( $name );
			if ( '' !== $inline ) {
				$words[0] = self::NUMMARK . $inline . ' ' . $words[0];
			}
			for ( $n = 1; $n <= self::MAX_LINES; $n++ ) {
				$sp = self::split( $words, $n, $mline );
				if ( ! $sp ) {
					break;
				}
				$opts[] = $sp;
			}
		}

		$srot   = self::shape_rot( $b );
		$cache  = array();
		$orient = function ( $phi ) use ( &$cache, $srot, $bx, $numw, $has_num, $name, $opts, $base ) {
			$key = (string) $phi;
			if ( isset( $cache[ $key ] ) ) {
				return $cache[ $key ];
			}
			$r = deg2rad( $srot - $phi );
			$c = abs( cos( $r ) );
			$s = abs( sin( $r ) );

			$fit = function ( $fn, $f, $o ) use ( $bx, $c, $s, $numw, $has_num ) {
				$a = max( $numw * $fn, $o ? $o['w'] * $f : 0 );
				$h = ( $has_num ? $fn : 0 ) + ( $o ? ( $has_num ? $f * self::GAP : 0 ) + $o['n'] * $f * self::LH : 0 );
				foreach ( $bx as $i => $box ) {
					if ( $a * $c + $h * $s <= $box['w'] + 1e-6 && $a * $s + $h * $c <= $box['h'] + 1e-6 ) {
						return $i;
					}
				}
				return -1;
			};
			$any = function ( $fn, $f ) use ( $opts, $fit ) {
				foreach ( $opts as $o ) {
					if ( $fit( $fn, $f, $o ) >= 0 ) {
						return true;
					}
				}
				return false;
			};

			$num_fits = function ( $sz ) use ( $name, $any, $fit ) {
				return '' !== $name ? $any( $sz, $sz * 0.42 ) : $fit( $sz, 0, null ) >= 0;
			};
			// fn_max: proportional to the booth (sets the common number size).
			$fn_max = $has_num ? self::max_size( $num_fits, $base * ( '' !== $name ? 0.26 : 0.4 ) ) : 0;
			// fn_fit(limit): without proportion; a tight booth gets the common size if it physically fits.
			$fit_memo = array();
			$fn_fit   = function ( $limit ) use ( &$fit_memo, $has_num, $fn_max, $num_fits ) {
				if ( ! $has_num ) {
					return 0;
				}
				if ( $limit <= $fn_max ) {
					return $limit;
				}
				$k = (string) $limit;
				if ( ! isset( $fit_memo[ $k ] ) ) {
					$fit_memo[ $k ] = self::max_size( $num_fits, $limit );
				}
				return $fit_memo[ $k ];
			};

			// Upper limit of the name: 80% of the common number size (FN), not of the tight booth number.
			$memo   = array();
			$fb_for = function ( $fn, $FN = 0 ) use ( &$memo, $name, $has_num, $base, $any ) {
				if ( '' === $name ) {
					return 0;
				}
				$k = $fn . '|' . $FN;
				if ( ! isset( $memo[ $k ] ) ) {
					$memo[ $k ] = self::max_size(
						function ( $f ) use ( $fn, $any ) {
							return $any( $fn, $f );
						},
						$has_num ? max( $fn, $FN ) * 0.8 : $base * 0.24
					);
				}
				return $memo[ $k ];
			};

			$cache[ $key ] = array(
				'phi'    => $phi,
				'c'      => $c,
				's'      => $s,
				'fit'    => $fit,
				'fn_max' => $fn_max,
				'fn_fit' => $fn_fit,
				'fb_for' => $fb_for,
			);
			return $cache[ $key ];
		};

		return array(
			'num'    => $num,
			'inline' => $inline,
			'name'   => $name,
			'numw'   => $numw,
			'opts'   => $opts,
			'bx'     => $bx,
			'rot'    => deg2rad( $srot ),
			'orient' => $orient,
		);
	}

	/** Smallest value among booths that are not exceptionally tight (below 55% of the median). */
	private static function guarded_min( $list ) {
		if ( ! $list ) {
			return 0;
		}
		sort( $list );
		$floor = $list[ (int) floor( count( $list ) / 2 ) ] * self::OUTLIER;
		foreach ( $list as $v ) {
			if ( $v >= $floor ) {
				return $v;
			}
		}
		return end( $list );
	}

	/** Shift the block to the left or right edge of the label box; returns [x, text-anchor]. */
	private static function align_x( $lx, $a, $h, $box, $o, $align ) {
		if ( 'left' !== $align && 'right' !== $align ) {
			return array( $lx, 'middle' );
		}
		$wide = PHP_FLOAT_MAX;
		if ( $o['c'] > 1e-6 ) {
			$wide = min( $wide, ( $box['w'] - $h * $o['s'] ) / $o['c'] );
		}
		if ( $o['s'] > 1e-6 ) {
			$wide = min( $wide, ( $box['h'] - $h * $o['c'] ) / $o['s'] );
		}
		$shift = max( 0, ( $wide - $a ) / 2 );
		return 'left' === $align
			? array( $lx - $a / 2 - $shift, 'start' )
			: array( $lx + $a / 2 + $shift, 'end' );
	}

	/** Booth lines in block coordinates; the block is rotated around its center by the label angle. */
	private static function place( $b, $an, $o, $fn, $f, $align ) {
		$has_name = '' !== $an['name'];
		$opt      = null;
		$bi       = -1;
		if ( $has_name ) {
			foreach ( $an['opts'] as $op ) {
				$bi = $o['fit']( $fn, $f, $op );
				if ( $bi >= 0 ) {
					$opt = $op;
					break;
				}
			}
			if ( ! $opt ) {
				$opt = end( $an['opts'] );
				$bi  = 0;
			}
		} else {
			$bi = $o['fit']( $fn, 0, null );
		}
		$bi = max( 0, $bi );

		$box   = $an['bx'][ $bi ];
		$lx    = $b['x'] + $b['w'] / 2 - sin( $an['rot'] ) * $box['dy'];
		$ly    = $b['y'] + $b['h'] / 2 + cos( $an['rot'] ) * $box['dy'];
		$hnum  = '' !== $an['num'] ? $fn : 0;
		$gap   = ( '' !== $an['num'] && $opt ) ? $f * self::GAP : 0;
		$hname = $opt ? $opt['n'] * $f * self::LH : 0;
		$top   = $ly - ( $hnum + $gap + $hname ) / 2;
		$a     = max( '' !== $an['num'] ? $an['numw'] * $fn : 0, $opt ? $opt['w'] * $f : 0 );

		list( $x, $anchor ) = self::align_x( $lx, $a, $hnum + $gap + $hname, $box, $o, $align );

		$common = array(
			'x'      => $x,
			'anchor' => $anchor,
			'rot'    => round( $o['phi'], 2 ),
			'rcx'    => $lx,
			'rcy'    => $ly,
		);
		$lines  = array();
		if ( '' !== $an['num'] ) {
			$lines[] = array( 'cls' => 'num', 'text' => $an['num'], 'y' => $top + $hnum / 2, 'fs' => $fn ) + $common;
		}
		if ( $opt ) {
			foreach ( $opt['lines'] as $k => $txt ) {
				$l = array( 'cls' => 'name', 'text' => $txt, 'y' => $top + $hnum + $gap + ( $k + 0.5 ) * $f * self::LH, 'fs' => $f ) + $common;
				if ( '' !== $an['inline'] && 0 === strpos( $txt, self::NUMMARK ) ) {
					$l['num']  = $an['inline'];
					$l['text'] = (string) substr( $txt, 1 + strlen( $an['inline'] ) + 1 );
				}
				$lines[] = $l;
			}
		}
		return $lines;
	}

	/**
	 * Label layout of all booths (counterpart of layoutAll in labels.js).
	 * @param array $booths Booths (sanitized).
	 * @param string $mode 'both' | 'num' | 'none'.
	 * @param string $align 'left' | 'center' | 'right'.
	 * @param string $plan_rot 'auto' | 'h' | 'v' | 'd' | 'd2' | 'along'.
	 * @return array [ id => list of lines ]
	 */
	public static function layout_all( $booths, $mode, $align = 'center', $plan_rot = 'auto', $num_pos = 'above' ) {
		$ans   = array();
		$cands = array();
		$best  = array();
		$fns   = array();
		foreach ( $booths as $b ) {
			$an              = self::analyze( $b, $mode, $num_pos );
			$ans[ $b['id'] ] = $an;
			if ( ! empty( $an['empty'] ) ) {
				continue;
			}
			$cands[ $b['id'] ] = self::candidates( $b, $plan_rot );
			$mx                = 0;
			foreach ( $cands[ $b['id'] ] as $phi ) {
				$o  = $an['orient']( $phi );
				$mx = max( $mx, $o['fn_max'] );
			}
			$best[ $b['id'] ] = array( 'fn_max' => $mx );
			if ( '' !== $an['num'] && $mx > 0 ) {
				$fns[] = $mx;
			}
		}

		// 1. One number size.
		$FN = self::guarded_min( $fns );

		// 2. Largest name of each booth at that number size (best angle).
		$usable = function ( $an, $o, $fn ) use ( &$FN ) {
			return '' === $an['num'] || $o['fn_fit']( $FN ) >= $fn * 0.999;
		};
		$fbs    = array();
		foreach ( $booths as $b ) {
			$an = $ans[ $b['id'] ];
			if ( ! empty( $an['empty'] ) ) {
				continue;
			}
			$avail = 0;
			foreach ( $cands[ $b['id'] ] as $phi ) {
				$o     = $an['orient']( $phi );
				$avail = max( $avail, $o['fn_fit']( $FN ) );
			}
			$fn = '' !== $an['num'] ? min( $FN, $avail ) : 0;
			$vals = array();
			foreach ( $cands[ $b['id'] ] as $phi ) {
				$o      = $an['orient']( $phi );
				$vals[] = $usable( $an, $o, $fn ) ? $o['fb_for']( $fn, $FN ) : 0;
			}
			// Most natural angle that gives almost as much as the best one.
			$top = $vals ? max( $vals ) : 0;
			$nat = $top;
			foreach ( $vals as $v ) {
				if ( $v >= $top * self::ROT_GAIN ) {
					$nat = $v;
					break;
				}
			}
			$best[ $b['id'] ]['fn']    = $fn;
			$best[ $b['id'] ]['first'] = $vals ? $vals[0] : 0;
			$best[ $b['id'] ]['nat']   = $nat;
		}

		// Median size at the natural angle, to find booths that drag the size down.
		$firsts = array();
		foreach ( $booths as $b ) {
			$an = $ans[ $b['id'] ];
			if ( empty( $an['empty'] ) && '' !== $an['name'] && $best[ $b['id'] ]['first'] > 0 ) {
				$firsts[] = $best[ $b['id'] ]['first'];
			}
		}
		sort( $firsts );
		$M = $firsts ? $firsts[ (int) floor( count( $firsts ) / 2 ) ] : 0;
		foreach ( $booths as $b ) {
			$an = $ans[ $b['id'] ];
			if ( ! empty( $an['empty'] ) ) {
				continue;
			}
			$bs                     = $best[ $b['id'] ];
			$rotate                 = $bs['first'] < $M * self::ROT_DRAG || $bs['nat'] >= $bs['first'] * self::ROT_BIG;
			$best[ $b['id'] ]['fb'] = $rotate ? max( $bs['nat'], $bs['first'] ) : $bs['first'];
			if ( '' !== $an['name'] && $best[ $b['id'] ]['fb'] > 0 ) {
				$fbs[] = $best[ $b['id'] ]['fb'];
			}
		}

		// 3. One name size.
		$F = self::guarded_min( $fbs );

		// 4. Most natural angle at which the booth reaches the common sizes.
		$out = array();
		foreach ( $booths as $b ) {
			$an = $ans[ $b['id'] ];
			if ( ! empty( $an['empty'] ) ) {
				$out[ $b['id'] ] = array();
				continue;
			}
			$bs     = $best[ $b['id'] ];
			$need   = '' !== $an['name'] ? min( $F, $bs['fb'] ) : 0;
			$chosen = null;
			if ( 'inline' === $num_pos && '' === $an['name'] && '' !== $an['num'] && $F > 0 ) {
				// Number before name: a lone number (free booth) uses the name size.
				$fa = 0;
				foreach ( $cands[ $b['id'] ] as $phi ) {
					$ox = $an['orient']( $phi );
					$v  = $ox['fn_fit']( $F );
					if ( $v > $fa ) {
						$fa = $v;
						if ( ! $chosen || $v >= $F * 0.999 ) {
							$chosen = $ox;
						}
					}
				}
				$out[ $b['id'] ] = self::place( $b, $an, $chosen ? $chosen : $an['orient']( $cands[ $b['id'] ][0] ), min( $F, $fa ), 0, $align );
				continue;
			}
			foreach ( $cands[ $b['id'] ] as $phi ) {
				$o = $an['orient']( $phi );
				if ( $usable( $an, $o, $bs['fn'] ) && ( '' === $an['name'] || $o['fb_for']( $bs['fn'], $FN ) >= $need * 0.999 ) ) {
					$chosen = $o;
					break;
				}
			}
			if ( ! $chosen ) {
				$chosen = $an['orient']( $cands[ $b['id'] ][0] );
			}
			$out[ $b['id'] ] = self::place( $b, $an, $chosen, $bs['fn'], $need, $align );
		}
		return $out;
	}
}
