# Timing and layout

Times are integer microseconds. A line or character is active from its inclusive start until its exclusive end. Stable IDs associate repeated characters with their own timestamps. Preview reads audio currentTime and export uses round(frame × 1000000 / fps). Smooth scrolling is a function of that timestamp, including after seeks. The display can keep previous colors during instrumental gaps.

The renderer measures text and Pinyin before styling, then centers glyph cells. Box, color, progressive fill, underline, glow, word and line highlighting use the same canvas code. Full translation strings are shaped as a unit. Complex source scripts segmented into separate cells need additional shaping tests. Long lines shrink to fit. Split long segments for readability.

Editing a time marks it manual. Moving or resizing a clip scales child intervals and locks the resulting corrections. Estimates on unmatched graphemes can overlap acoustic spans. Review mixed-provenance lines. Layers and overlaps have limited support.