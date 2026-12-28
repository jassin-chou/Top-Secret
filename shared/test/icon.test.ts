import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_ACCENT, ICON_GRID, accentHex, fitAccent, iconKey, iconShapes, iconSvg, iconUrl, parseIconFile, parseIconKey } from '../src/index.js';

const file = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the default colour is the blue from the player screenshot', () => {
  assert.equal(accentHex(DEFAULT_ACCENT).brand, '#688cdf');
});

test('icon addresses: every look round-trips, anything else is refused', () => {
  for (const look of ['classic', DEFAULT_ACCENT, { hue: 0, chroma: 0.1 }, { hue: 359, chroma: 1.7 }] as const) {
    assert.deepEqual(parseIconKey(iconKey(look)), look);
    assert.deepEqual(parseIconFile(iconUrl(look, 192, true).split('/').pop()!), { look, size: 192, full: true });
  }
  for (const bad of ['', '360-100', '10-0', '10-999', '10', '../x']) assert.equal(parseIconKey(bad), null, bad);
  for (const bad of ['1.265-115.999.png', '1.265-115.192.jpg', '265-115.192.png']) assert.equal(parseIconFile(bad), null, bad);
});

test('the plane stays inside the circle that phones cut icons with', () => {
  const plane = iconShapes(DEFAULT_ACCENT).filter((s) => s.fill === '#ffffff');
  assert.equal(plane.length, 3);
  for (const s of plane) {
    // 圓角方塊最遠的地方：角落那段圓弧的圓心距離，再加上圓角
    const dx = Math.max(Math.abs(s.x + s.r - ICON_GRID / 2), Math.abs(s.x + s.w - s.r - ICON_GRID / 2));
    const dy = Math.max(Math.abs(s.y + s.r - ICON_GRID / 2), Math.abs(s.y + s.h - s.r - ICON_GRID / 2));
    assert.ok(Math.hypot(dx, dy) + s.r <= ICON_GRID * 0.4 + 0.01, `${Math.hypot(dx, dy) + s.r}`);
  }
});

test('colours the screen cannot show are toned down, others stay as chosen', () => {
  assert.deepEqual(fitAccent(DEFAULT_ACCENT), DEFAULT_ACCENT);
  assert.ok(fitAccent({ hue: 195, chroma: 1.7 }).chroma < 1);
});

test('files that spell out the default colour are up to date', () => {
  assert.equal(file('web/public/favicon.svg').trim(), iconSvg(DEFAULT_ACCENT, true));
  const html = file('web/index.html');
  assert.ok(html.includes(`content="${accentHex(DEFAULT_ACCENT).ground}"`));
  assert.ok(html.includes(`href="${iconUrl(DEFAULT_ACCENT, 180, true)}"`));
  const css = file('web/src/theme/fresh/tokens.css');
  assert.ok(css.includes(`--accent-h: ${DEFAULT_ACCENT.hue};`) && css.includes(`--accent-c: ${DEFAULT_ACCENT.chroma};`));
});
