'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeRng, Prey, ACTS, planSession, energyAt } = require('../js/motion.js');

const DT = 1 / 60;
const zone = { x0: 0.1, y0: 0.2, x1: 1.6, y1: 0.85 };
const covers = [{ x: 0.2, y: 0.85, r: 0.2 }, { x: 1.5, y: 0.85, r: 0.2 }];
const perches = [{ x: 0.4, y: 0.4, span: 0.1 }, { x: 1, y: 0.6, span: 0.2 }, { x: 1.4, y: 0.3, span: 0.1 }];
const KINDS = ['mouse', 'beetle', 'fish', 'moth', 'bird', 'string'];
const make = (kind, seed) =>
  new Prey(kind, kind === 'bird' ? { zone, covers, perches } : { zone, covers }, makeRng(seed), 0.1);

for (const kind of KINDS) {
  test(`${kind}: stays on stage, and both freezes and dashes`, () => {
    for (let seed = 1; seed <= 10; seed++) {
      const p = make(kind, seed);
      const seen = new Set();
      for (let i = 0; i < 60 * 180; i++) {
        p.update(DT, 0.8);
        seen.add(p.state);
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
        assert.ok(p.x > -0.1 && p.x < 1.8 && p.y > 0 && p.y < 1, `${p.state} at ${p.x},${p.y}`);
      }
      for (const s of ['hidden', 'creep', 'freeze', 'dash', 'hide']) assert.ok(seen.has(s), `never ${s}`);
    }
  });

  test(`${kind}: moves without jumps`, () => {
    const p = make(kind, 5);
    for (let i = 0; i < 60 * 180; i++) {
      const { x, y } = p;
      p.update(DT, 1);
      assert.ok(Math.hypot(p.x - x, p.y - y) < 0.06, `jumped in ${p.state}`);
    }
  });

  test(`${kind}: same seed, same path`, () => {
    const a = make(kind, 7);
    const b = make(kind, 7);
    for (let i = 0; i < 3000; i++) { a.update(DT, 0.8); b.update(DT, 0.8); }
    assert.deepEqual([a.x, a.y, a.state], [b.x, b.y, b.state]);
  });

  test(`${kind}: a caught animal is always released and reaches cover`, () => {
    for (let seed = 1; seed <= 20; seed++) {
      const p = make(kind, seed);
      while (p.state !== 'freeze') p.update(DT, 0.8);
      assert.equal(p.touch(p.x, p.y), 'catch');
      assert.equal(p.touch(p.x, p.y), null, 'cannot be caught twice at once');
      for (let i = 0; i < 60 * 1.3; i++) p.update(DT, 0.8);
      assert.equal(p.touch(p.x, p.y), null, 'has time to escape');
      let reached = false;
      for (let i = 0; i < 60 * 12 && !reached; i++) { p.update(DT, 0.8); reached = p.state === 'hidden'; }
      assert.ok(reached);
    }
  });
}

test('mice and birds use every resting act, and return to neutral', () => {
  for (const kind of ['mouse', 'bird']) {
    const p = make(kind, 4);
    const seen = new Set();
    for (let i = 0; i < 60 * 600; i++) {
      p.update(DT, 0.8);
      if (p.state === 'freeze' && p.pose > 0.9) seen.add(p.act);
      if (p.state !== 'freeze' && p.age > 0.4) assert.ok(p.pose < 0.05);
    }
    assert.equal(seen.size, ACTS[kind].length);
  }
});

test('a string keeps its length, trails its leading end, and can be caught anywhere', () => {
  const p = make('string', 8);
  const gap = (p.size * 5) / (p.rope.length - 1);
  for (let i = 0; i < 60 * 120; i++) {
    p.update(DT, 0.9);
    assert.deepEqual(p.rope[0], { x: p.x, y: p.y });
    for (let j = 1; j < p.rope.length; j++) {
      assert.ok(Math.hypot(p.rope[j].x - p.rope[j - 1].x, p.rope[j].y - p.rope[j - 1].y) < gap * 1.001);
    }
  }
  while (p.state !== 'freeze' || p.immune > 0) p.update(DT, 0.9);
  const tail = p.rope.at(-1);
  assert.equal(p.touch(tail.x, tail.y), 'catch');
});

test('mice creep in stops and starts', () => {
  const p = make('mouse', 6);
  let stops = 0;
  let was = 0;
  for (let i = 0; i < 60 * 300; i++) {
    p.update(DT, 0.8);
    const slow = p.state === 'creep' && p.age > 0.2 && p.speed < 0.04;
    if (slow && !was) stops++;
    was = slow;
  }
  assert.ok(stops > 10, `${stops} stops`);
});

test('a near miss scares; a far tap does nothing', () => {
  const p = make('mouse', 3);
  while (p.state !== 'freeze') p.update(DT, 0.8);
  assert.equal(p.touch(p.x + 1, p.y), null);
  const x = p.x;
  assert.equal(p.touch(x - 0.15, p.y), 'scare');
  assert.equal(p.state, 'dash');
});

test('session plan fills the time without repeating a scene back to back', () => {
  for (let seed = 1; seed < 50; seed++) {
    const plan = planSession(makeRng(seed), 20, ['a', 'b', 'c', 'd']);
    assert.ok(Math.abs(plan.at(-1).end - 1200) < 1e-6);
    plan.forEach((s, i) => {
      assert.ok(s.end - s.start >= 110 && s.end - s.start <= 250);
      if (i) assert.notEqual(s.scene, plan[i - 1].scene);
    });
    assert.equal(new Set(plan.map((s) => s.scene)).size, 4);
  }
  assert.equal(planSession(makeRng(1), 10, ['a']).every((s) => s.scene === 'a'), true);
});

test('energy starts calm, peaks mid-session and winds down', () => {
  const peak = Math.max(...Array.from({ length: 200 }, (_, i) => energyAt(400 + i, 1200)));
  assert.ok(energyAt(0, 1200) < 0.4 && peak > 0.9 && energyAt(1199, 1200) < 0.2);
});
