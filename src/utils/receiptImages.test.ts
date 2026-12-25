import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeReceiptImagesMap } from './receiptImages.ts';

test('sanitizeReceiptImagesMap conserva solo data URLs de imagen válidas', () => {
  const validJpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4';
  const cleaned = sanitizeReceiptImagesMap({
    rec_1: validJpg,
    rec_2: validWebp,
    rec_bad_proto: 'https://example.com/a.jpg',
    rec_bad_svg: 'data:image/svg+xml;base64,PHN2Zz4=',
    '': validJpg,
    rec_num: 123,
  });

  assert.deepEqual(cleaned, {
    rec_1: validJpg,
    rec_2: validWebp,
  });
});

test('sanitizeReceiptImagesMap devuelve objeto vacío ante entradas inválidas', () => {
  assert.deepEqual(sanitizeReceiptImagesMap(null), {});
  assert.deepEqual(sanitizeReceiptImagesMap(undefined), {});
  assert.deepEqual(sanitizeReceiptImagesMap(['data:image/jpeg;base64,AA==']), {});
  assert.deepEqual(sanitizeReceiptImagesMap('nope'), {});
});
