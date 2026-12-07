# Liquid Glass UI vendor source

Source: https://liquidglass.onemorethink.dev/r/card.json (retrieved 2026-12-07).
Upstream: https://github.com/bilalgursen/liquid-glass. MIT license in `LICENSE`.

`engine.ts` and `glass-layer.tsx` are copied verbatim. NOVA configures the
material through `GlassLayer` props; shader constants are unchanged.

`dom-snapshot.ts` has two source compatibility adjustments with no intended
runtime changes: dot-all regular expressions use `[\s\S]` for the project's
ES2017 target, and the child array accepts `ChildNode | Element` because the
project also includes Cloudflare's global `Element` declaration.

The upstream snapshot renderer supports DOM backgrounds, gradients, text,
images, inline SVG, canvas and video. It does not reproduce pseudo-elements,
shadows, masks, rotations or cross-origin content without CORS permission.
NOVA's theme background uses real DOM gradients so it can be refracted.
