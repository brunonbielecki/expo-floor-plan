<?php
/**
 * Cleans uploaded SVG files: only drawing elements stay, anything that can run code or call another server is removed.
 *
 * @package BoothPlan
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class BoothPlan_Svg {

	const NS_SVG   = 'http://www.w3.org/2000/svg';
	const NS_XLINK = 'http://www.w3.org/1999/xlink';
	const NS_XML   = 'http://www.w3.org/XML/1998/namespace';

	/** Allowed elements (lowercase). */
	const ELEMENTS = array(
		'svg', 'g', 'defs', 'symbol', 'use', 'switch', 'a', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
		'text', 'tspan', 'textpath', 'title', 'desc', 'style', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask',
		'pattern', 'image', 'marker', 'filter', 'fegaussianblur', 'feoffset', 'feblend', 'femerge', 'femergenode', 'fecolormatrix',
		'fecomposite', 'feflood', 'femorphology', 'fedropshadow', 'fecomponenttransfer', 'fefunca', 'fefuncr', 'fefuncg', 'fefuncb',
	);

	/**
	 * @param string $xml SVG source.
	 * @return string|false Clean SVG, or false when the file cannot be read safely.
	 */
	public static function clean( $xml ) {
		if ( ! class_exists( 'DOMDocument' ) || '' === trim( (string) $xml ) ) {
			return false;
		}
		$prev = libxml_use_internal_errors( true );
		$doc  = new DOMDocument();
		$ok   = $doc->loadXML( $xml, LIBXML_NONET );
		libxml_clear_errors();
		libxml_use_internal_errors( $prev );

		if ( ! $ok || ! $doc->documentElement || 'svg' !== $doc->documentElement->localName || self::NS_SVG !== $doc->documentElement->namespaceURI ) {
			return false;
		}
		// Custom entities are never needed in a drawing and can be used to attack the parser.
		if ( $doc->doctype && false !== stripos( (string) $doc->doctype->internalSubset, '<!ENTITY' ) ) {
			return false;
		}
		self::clean_element( $doc->documentElement );

		// Only the root element is written out: no DOCTYPE, no processing instructions.
		return '<?xml version="1.0" encoding="UTF-8"?>' . "\n" . $doc->saveXML( $doc->documentElement );
	}

	private static function clean_element( DOMElement $el ) {
		$name = strtolower( $el->localName );

		$attrs = array();
		foreach ( $el->attributes as $a ) {
			$attrs[] = $a;
		}
		foreach ( $attrs as $a ) {
			if ( ! self::attribute_ok( $a ) ) {
				$el->removeAttributeNode( $a );
			}
		}

		if ( 'style' === $name && ! self::css_ok( $el->textContent ) ) {
			while ( $el->firstChild ) {
				$el->removeChild( $el->firstChild );
			}
		}

		$children = array();
		foreach ( $el->childNodes as $c ) {
			$children[] = $c;
		}
		foreach ( $children as $c ) {
			if ( $c instanceof DOMElement ) {
				if ( self::NS_SVG === $c->namespaceURI && in_array( strtolower( $c->localName ), self::ELEMENTS, true ) ) {
					self::clean_element( $c );
				} else {
					$el->removeChild( $c );
				}
			} elseif ( XML_TEXT_NODE !== $c->nodeType && XML_CDATA_SECTION_NODE !== $c->nodeType ) {
				$el->removeChild( $c );
			}
		}
	}

	private static function attribute_ok( DOMAttr $a ) {
		$ns    = (string) $a->namespaceURI;
		$name  = strtolower( $a->localName );
		$value = preg_replace( '/[\x00-\x20]+/', '', (string) $a->value );

		if ( '' !== $ns && self::NS_XLINK !== $ns && self::NS_XML !== $ns ) {
			return false; // Editor metadata (Inkscape etc.).
		}
		if ( self::NS_XML === $ns && 'base' === $name ) {
			return false;
		}
		if ( 0 === strpos( $name, 'on' ) ) {
			return false;
		}
		if ( 'href' === $name || 'src' === $name ) {
			return (bool) preg_match( '/^(#|data:image\/(png|jpe?g|gif|webp);base64,)/i', $value );
		}
		if ( preg_match( '/(javascript|vbscript):/i', $value ) ) {
			return false;
		}
		return self::css_ok( (string) $a->value );
	}

	/** No imports, no external addresses, no escape sequences that could hide them. */
	private static function css_ok( $css ) {
		if ( false !== strpos( $css, '\\' ) || preg_match( '/@import|expression\s*\(|javascript:|image-set\s*\(/i', $css ) ) {
			return false;
		}
		return ! preg_match( '/url\s*\(\s*(?![\'"]?#)/i', $css );
	}

	/**
	 * Upload filter: rewrite the temporary file with the clean version or refuse the upload.
	 *
	 * @param array $file Entry from $_FILES.
	 * @return array
	 */
	public static function prefilter( $file ) {
		$name = isset( $file['name'] ) ? (string) $file['name'] : '';
		$type = isset( $file['type'] ) ? (string) $file['type'] : '';
		if ( 'svg' !== strtolower( pathinfo( $name, PATHINFO_EXTENSION ) ) && 'image/svg+xml' !== $type ) {
			return $file;
		}
		$tmp   = isset( $file['tmp_name'] ) ? (string) $file['tmp_name'] : '';
		$clean = false;
		if ( $tmp && is_readable( $tmp ) && filesize( $tmp ) <= 8 * MB_IN_BYTES ) {
			// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			$clean = self::clean( (string) file_get_contents( $tmp ) );
		}
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents
		if ( false === $clean || false === file_put_contents( $tmp, $clean ) ) {
			$file['error'] = __( 'This SVG file cannot be checked safely (damaged, too large or unusual). Save it again as a plain SVG, or use PNG or JPG.', 'tbmedia-expo-planner' );
			return $file;
		}
		$file['size'] = strlen( $clean );
		return $file;
	}
}
