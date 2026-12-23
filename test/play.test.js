'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeRng, Prey, planSession, CATCH_HOLD } = require('../js/motion');
require('../js/play');
require('../js/scenes');
require('../js/audio');
const { Paws, Round, ranking } = globalThis.CatPlay;
const scenes = globalThis.CatScenes.list;

function toy(id = 'simple', w = 1.5) {
  const spec = scenes.find(s => s.id === id).layout(w).prey[0];
  const p = new Prey(spec.kind, spec.place, makeRng(31), spec.size);
  Object.assign(p, { x: 0.7, y: 0.5, state: 'freeze', timer: 1 });
  return p;
}

test('a swipe that starts near prey and crosses it is a single catch', () => {
  const p = toy(), hits = [];
  const paws = new Paws(result => hits.push(result));
  paws.down(1, { x: p.x - p.size, y: p.y }, [p]);
  assert.equal(p.state, 'freeze');
  paws.move(1, { x: 1.3, y: p.y }, [p]);
  paws.move(1, { x: 1.4, y: p.y }, [p], true);
  assert.deepEqual(hits, ['catch']);
});

test('stationary paws catch approaching prey, cancelled paws do nothing', () => {
  const p = toy(), hits = [];
  const paws = new Paws(result => hits.push(result));
  paws.down(5, { x: 0.1, y: p.y }, [p]);
  paws.down(7, { x: 1.2, y: p.y }, [p]);
  paws.active.delete(5);
  p.x = 0.1;
  paws.check([p]);
  assert.equal(p.state, 'freeze');
  p.x = 1.2;
  paws.check([p]);
  assert.deepEqual(hits, ['catch']);
});

test('near miss on release scares, hidden and immune animals cannot block another catch', () => {
  const p = toy(), hidden = toy(), immune = toy(), hits = [];
  hidden.state = 'hidden';
  immune.immune = 1;
  const paws = new Paws(result => hits.push(result));
  const pt = { x: p.x + p.size, y: p.y };
  paws.down(1, pt, [p]);
  paws.move(1, pt, [p], true);
  p.immune = 0;
  paws.down(2, { x: p.x, y: p.y }, [hidden, immune, p]);
  assert.deepEqual(hits, ['scare', 'catch']);
});

test('all twelve scenes support guidance, complete catches and respawn', () => {
  assert.equal(new Set(scenes.map(s => s.id)).size, 12);
  for (const { id } of scenes) {
    const p = toy(id);
    assert.ok(p.guide(1, 0.8, 0.05));
    assert.equal(p.touch(p.x, p.y), 'catch');
    p.vanish = true;
    assert.equal(p.guide(0, 0, 0.1), false);
    for (let i = 0; i < CATCH_HOLD * 60 + 1; i++) p.update(1 / 60, 1);
    assert.equal(p.state, 'hidden', id);
    assert.ok(p.timer > 1);
    for (let i = 0; i < 190; i++) p.update(1 / 60, 1);
    assert.notEqual(p.state, 'hidden', id);
  }
});

test('ball rebounds inside the board and loses speed', () => {
  const p = toy('ball');
  p.enter('dash');
  p.x = p.place.zone.x1;
  p.vx = 1;
  const speed = p.speed;
  assert.ok(p.update(0.05, 1).some(e => e.type === 'bounce'));
  assert.ok(p.vx < 0 && p.speed < speed && p.x <= p.place.zone.x1);
});

test('all toys keep finite coordinates on phone and wide screens', () => {
  for (const w of [0.46, 1.78]) for (const { id } of scenes) {
    const p = toy(id, w);
    p.x = p.cover.x;
    p.y = p.cover.y;
    p.enter('hidden');
    for (let i = 0; i < 3600; i++) {
      p.update(0.05, 0.8);
      assert.ok(Number.isFinite(p.x + p.y + p.speed), id);
    }
  }
});

test('streaks adjust pace within limits, rapid taps start a break and watching is neutral', () => {
  const r = new Round();
  r.visit('bug', 90);
  assert.equal(r.pace, 1);
  for (let i = 0; i < 15; i++) r.record('bug', 90 + i / 10, false, true);
  assert.equal(r.pace, 0.65);
  assert.ok(r.quietUntil > 93);
  for (let i = 0; i < 30; i++) r.record('bug', 95 + i * 5, true, true);
  assert.equal(r.pace, 1.3);
  assert.equal(r.first, 90);
  assert.deepEqual(r.rows.bug, { seconds: 90, tries: 45, catches: 30 });
  const fixed = new Round();
  for (let i = 0; i < 10; i++) fixed.record('ball', i / 10, true, false);
  assert.equal(fixed.pace, 1);
  assert.equal(fixed.quietUntil, 0);
});

test('a favourite can open a short session, but never overrides deselection', () => {
  const rows = { bug: { seconds: 60, tries: 6, catches: 3 }, ball: { seconds: 600, tries: 7, catches: 5 } };
  assert.equal(ranking([{ rows }], ['ball', 'bug'])[0].id, 'bug');
  let starts = 0;
  for (let i = 1; i <= 100; i++) {
    const plan = planSession(makeRng(i), 2, ['bug', 'ball'], 'bug');
    if (plan[0].scene === 'bug') starts++;
    assert.equal(plan.at(-1).end, 120);
    assert.equal(planSession(makeRng(i), 2, ['ball'], 'bug')[0].scene, 'ball');
  }
  assert.ok(starts > 60 && starts < 100);
});

test('audio schedules all scenes, stops old beds, and keeps plain mouse free of ambience', () => {
  const started = [], stopped = [];
  const param = () => ({ setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = () => ({
    gain: param(), pan: param(), frequency: param(), Q: param(), threshold: param(), knee: param(),
    ratio: param(), attack: param(), release: param(), connect(n) { return n; },
    start(t) { started.push(t); }, stop(t) { stopped.push(t); },
  });
  const ctx = {
    sampleRate: 8000, currentTime: 0, createDynamicsCompressor: node, createGain: node,
    createStereoPanner: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(32000) }),
  };
  const sound = new CatSound.Sound(ctx, makeRng(3));
  for (const s of scenes) {
    sound.setScene(s.id);
    assert.equal(!!sound.bed, s.id !== 'simple');
    const count = started.length;
    sound.tick(ctx.currentTime + 2);
    if (s.id === 'simple') assert.equal(started.length, count);
    const kind = s.layout(1.5).prey[0].kind;
    sound.play({ kind, type: 'caught', x: 0.2 });
    assert.ok(started.length > count);
    ctx.currentTime += 10;
  }
  sound.setScene(null);
  assert.ok(stopped.length >= 22);
  assert.ok([...started, ...stopped].every(Number.isFinite));
});
