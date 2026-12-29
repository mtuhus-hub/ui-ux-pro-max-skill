// What is placed by hand inside something else gets its size from its own rule only.
// Two parts that happen to share a class name otherwise pull each other out of shape, and nothing says so.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const CSS = new URL('../css/', import.meta.url), MEANT = ['chip']; // a chip is a chip, also when it is placed in a corner
const rules = readdirSync(CSS).flatMap((file) => [...readFileSync(new URL(file, CSS), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .flatMap(([, selectors, body]) => selectors.split(',').map((s) => ({ file, selector: s.trim(), body }))));

test('ingen fritt plassert del arver mål fra en annen med samme navn', () => {
  const loose = new Map(rules.filter((r) => /^\.[\w-]+$/.test(r.selector)).map((r) => [r.selector.slice(1), r]));
  const clashes = rules.filter((r) => /\bposition: absolute/.test(r.body)).flatMap((r) => {
    const name = r.selector.match(/[\s>+~]\.([\w-]+)$/)?.[1], other = loose.get(name);
    return other && !MEANT.includes(name) ? [`${r.selector} (${r.file}) deler navn med .${name} (${other.file})`] : [];
  });
  assert.deepEqual(clashes, []);
});
