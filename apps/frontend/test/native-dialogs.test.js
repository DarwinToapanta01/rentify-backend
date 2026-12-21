import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const excluidos = new Set(['node_modules', '.next', 'test', 'dist', 'build', 'coverage']);
const llamadas = /\b(?:confirm|alert|prompt)\s*\(|\b(?:window|globalThis|self)\s*\[\s*['"](?:confirm|alert|prompt)['"]\s*\]\s*\(/;

async function revisar(dir) {
  for (const entrada of await readdir(dir, { withFileTypes: true })) {
    if (excluidos.has(entrada.name) || entrada.name.startsWith('.')) continue;
    const path = join(dir, entrada.name);
    if (entrada.isDirectory()) await revisar(path);
    else if (/\.[cm]?[jt]sx?$/.test(entrada.name)) assert.doesNotMatch(await readFile(path, 'utf8'), llamadas, path);
  }
}

test('el frontend no usa confirm, alert ni prompt nativos', async () => revisar(root));
