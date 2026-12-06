"""Random operation sequences, checked after every step against a standard-library model.

Each case is reproducible from its seed; a failure message names the seed and the step.
"""

import heapq
import random
from collections import OrderedDict

import pytest

from polyglot_data_structures import HashMap, LRUCache, MinHeap
from polyglot_data_structures.hash_map import _DELETED, _EMPTY

SEEDS = range(200)
STEPS = 300


def assert_heap_order(heap, where):
    a = heap._a
    for i in range(1, len(a)):
        assert a[(i - 1) // 2] <= a[i], f"{where}: parent {a[(i - 1) // 2]} > child {a[i]} at {i}"


@pytest.mark.parametrize("seed", SEEDS)
def test_heap_keeps_order_and_matches_heapq(seed):
    rng = random.Random(seed)
    heap, model = MinHeap(), []
    for step in range(STEPS):
        where = f"seed {seed} step {step}"
        if model and rng.random() < 0.4:
            assert heap.pop() == heapq.heappop(model), where
        else:
            value = rng.randint(-50, 50)  # narrow range so duplicates are common
            heap.push(value)
            heapq.heappush(model, value)
        assert len(heap) == len(model), where
        assert_heap_order(heap, where)
        if model:
            assert heap.peek() == model[0], where


def assert_table_invariants(m, model, where):
    live = [k for k in m._keys if k is not _EMPTY and k is not _DELETED]
    used = sum(k is not _EMPTY for k in m._keys)
    assert sorted(live) == sorted(model), where
    assert len(m) == len(model) == len(live), where
    assert m._used == used, where
    assert used * 4 <= m.capacity * 3, f"{where}: {used} slots used of {m.capacity}"
    assert m.capacity & (m.capacity - 1) == 0, f"{where}: capacity {m.capacity} not a power of 2"


@pytest.mark.parametrize("seed", SEEDS)
def test_hash_map_matches_dict_through_puts_and_removes(seed):
    rng = random.Random(seed)
    m, model = HashMap(), {}
    for step in range(STEPS):
        where = f"seed {seed} step {step}"
        key = f"k{rng.randint(0, 40)}"  # small key space so removes and overwrites hit
        roll = rng.random()
        if roll < 0.5:
            assert m.put(key, step) == model.get(key), where
            model[key] = step
        elif roll < 0.8:
            assert m.remove(key) == model.pop(key, None), where
        else:
            assert (m.get(key), key in m) == (model.get(key), key in model), where
        assert_table_invariants(m, model, where)


@pytest.mark.parametrize("seed", SEEDS)
def test_lru_matches_ordered_dict_and_never_exceeds_capacity(seed):
    rng = random.Random(seed)
    capacity = rng.randint(1, 8)
    cache, model = LRUCache(capacity), OrderedDict()
    for step in range(STEPS):
        where = f"seed {seed} step {step} capacity {capacity}"
        key = rng.randint(0, 2 * capacity)
        if rng.random() < 0.6:
            evicted = None
            if key in model:
                model.move_to_end(key)
            elif len(model) == capacity:
                evicted, _ = model.popitem(last=False)
            model[key] = step
            assert cache.put(key, step) == evicted, where
        else:
            if key in model:
                model.move_to_end(key)
            assert cache.get(key) == model.get(key), where
        assert len(cache) == len(model) <= capacity, where
        order = []
        node = cache._head.next
        while node is not cache._head:
            order.append(node.key)
            node = node.next
        assert order == list(reversed(model)), f"{where}: recency list {order}"
