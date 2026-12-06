// Random operation sequences, checked after every step against a built-in model.
// Each case is reproducible from its seed; a failure message names the seed and the step.
import test from "node:test";
import assert from "node:assert/strict";
import { HashMap, LRUCache, MinHeap } from "../src/index.js";

const SEEDS = 200;
const STEPS = 300;

/** Small seeded generator (mulberry32), so a failing seed replays exactly. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randint = (next, lo, hi) => lo + Math.floor(next() * (hi - lo + 1));

test("heap pops in sorted order and peek is the minimum", () => {
  for (let seed = 0; seed < SEEDS; seed++) {
    const next = rng(seed);
    const heap = new MinHeap();
    const model = [];
    for (let step = 0; step < STEPS; step++) {
      const where = `seed ${seed} step ${step}`;
      if (model.length > 0 && next() < 0.4) {
        model.sort((a, b) => a - b);
        assert.equal(heap.pop(), model.shift(), where);
      } else {
        const value = randint(next, -50, 50);
        heap.push(value);
        model.push(value);
      }
      assert.equal(heap.size, model.length, where);
      if (model.length > 0) assert.equal(heap.peek(), Math.min(...model), where);
    }
  }
});

test("hash map matches Map through sets and deletes, within its load limit", () => {
  for (let seed = 0; seed < SEEDS; seed++) {
    const next = rng(seed);
    const m = new HashMap();
    const model = new Map();
    for (let step = 0; step < STEPS; step++) {
      const where = `seed ${seed} step ${step}`;
      const key = `k${randint(next, 0, 40)}`;
      const roll = next();
      if (roll < 0.5) {
        assert.equal(m.set(key, step), model.get(key) ?? null, where);
        model.set(key, step);
      } else if (roll < 0.8) {
        assert.equal(m.delete(key), model.get(key) ?? null, where);
        model.delete(key);
      } else {
        assert.deepEqual([m.get(key), m.has(key)], [model.get(key) ?? null, model.has(key)], where);
      }
      assert.equal(m.size, model.size, where);
      assert.ok(m.size * 4 <= m.capacity * 3, `${where}: ${m.size} live in ${m.capacity} slots`);
      assert.equal(m.capacity & (m.capacity - 1), 0, `${where}: capacity ${m.capacity}`);
    }
    for (const [key, value] of model) assert.equal(m.get(key), value, `seed ${seed} final ${key}`);
  }
});

test("LRU cache matches a Map in recency order and never exceeds capacity", () => {
  for (let seed = 0; seed < SEEDS; seed++) {
    const next = rng(seed);
    const capacity = randint(next, 1, 8);
    const cache = new LRUCache(capacity);
    const model = new Map(); // insertion order = least to most recent
    for (let step = 0; step < STEPS; step++) {
      const where = `seed ${seed} step ${step} capacity ${capacity}`;
      const key = randint(next, 0, 2 * capacity);
      if (next() < 0.6) {
        let evicted = null;
        if (model.has(key)) model.delete(key);
        else if (model.size === capacity) {
          evicted = model.keys().next().value;
          model.delete(evicted);
        }
        model.set(key, step);
        assert.equal(cache.put(key, step), evicted, where);
      } else {
        const value = model.get(key);
        if (value !== undefined) {
          model.delete(key);
          model.set(key, value);
        }
        assert.equal(cache.get(key), value ?? null, where);
      }
      assert.equal(cache.size, model.size, where);
      assert.ok(cache.size <= capacity, where);
    }
  }
});
