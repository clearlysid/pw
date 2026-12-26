# Web renderer scale demo

`export.jsx` calls `renderStillOnWeb` at scales 0.5, 1 and 2 on the same 640×360 composition in `sample.jsx`. The PNGs in `public/` are actual exports, verified as 320×180, 640×360 and 1280×720.

`index.jsx` presents those exports in a 7.5-second Remotion composition. Image sizes are proportional to output resolution. No cropping or content changes are applied between scales.

Install with `npm ci`. Preview with `npm run studio`. Rebuild the homepage video with `npm run render`.

Feature: https://github.com/remotion-dev/remotion/pull/6281
