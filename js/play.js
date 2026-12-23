/* Paw contacts, session adjustments and local observations. No DOM dependencies. */
(function (root) {
  'use strict';
  const { clamp } = root.CatMotion;

  // Project each body (or rope knot) onto the entire path between input samples.
  function target(prey, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    let best = null;
    for (const p of prey) {
      if (p.state === 'hidden' || p.state === 'caught' || p.immune > 0) continue;
      for (const q of p.rope || [p]) {
        const t = length2 ? clamp(((q.x - a.x) * dx + (q.y - a.y) * dy) / length2, 0, 1) : 0;
        const x = a.x + t * dx, y = a.y + t * dy;
        const d = Math.hypot(x - q.x, y - q.y) / p.size;
        if (!best || d < best.d) best = { p, d, x, y, at: q };
      }
    }
    return best;
  }

  class Paws {
    active = new Map();

    constructor(onResult) { this.onResult = onResult; }

    down(id, point, prey) {
      this.active.set(id, point);
      this.move(id, point, prey);
    }

    move(id, point, prey, release = false) {
      const prev = this.active.get(id);
      if (!prev) return;
      const hit = target(prey, prev, point);
      // Wait until release before scaring prey. A near miss may still become a swipe.
      if (!release && (!hit || hit.d >= 0.75)) {
        this.active.set(id, point);
        return;
      }
      this.active.delete(id);
      const result = hit && hit.p.touch(hit.x, hit.y);
      this.onResult(result, hit);
      return result;
    }

    check(prey) {
      for (const [id, point] of this.active) this.move(id, point, prey);
    }
  }

  class Round {
    rows = {};
    pace = 1;
    streak = 0;
    taps = [];
    quietUntil = 0;
    catches = 0;

    visit(id, seconds) {
      const row = this.rows[id] ||= { seconds: 0, tries: 0, catches: 0 };
      row.seconds += seconds;
      return row;
    }

    record(id, time, caught, adaptive) {
      const row = this.visit(id, 0);
      row.tries++;
      this.first ??= time;
      if (caught) { row.catches++; this.catches++; }
      if (!adaptive) return;
      this.streak = caught ? Math.max(0, this.streak) + 1 : Math.min(0, this.streak) - 1;
      if (Math.abs(this.streak) >= 3) {
        this.pace = clamp(this.pace + (caught ? 0.1 : -0.15), 0.65, 1.3);
        this.streak = 0;
      }
      this.taps = this.taps.filter(t => time - t < 1.5);
      this.taps.push(time);
      if (this.taps.length >= 5) {
        this.quietUntil = time + 3;
        this.taps = [];
      }
    }
  }

  // Weight by touches per minute, with a one-minute prior to soften short samples.
  function ranking(history, ids) {
    return ids.map(id => {
      let seconds = 0, tries = 0, catches = 0;
      for (const entry of history) {
        const row = entry.rows[id];
        if (!row) continue;
        seconds += row.seconds;
        tries += row.tries;
        catches += row.catches;
      }
      return { id, seconds, tries, catches, score: tries / (60 + seconds) };
    }).sort((a, b) => b.score - a.score);
  }

  root.CatPlay = { Paws, Round, ranking };
})(globalThis);
