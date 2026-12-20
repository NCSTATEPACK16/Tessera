#!/usr/bin/env node
/**
 * Rebuild PR 4: every icon and splash, generated from one approved master —
 * the Alabaster Lightbox app icon (`docs/superpowers/concept/2026-12-18-
 * alabaster-lightbox/02-app-icon.png`, 1024², Gemini, prompt in that folder's
 * `prompts.md`). Re-run this after the master changes; never hand-edit the
 * outputs.
 *
 *   node scripts/build-icons.mjs
 *   npx capacitor-assets generate --ios   # then: Xcode's AppIcon + Splash
 *
 * Outputs:
 *   public/   favicon, apple-touch-icon, PWA 192/512 and maskable 512
 *   assets/   icon.png (1024) and splash.png / splash-dark.png (2732²) —
 *             the inputs `@capacitor/assets` expects for the iOS shell
 *
 * Three decisions worth knowing:
 *   - The favicon crops to the oak niche. At 32px the linen border is most of
 *     the image and the piece reads as a smudge; the niche alone stays legible.
 *   - The maskable icon shrinks the master to 84% and mirrors its linen out. The niche's corners
 *     sit at 0.42 of the width from centre, just outside the 0.40 safe circle,
 *     so a circular mask would otherwise clip them.
 *   - The splash is the icon on the app's own surface (`--mat-void` #F6F2EB),
 *     not a bespoke illustration: the first frame after it is the alabaster
 *     shell, so the hand-off is a fade between two calm, matching fields. The
 *     dark variant sits on the board well (`--board-void` #221E1B).
 */

import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MASTER = path.join(
  root,
  'docs/superpowers/concept/2026-12-18-alabaster-lightbox/02-app-icon.png',
);

/** `theme.css` --mat-void, the alabaster shell. */
const ALABASTER = '#F6F2EB';
/** `theme.css` --board-void, the smoked-oak well. */
const SMOKED_OAK = '#221E1B';

/** The oak niche inside the 1024 master, with a little linen kept around it. */
const NICHE = { left: 186, top: 186, width: 652, height: 652 };

const SPLASH = 2732;
/** The icon's share of the splash's short side — present, not a billboard. */
const SPLASH_ICON = 640;

const out = (...parts) => path.join(root, ...parts);
mkdirSync(out('public'), { recursive: true });
mkdirSync(out('assets'), { recursive: true });

const master = () => sharp(MASTER).removeAlpha();

/**
 * Web icons are precached by the service worker on install, and the linen
 * weave is noise a full-colour PNG pays ~0.5 MB for at 512². A 256-colour
 * palette is visually identical at these sizes. The iOS master stays lossless.
 */
const webPng = { compressionLevel: 9, palette: true, quality: 90, effort: 10 };

async function square(file, size, png = webPng) {
  await master().resize(size, size, { kernel: 'lanczos3' }).png(png).toFile(file);
}

async function favicon(file, size) {
  await master()
    .extract(NICHE)
    .resize(size, size, { kernel: 'lanczos3' })
    .png(webPng)
    .toFile(file);
}

async function padded(file, size, scale) {
  // Grown outwards by mirroring the master's own linen border, not padded
  // with a flat fill: the weave and its vignette carry on without a seam.
  const inner = Math.round(size * scale);
  const border = Math.floor((size - inner) / 2);
  const icon = await master().resize(inner, inner, { kernel: 'lanczos3' }).png().toBuffer();
  await sharp(icon)
    .extend({
      top: border,
      left: border,
      bottom: size - inner - border,
      right: size - inner - border,
      extendWith: 'mirror',
    })
    .png(webPng)
    .toFile(file);
}

async function splash(file, background) {
  // A rounded tile, the way the icon appears on the home screen, so the
  // splash reads as "the app is opening" rather than a stray photo.
  const radius = Math.round(SPLASH_ICON * 0.2237); // iOS's continuous-corner ratio, near enough
  const mask = Buffer.from(
    `<svg width="${SPLASH_ICON}" height="${SPLASH_ICON}"><rect width="100%" height="100%" rx="${radius}" ry="${radius}"/></svg>`,
  );
  // Straight from the master with an alpha channel, not via `master()`:
  // `dest-in` cuts the corners to transparent, and sharp's `removeAlpha` flag
  // wins over a later `ensureAlpha`, which leaves the corners black.
  const tile = await sharp(MASTER)
    .ensureAlpha()
    .resize(SPLASH_ICON, SPLASH_ICON, { kernel: 'lanczos3' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
  await sharp({ create: { width: SPLASH, height: SPLASH, channels: 3, background } })
    .composite([{ input: tile, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toFile(file);
}

await Promise.all([
  favicon(out('public/favicon.png'), 32),
  square(out('public/apple-touch-icon.png'), 180),
  square(out('public/pwa-192x192.png'), 192),
  square(out('public/pwa-512x512.png'), 512),
  padded(out('public/pwa-maskable-512x512.png'), 512, 0.84),
  square(out('assets/icon.png'), 1024, { compressionLevel: 9 }),
  splash(out('assets/splash.png'), ALABASTER),
  splash(out('assets/splash-dark.png'), SMOKED_OAK),
]);

console.log('icons and splash written from', path.relative(root, MASTER));
