/**
 * The product entry point, and now the only page.
 *
 * `dev.html` and the step-2 harness were deleted at step 5c, per `CLAUDE.md`'s
 * long-standing marker: the real setup screen and the pause sheet's live
 * settings now carry the snap-tuning dials the harness existed for.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { PwaRegistrar } from './ui/PwaBanner';
import { isNative } from './platform';
// Alabaster Lightbox & Smoked Oak's three OFL families, bundled rather than
// fetched from Google Fonts: a render-blocking cross-origin stylesheet held the
// Capacitor shell on a white screen for ~20s, and would hang every offline
// launch outright. Latin only.
// Newsreader for display headlines/titles, Atkinson Hyperlegible Next for UI
// and body copy, Atkinson Hyperlegible Mono for data and eyebrows.
import '@fontsource/newsreader/latin-400.css';
import '@fontsource/newsreader/latin-500.css';
import '@fontsource/newsreader/latin-400-italic.css';
import '@fontsource/atkinson-hyperlegible-next/latin-400.css';
import '@fontsource/atkinson-hyperlegible-next/latin-500.css';
import '@fontsource/atkinson-hyperlegible-next/latin-600.css';
import '@fontsource/atkinson-hyperlegible-next/latin-700.css';
import '@fontsource/atkinson-hyperlegible-mono/latin-400.css';
import '@fontsource/atkinson-hyperlegible-mono/latin-500.css';
import './ui/theme.css';

// iOS Safari ignores `user-scalable=no`, so a pinch that starts on chrome —
// the top bar, a sheet — zooms the whole page and the board seems to lurch.
// Safari's own gesture events are the only reliable stop. The board's pinch is
// pointer events on a `touch-action: none` canvas and never sees these.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}

const root = document.getElementById('root');
if (!root) throw new Error('main: missing #root');

// The worker registers on every screen; its banner renders inline on Today.
// Never inside the Capacitor shell: the app ships its own files, updates come
// through TestFlight, and a cached shell there could only ever be stale.
createRoot(root).render(
  <StrictMode>
    <App />
    {!isNative && <PwaRegistrar />}
  </StrictMode>,
);
