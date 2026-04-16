import React from 'react';

// Simple inline SVG flags — sized to match typical icon dimensions.
// Using a 3:2 aspect ratio and rounded corners for a clean look in buttons.

export const FlagUS = ({ size = 18, title = 'English' }) => (
  <svg
    width={size * 1.4}
    height={size}
    viewBox="0 0 38 27"
    role="img"
    aria-label={title}
    style={{ borderRadius: '3px', display: 'block', flexShrink: 0 }}
  >
    <rect width="38" height="27" fill="#ffffff" />
    {/* 13 stripes (7 red, alternating with white) */}
    {Array.from({ length: 7 }).map((_, i) => (
      <rect
        key={i}
        x="0"
        y={i * (27 / 13) * 2}
        width="38"
        height={27 / 13}
        fill="#b22234"
      />
    ))}
    {/* Canton */}
    <rect x="0" y="0" width="15" height={27 / 13 * 7} fill="#3c3b6e" />
    {/* Simplified stars — 5x4 grid of white dots */}
    {Array.from({ length: 4 }).map((_, row) =>
      Array.from({ length: 5 }).map((__, col) => (
        <circle
          key={`${row}-${col}`}
          cx={1.5 + col * 2.8}
          cy={1.8 + row * 3.2}
          r="0.7"
          fill="#ffffff"
        />
      ))
    )}
  </svg>
);

export const FlagAM = ({ size = 18, title = 'Armenian' }) => (
  <svg
    width={size * 1.4}
    height={size}
    viewBox="0 0 30 15"
    role="img"
    aria-label={title}
    style={{ borderRadius: '3px', display: 'block', flexShrink: 0 }}
  >
    <rect x="0" y="0" width="30" height="5" fill="#D90012" />
    <rect x="0" y="5" width="30" height="5" fill="#0033A0" />
    <rect x="0" y="10" width="30" height="5" fill="#F2A800" />
  </svg>
);
