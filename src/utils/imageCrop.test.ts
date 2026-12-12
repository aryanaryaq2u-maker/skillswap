import assert from 'node:assert/strict';
import test from 'node:test';
import { computeCropDrawParams } from './imageCrop';

test('computeCropDrawParams fits landscape image edge-to-edge at zoom 1 and clamps pan', () => {
  const res = computeCropDrawParams({
    imageWidth: 800,
    imageHeight: 400,
    viewportSize: 200,
    zoom: 1,
    offsetX: 500,
    offsetY: 500,
  });

  // Shorter height 400 fits 200 => baseScale = 0.5 => drawWidth = 400, drawHeight = 200
  assert.equal(res.baseScale, 0.5);
  assert.equal(res.drawWidth, 400);
  assert.equal(res.drawHeight, 200);
  // maxPanX = (400 - 200)/2 = 100, maxPanY = 0
  assert.equal(res.clampedOffsetX, 100);
  assert.equal(res.clampedOffsetY, 0);
});

test('computeCropDrawParams swaps width/height when rotated 90 degrees', () => {
  const res = computeCropDrawParams({
    imageWidth: 800,
    imageHeight: 400,
    viewportSize: 200,
    zoom: 2,
    offsetX: -1000,
    offsetY: -1000,
    rotationDeg: 90,
  });

  // Swapped: 400x800 => baseScale 0.5, at zoom 2 => drawWidth = 400, drawHeight = 800
  assert.equal(res.drawWidth, 400);
  assert.equal(res.drawHeight, 800);
  assert.equal(res.clampedOffsetX, -100);
  assert.equal(res.clampedOffsetY, -300);
});
