# DarOrla.com | Engineering Showcase

Selected engineering modules extracted from an approved DarOrla.com interactive frontend prototype. DarOrla.com is a research and educational web platform in development. This repository is a technical portfolio, not the complete application, live production release, or an open-source distribution.

**Project:** https://darorla.com  
**Development approach:** AI-assisted engineering, with owner-directed product decisions, iterative review, testing and acceptance.

## What this repository demonstrates

| Area | Source | Engineering decisions |
| --- | --- | --- |
| Spatial navigation | [camera](src/graphics/spatial/camera.ts), [navigation](src/graphics/spatial/navigation.ts) | Projective geometry, DOM homographies aligned with a perspective camera, analytical third-order pointer smoothing, bounded critically damped drag, keyboard and reduced-motion behavior |
| Responsive input | [mobile zoom](src/graphics/solar/mobileSolar.ts), [fullscreen hook](src/ui/atrium/useAtriumFullscreen.ts), [HUD placement](src/ui/atrium/hudAvoidance.ts) | Pinch-anchor preservation, resize-aware normalized zoom, native fullscreen with an immersive fallback, obstacle-aware positioning |
| Rendering | [GPU renderer](src/graphics/satellites/focusWebGL.ts), [Canvas renderer](src/graphics/satellites/focusCanvas.ts) | Shared render contract, sphere UV projection, lighting and anti-aliased GLSL silhouettes; texture and geometry reuse, explicit disposal, CPU fallback and precomputed normals |
| Rendering budgets | [deep zoom](src/graphics/solar/deepZoom.ts), [DPR observer](src/graphics/spatial/devicePixelRatio.ts), [uniform update](src/graphics/solar/solarUniforms.ts) | Viewport clipping and quantized tile allocation, pixel-density changes, updating the actual mounted Three.js material |
| UI and motion | [semantic events](src/ui/attention/events.ts), [decorative feedback](src/ui/attention/feedback.ts), [one-shot reveal](src/ui/cinematic/reveal.ts), [timeline math](src/ui/genesis/timeline.ts) | Separate semantic action and optional feedback, bounded deadlines and cancellation, shared geometry for visual aperture and hit testing |
| Audio engineering | [gain envelope](src/model/audio/engine.ts), [passive input observer](src/model/audio/motion.ts) | Continuous Web Audio gain ramps through interruptions; throttled pointer-speed intensity without intercepting gestures or broadcasting coordinates. No music, samples or complete audio engine supplied. |
| Technical testing | [spatial regression suite](scripts/check-spatial-navigation.mjs) | Original Node test suite comparing mathematical projection to Three.js, testing 11 viewport sizes, 30/60/120 Hz, reversals, input handoffs, overscan and reduced motion |

## Scope and reproducibility

The main project uses Next.js, React, TypeScript, React Three Fiber and Three.js. This repository deliberately includes only selected original modules, not the Next.js application. The two focus renderers accept the same `FocusScene` and a caller-supplied map of decoded images; an empty map selects the original color fallback, without redistributing textures. A caller supplies an HTML canvas and updates the scene on demand. Call `dispose()` when removing a renderer. The original fullscreen hook requires a mounted React ref and a trusted user gesture; it does not provide styles for the application-specific immersive mode. `RevealSession` needs lifecycle callers to invoke `finish()` on interaction/route changes/disposal. Browser-only modules require DOM and WebGL where applicable.

The `types.ts`, `astronomyData.ts`, `astronomy.ts` and `presentation.ts` files are compact extracts of original type and utility definitions, with one extracted type import adjusted for independence. The audio files are explicitly excerpts: the gain-envelope functions and passive input observer only. No replacement application, fabricated sample scene, ephemeris data, private routing or research logic has been included. Remaining source files and the regression suite are copied verbatim from the approved prototype. Package metadata, this README and TypeScript configuration were authored to support this portfolio subset.

From a new checkout on a machine with Node.js >=22.12 and npm registry access:

```sh
npm install --ignore-scripts
npm run typecheck
npm test
```

The regression suite transpiles the selected mathematics modules with TypeScript into an isolated temporary directory and compares camera projection against Three.js. Full visual/browser and production tests are outside the scope of this subset. Dependency versions match the source manifest; installation and test execution are not claimed unless separately verified.

## Rights and provenance

Copyright retained by the applicable rights holders; no open-source license is granted. The sample source was selected from the owner-approved project code for professional review. External dependencies retain their respective license terms and are referenced through package metadata, not vendored here. No proprietary artwork, soundtrack, research corpus, hosting configuration, credentials or private repository history is included.
