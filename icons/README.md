# Conflict map icon kit
Original, faction-neutral symbols designed for a dark historical conflict-map interface.

## Point symbols
- Battle: burst with crossed swords. Amber by default; may be faction colored.
- Troops: diamond with grouped infantry figures.
- Base: fortified pennant.
- Checkpoint: octagonal sign with road barrier.

The silhouette identifies the feature; color identifies the faction. Every SVG has a dark halo to separate it from territory shading. Render at about 22–32 CSS px (or larger for selected items).

## Files
- svg/[name].svg: SVG originals with a default color.
- svg/[color]/[name].svg: six standalone color variants of each point symbol.
- png/64 and png/128: transparent PNG exports for raster map renderers.
- movements/: sample SVG paths plus reusable arrowheads, including marker-definitions.svg.
- sprite.svg: reusable SVG symbols and arrow markers.
- movement-styles.json: suggested movement line styling and palette.

SVG files use currentColor. For an inline SVG, change its color property/attribute to tint it. For an external SVG used as an image, use a precolored file or replace the root color attribute before loading it. Keep the dark outlines for contrast. Arrow markers inherit color from their own definitions, not from the referenced path. For faction-specific marker IDs, use e.g. blue-filled, red-open or teal-hollow in marker-definitions.svg. For a custom color, clone the marker with a distinct ID and set its color attribute.

## Movement legend
Advance — solid and filled head.
Retreat — dashed and open chevron, physically oriented toward the destination.
Redeployment — thin solid with hollow triangle.
Planned/reported — dotted with hollow triangle.
Rapid advance — optional double-chevron.

The movement samples are examples, not map overlays. Set your actual geographic polyline independently and apply these line styles and arrowheads as appropriate. Keep historical and reported movements distinguishable; do not imply current status if sources are uncertain.

Point icons and arrows are custom artwork, not official military symbology.
