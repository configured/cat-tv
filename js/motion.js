/* Prey movement and session timing. Pure logic: no DOM, no audio.
 * World units: height is always 1, width is the screen's aspect ratio. */
(function (root) {
  'use strict';

  function makeRng(seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.range = (lo, hi) => lo + (hi - lo) * next();
    next.pick = (list) => list[Math.floor(next() * list.length)];
    return next;
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  /* Tunable behaviour. Speeds are screen-heights per second; times are seconds.
   * turn: radians per second for animals that steer; 0 means they turn at once. */
  const KINDS = {
    mouse: {
      creep: 0.12, dash: 0.95, accel: 5, turn: 0, reach: 0.3, stride: 0.035,
      hidden: [1.5, 5], peek: [1, 2.6], freeze: [0.6, 2.2],
      after: { creep: 0.45, dash: 0.35, hide: 0.2 },
    },
    beetle: {
      creep: 0.055, dash: 0.3, accel: 3, turn: 3.5, reach: 0.25, stride: 0.03,
      hidden: [3, 8], peek: [1, 2], freeze: [0.8, 3],
      after: { creep: 0.65, dash: 0.2, hide: 0.15 },
    },
    fish: {
      creep: 0.13, dash: 0.75, accel: 2.4, turn: 2.6, reach: 0.6, stride: 0.2,
      hidden: [1.5, 4], peek: [0.8, 2], freeze: [0.5, 1.8],
      after: { creep: 0.62, dash: 0.23, hide: 0.15 },
    },
    moth: {
      creep: 0.24, dash: 0.6, accel: 2.5, turn: 4.5, reach: 0.5, stride: 0.12,
      hidden: [2, 6], peek: [0.3, 0.8], freeze: [0.5, 2.4],
      after: { creep: 0.66, dash: 0.2, hide: 0.14 },
    },
    string: { // the leading end; the rest is dragged behind it
      creep: 0.26, dash: 1.05, accel: 5, turn: 5, reach: 0.55, stride: 0.09,
      hidden: [0.8, 2.6], peek: [0.6, 1.2], freeze: [0.8, 2.2],
      after: { creep: 0.5, dash: 0.36, hide: 0.14 },
    },
    bird: {
      creep: 0.35, dash: 0.8, accel: 4, turn: 0, reach: 0.09, stride: 0.09,
      hidden: [2, 6], peek: [0.6, 1.4], freeze: [0.8, 2.4],
      after: { creep: 0.5, dash: 0.33, hide: 0.17 },
    },
  };

  KINDS.feather = { ...KINDS.moth, turn: 5.5, dash: 0.88, hidden: [0.6, 1.5] };
  KINDS.ball = { ...KINDS.mouse, hidden: [0.5, 1.2], freeze: [0.4, 1.6] };

  const ROPE = 28; // points along a string

  /* What an animal does while it has stopped: [name, how often, extra seconds]. */
  const ACTS = {
    mouse: [['still', 0.25, 0], ['sniff', 0.35, 0.4], ['sitUp', 0.22, 1.2], ['groom', 0.18, 2]],
    string: [['still', 0.25, 0], ['twitch', 0.45, 0.6], ['wiggle', 0.3, 0.8]],
    bird: [['look', 0.36, 0], ['peck', 0.28, 0.6], ['ruffle', 0.16, 0.8], ['preen', 0.2, 1.6]],
  };
  /* Uneven travel. wobble: how far the path wanders (radians).
   * go / stop: seconds of moving and pausing while creeping. */
  const GAIT = {
    mouse: { wobble: 0.3, go: [0.25, 0.8], stop: [0.08, 0.4], veer: 0.45 },
    beetle: { wobble: 0.25, go: [0.6, 1.8], stop: [0.15, 0.6], veer: 0.1 },
    fish: { wobble: 0.15, go: [0.4, 0.9], stop: [0.5, 1.1], veer: 0.2 },
    moth: { wobble: 0.9, go: [0.5, 1.4], stop: [0.05, 0.2], veer: 0.5 },
    string: { wobble: 0.95, go: [0.5, 1.5], stop: [0.15, 0.7], veer: 0.35 },
    bird: { wobble: 0, go: [1, 1], stop: [0, 0], veer: 0 },
  };

  GAIT.feather = GAIT.moth;
  GAIT.ball = { ...GAIT.mouse, wobble: 0, veer: 0 };
  const CATCH_HOLD = 1.35;
  const MAX_TRAVEL = 9; // no single move may run longer than this

  /* place: { zone:{x0,y0,x1,y1}, covers:[{x,y,r}], perches?:[{x,y,span}] } */
  class Prey {
    constructor(kind, place, rng, size) {
      this.kind = kind;
      this.k = KINDS[kind];
      this.place = place;
      this.rng = rng;
      this.size = size;
      this.cover = rng.pick(place.covers);
      this.x = this.cover.x;
      this.y = this.cover.y;
      this.heading = rng.range(-Math.PI, Math.PI);
      this.face = rng() < 0.5 ? -1 : 1;
      this.look = this.face; // eased facing, so turns are seen
      this.act = 'still';
      this.pose = 0; // 0-1: how far into the act
      this.head = 1; // birds: 1 looks ahead, -1 looks back
      this.headTo = 1;
      this.headWait = 0;
      this.pecking = false;
      this.going = true;
      this.gustWait = 0;
      this.speed = 0;
      this.phase = rng.range(0, 100); // drives limbs, fins and wings
      this.walked = 0;
      this.clock = rng.range(0, 50);
      this.immune = 0;
      this.perch = null;
      this.events = [];
      this.flight = null;
      if (kind === 'string') this.rope = Array.from({ length: ROPE }, () => ({ x: this.x, y: this.y }));
      this.enter('hidden');
      this.timer = rng.range(0.2, 2.5);
    }

    emit(type) {
      this.events.push({ type, kind: this.kind, x: this.x, y: this.y });
    }

    enter(state) {
      this.state = state;
      this.age = 0;
      const r = this.rng;
      const k = this.k;
      if (state === 'hidden') {
        this.timer = r.range(k.hidden[0], k.hidden[1]) * (1.7 - (this.energy || 0.7));
        this.speed = 0;
        this.perch = null;
      } else if (state === 'peek') {
        this.timer = r.range(k.peek[0], k.peek[1]);
        const inward = this.cover.x < (this.place.zone.x0 + this.place.zone.x1) / 2 ? 1 : -1;
        this.setTarget(this.cover.x + inward * this.cover.r * 0.8, this.cover.y);
        this.face = inward;
      } else if (state === 'freeze') {
        this.timer = r.range(k.freeze[0], k.freeze[1]) * (1.5 - 0.6 * (this.energy || 0.7));
        this.pickAct();
      } else if (state === 'caught') {
        this.timer = CATCH_HOLD;
        this.vanish = false;
        this.speed = 0;
        this.flight = null;
      } else {
        this.timer = MAX_TRAVEL;
        this.veer = state === 'dash' && r() < GAIT[this.kind].veer ? r.range(0.15, 0.5) : 0;
        this.fresh = r.range(0.82, 1.15); // no two runs at quite the same speed
        this.going = true;
        this.gustWait = r.range(...GAIT[this.kind].go);
        if (state === 'creep') this.aimNear();
        if (state === 'dash') this.aimFar();
        if (state === 'hide') this.aimCover();
      }
      this.emit(state);
    }

    pickAct() {
      const acts = ACTS[this.kind];
      if (!acts) return;
      let roll = this.rng();
      const act = acts.find((a) => (roll -= a[1]) < 0) || acts[0];
      this.act = act[0];
      this.pose = 0;
      this.timer += act[2];
      this.emit(this.act);
    }

    /* Eases body language between movements. Runs every frame. */
    animate(dt) {
      const r = this.rng;
      const ease = (rate) => 1 - Math.exp(-rate * dt);
      this.look += (this.face - this.look) * ease(16);
      const settled = this.state === 'freeze' && this.timer > 0.22;
      this.pose += ((settled ? 1 : 0) - this.pose) * ease(settled ? 7 : 16);
      if (this.kind !== 'bird') return;
      // Birds look about in quick, separate turns with stillness in between.
      this.headWait -= dt;
      if (this.headWait <= 0) {
        this.headWait = r.range(0.35, 1.5);
        this.headTo = this.state === 'freeze' && this.act !== 'peck' ? r.pick([1, 1, 0.45, -1]) : 1;
      }
      if (this.flight || this.act === 'peck') this.headTo = 1;
      if (this.act === 'preen' && settled) this.headTo = -1;
      this.head += (this.headTo - this.head) * ease(26);
      const down = settled && this.act === 'peck' && Math.sin(this.age * 9) > 0.8;
      if (down && !this.pecking) this.emit('peck');
      this.pecking = down;
    }

    setTarget(x, y) {
      this.tx = x;
      this.ty = y;
    }

    fly(x, y) {
      this.setTarget(x, y);
      const d = Math.hypot(x - this.x, y - this.y);
      this.flight = {
        x0: this.x, y0: this.y, p: 0, d: Math.max(d, 0.02),
        lift: this.state === 'creep' ? 0.025 : Math.min(0.12, d * 0.25),
      };
      if (Math.abs(x - this.x) > 0.005) this.face = x > this.x ? 1 : -1;
    }

    aimNear() {
      const { zone, perches } = this.place;
      const r = this.rng;
      if (perches) {
        if (!this.perch) return this.aimFar();
        const p = this.perch;
        const x = clamp(this.x + r.range(-1, 1) * this.k.reach, p.x - p.span, p.x + p.span);
        return this.fly(x, p.y);
      }
      const a = r.range(0, Math.PI * 2);
      const d = this.k.reach * r.range(0.4, 1);
      this.setTarget(
        clamp(this.x + Math.cos(a) * d, zone.x0, zone.x1),
        clamp(this.y + Math.sin(a) * d, zone.y0, zone.y1));
    }

    aimFar(fromX) {
      const { zone, perches } = this.place;
      const r = this.rng;
      if (this.kind === 'ball') {
        const a = r.range(-0.85, 0.85);
        this.vx = Math.cos(a) * (fromX === undefined ? (this.x < (zone.x0 + zone.x1) / 2 ? 1 : -1) : (this.x < fromX ? -1 : 1));
        this.vy = Math.sin(a);
        this.speed = r.range(0.65, 1.1);
        this.timer = 3;
        return;
      }
      if (perches) {
        const others = perches.filter((p) => p !== this.perch);
        this.perch = r.pick(others.length ? others : perches);
        return this.fly(this.perch.x + r.range(-1, 1) * this.perch.span, this.perch.y);
      }
      // Quick, straight runs across the screen, away from a threat if there is one.
      const mid = (zone.x0 + zone.x1) / 2;
      const right = fromX === undefined ? this.x < mid : this.x > fromX;
      const x = right ? r.range(mid, zone.x1) : r.range(zone.x0, mid);
      this.setTarget(x, clamp(this.y + r.range(-0.2, 0.2), zone.y0, zone.y1));
    }

    aimCover(fromX, fromY) {
      const { covers } = this.place;
      const score = (c) => {
        const home = Math.hypot(c.x - this.x, c.y - this.y);
        const threat = fromX === undefined ? 0 : Math.hypot(c.x - fromX, c.y - fromY);
        return home - 1.5 * threat;
      };
      this.cover = fromX === undefined
        ? this.rng.pick(covers)
        : covers.reduce((best, c) => (score(c) < score(best) ? c : best));
      if (this.place.perches) this.fly(this.cover.x, this.cover.y);
      else this.setTarget(this.cover.x, this.cover.y);
    }

    /* Drag each point of the string along behind the one in front. */
    follow() {
      const gap = (this.size * 5) / (ROPE - 1);
      this.rope[0].x = this.x;
      this.rope[0].y = this.y;
      for (let i = 1; i < ROPE; i++) {
        const a = this.rope[i - 1];
        const b = this.rope[i];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d <= gap) continue;
        b.x = a.x + ((b.x - a.x) * gap) / d;
        b.y = a.y + ((b.y - a.y) * gap) / d;
      }
    }

    /* Where a paw would touch: the body, or anywhere along a string. */
    nearest(px, py) {
      let best = null;
      for (const q of this.rope || [this]) {
        const d = Math.hypot(px - q.x, py - q.y);
        if (!best || d < best.d) best = { x: q.x, y: q.y, d };
      }
      return best;
    }

    /* A paw landed at (px, py). Returns 'catch', 'scare' or null. */
    touch(px, py) {
      if (this.state === 'hidden' || this.state === 'caught' || this.immune > 0) return null;
      const { d } = this.nearest(px, py);
      if (d < this.size * 0.75) {
        this.enter('caught');
        return 'catch';
      }
      if (d < this.size * 2.4) {
        this.immune = 0.5;
        this.enter('dash');
        if (!this.place.perches) this.aimFar(px);
        this.boost = 1.35;
        return 'scare';
      }
      return null;
    }

    chooseNext() {
      if (this.kind === 'ball') return this.enter('dash');
      const a = this.k.after;
      const energy = this.energy;
      const dash = a.dash * (0.4 + energy * 0.85);
      const hide = a.hide * (1.5 - energy * 0.6);
      const roll = this.rng() * (a.creep + dash + hide);
      this.boost = 1;
      this.enter(roll < a.creep ? 'creep' : roll < a.creep + dash ? 'dash' : 'hide');
    }

    update(dt, energy) {
      this.energy = energy;
      this.age += dt;
      this.clock += dt;
      this.timer -= dt;
      this.immune = Math.max(0, this.immune - dt);
      this.animate(dt);
      const s = this.state;
      const moving = s === 'creep' || s === 'dash' || s === 'hide' || s === 'peek';
      const arrived = moving ? this.travel(dt) : (this.speed *= Math.exp(-7 * dt), false);

      if (s === 'hidden') {
        if (this.timer <= 0 && !this.resting) {
          this.boost = 1;
          this.enter(this.place.perches || ['moth', 'ball', 'feather'].includes(this.kind) || this.rope ? 'dash' : 'peek');
        }
      } else if (s === 'peek') {
        if (this.timer <= 0) this.enter(this.rng() < 0.2 ? 'hide' : this.rng() < 0.5 ? 'dash' : 'creep');
      } else if (s === 'freeze') {
        if (this.timer <= 0) this.chooseNext();
      } else if (s === 'caught') {
        if (this.timer <= 0) {
          if (this.vanish) {
            this.cover = this.rng.pick(this.place.covers);
            this.x = this.cover.x;
            this.y = this.cover.y;
            if (this.rope) this.rope.forEach(q => { q.x = this.x; q.y = this.y; });
            this.enter('hidden');
            this.timer = this.rng.range(1.6, 3);
            this.vanish = false;
          } else {
            this.immune = 2.5;
            this.boost = 1.3;
            this.enter('hide');
            this.aimCover(this.x, this.y);
          }
        }
      } else if (arrived || this.timer <= 0) {
        if (s === 'hide') {
          this.x = this.cover.x;
          this.y = this.cover.y;
          this.enter('hidden');
        } else {
          this.enter('freeze');
        }
      }
      if (this.rope) this.follow();
      const out = this.events;
      this.events = [];
      return out;
    }

    guide(x, y, dt) {
      if (this.state === 'caught' || this.immune > 0) return false;
      const { zone } = this.place;
      this.state = 'guided';
      this.flight = null;
      this.timer = 0;
      this.clock += dt;
      this.age += dt;
      this.animate(dt);
      const dx = clamp(x, zone.x0, zone.x1) - this.x;
      const dy = clamp(y, zone.y0, zone.y1) - this.y;
      const d = Math.hypot(dx, dy);
      const step = Math.min(d, dt * 1.3);
      this.speed = step / Math.max(dt, 0.001);
      if (d > 0.001) {
        this.heading = Math.atan2(dy, dx);
        if (Math.abs(dx) > 0.005) this.face = Math.sign(dx);
        this.x += dx * step / d;
        this.y += dy * step / d;
        this.phase += step / this.k.stride;
        if (this.rope) this.follow();
      }
      return true;
    }

    travel(dt) {
      if (this.kind === 'ball' && this.state === 'dash') {
        const z = this.place.zone;
        const step = this.speed * dt;
        this.x += this.vx * step;
        this.y += this.vy * step;
        this.phase += step / (this.size / 2) * Math.sign(this.vx);
        for (const axis of ['x', 'y']) {
          const bounded = clamp(this[axis], z[axis + '0'], z[axis + '1']);
          if (bounded !== this[axis]) {
            this[axis] = bounded;
            this['v' + axis] *= -1;
            this.speed *= 0.86;
            this.emit('bounce');
          }
        }
        this.speed *= Math.exp(-0.85 * dt);
        return this.speed < 0.08;
      }
      const k = this.k;
      const fast = this.state === 'dash' || this.state === 'hide';
      const pace = 0.65 + 0.45 * this.energy;
      const gait = GAIT[this.kind];
      let top = (fast ? k.dash * (this.boost || 1) : k.creep) * pace * (this.fresh || 1);
      if (this.state === 'creep' && !this.flight) {
        this.gustWait -= dt;
        if (this.gustWait <= 0) {
          this.going = !this.going;
          this.gustWait = this.rng.range(...(this.going ? gait.go : gait.stop));
        }
        top *= this.going ? 1.35 : this.kind === 'fish' || this.kind === 'moth' ? 0.35 : 0;
      }
      this.speed += (top - this.speed) * Math.min(1, k.accel * dt);

      if (this.flight) {
        const f = this.flight;
        f.p = Math.min(1, f.p + (this.speed * dt) / f.d);
        const e = f.p * f.p * (3 - 2 * f.p);
        this.x = f.x0 + (this.tx - f.x0) * e;
        this.y = f.y0 + (this.ty - f.y0) * e - Math.sin(Math.PI * f.p) * f.lift;
        this.phase += dt;
        if (f.p < 1) return false;
        this.flight = null;
        this.speed = 0;
        this.emit('land');
        return true;
      }

      const dx = this.tx - this.x;
      const dy = this.ty - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.012) return true;
      if (this.veer && this.age > this.veer) { // change of mind mid-run
        this.veer = 0;
        const { zone } = this.place;
        this.ty = this.rng.range(zone.y0, zone.y1);
      }
      const stray = Math.sin(this.clock * 6.1) + 0.6 * Math.sin(this.clock * 10.7 + 1);
      const aim = Math.atan2(dy, dx) + stray * gait.wobble * Math.min(1, dist / 0.25) * (fast ? 0.6 : 1);
      let v = Math.min(this.speed, dist * 6 + 0.02);
      if (k.turn) {
        const off = wrapAngle(aim - this.heading);
        const rate = k.turn * (fast ? 2.4 : 1);
        this.heading = wrapAngle(this.heading + clamp(off, -rate * dt, rate * dt));
        v *= Math.max(0.12, Math.cos(off)); // slow into turns, so no endless circling
      } else {
        this.heading = aim;
      }
      if (Math.abs(dx) > 0.01) this.face = dx > 0 ? 1 : -1;
      const step = Math.min(v * dt, dist);
      this.x += Math.cos(this.heading) * step;
      this.y = clamp(this.y + Math.sin(this.heading) * step, 0.05, 0.95); // wandering never leaves the screen
      this.phase += step / k.stride;
      this.walked += step;
      if (this.walked > k.stride) {
        this.walked = 0;
        this.emit('step');
      }
      return false;
    }
  }

  /* Split a session into scenes of 2-4 minutes, never the same scene twice running. */
  function planSession(rng, minutes, sceneIds, favourite) {
    const total = minutes * 60;
    const count = Math.max(1, Math.round(total / 180));
    const weights = Array.from({ length: count }, () => rng.range(0.8, 1.2));
    const sum = weights.reduce((a, b) => a + b, 0);
    const plan = [];
    let bag = [];
    let start = 0;
    for (const w of weights) {
      if (!bag.length) bag = sceneIds.slice();
      const last = plan.length ? plan[plan.length - 1].scene : null;
      const options = bag.filter((id) => id !== last);
      const scene = !plan.length && bag.includes(favourite) && rng() < 0.5
        ? favourite : rng.pick(options.length ? options : bag);
      bag.splice(bag.indexOf(scene), 1);
      const length = (total * w) / sum;
      plan.push({ scene, start, end: start + length });
      start += length;
    }
    plan.at(-1).end = total;
    return plan;
  }

  /* How lively the prey are, 0-1: calm opening, waves of activity, slow wind-down. */
  function energyAt(t, total) {
    const p = clamp(t / total, 0, 1);
    const open = clamp(p / 0.08, 0, 1);
    const close = clamp((1 - p) / 0.15, 0, 1);
    const wave = 0.75 + 0.25 * Math.sin(t / 19);
    return clamp((0.35 + 0.65 * open) * wave * (0.12 + 0.88 * close), 0.08, 1);
  }

  const api = { makeRng, Prey, KINDS, ACTS, CATCH_HOLD, planSession, energyAt, clamp };
  root.CatMotion = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
