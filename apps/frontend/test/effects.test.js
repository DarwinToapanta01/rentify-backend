import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('los efectos de carga no entregan promesas como funciones de limpieza', async () => {
  const source = await readFile(new URL('../components/Properties.jsx', import.meta.url), 'utf8');

  assert.doesNotMatch(source, /useEffect\(load\s*,/);
  assert.match(source, /useEffect\(\(\)\s*=>\s*\{\s*load\(\);\s*\},\s*\[\]\)/);
});
