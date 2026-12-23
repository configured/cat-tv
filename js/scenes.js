/* The habitats and the animals in them, drawn with Canvas 2D.
 * Units: screen height = 1. Blues and yellows lead because cats tell those apart best. */
(function (root) {
  'use strict';
  const { makeRng, clamp } = root.CatMotion;
  const TAU = Math.PI * 2;
  const unit = (w) => clamp(w / 1.6, 0.55, 1);

  /* ---------- drawing helpers ---------- */
  function oval(c, x, y, rx, ry, fill, rot = 0) {
    c.beginPath();
    c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU);
    c.fillStyle = fill;
    c.fill();
  }
  function shape(c, fill, draw) {
    c.beginPath();
    draw(c);
    c.fillStyle = fill;
    c.fill();
  }
  function line(c, stroke, width, draw) {
    c.beginPath();
    draw(c);
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.stroke();
  }
  function ramp(c, x0, y0, x1, y1, ...stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  }
  function glow(c, x, y, r, inner, outer) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const moving = (p) => p.state === 'creep' || p.state === 'dash' || p.state === 'hide';

  /* ---------- animals: each drawn around (0,0), body length = 1 ---------- */
  /* Fur and feather texture: short strokes at fixed spots, so they move with the body. */
  function strokes(seed, n, x0, x1, y0, y1, len, lean) {
    const r = makeRng(seed);
    return Array.from({ length: n }, () => {
      const a = Math.PI + lean + r.range(-0.3, 0.3);
      const l = len * r.range(0.6, 1.2);
      return [r.range(x0, x1), r.range(y0, y1), Math.cos(a) * l, Math.sin(a) * l];
    });
  }
  function hair(c, list, col, width) {
    line(c, col, width, () => { for (const [x, y, dx, dy] of list) { c.moveTo(x, y); c.lineTo(x + dx, y + dy); } });
  }
  function clipped(c, path, draw) {
    c.save();
    c.beginPath();
    path(c);
    c.clip();
    draw();
    c.restore();
  }
  const FUR = {
    light: strokes(1, 80, -0.45, 0.36, -0.25, 0.05, 0.075, -0.25),
    pale: strokes(2, 34, -0.4, 0.3, -0.24, -0.09, 0.07, -0.2),
    dark: strokes(3, 70, -0.45, 0.34, -0.08, 0.17, 0.07, -0.35),
    belly: strokes(4, 26, -0.28, 0.3, 0.1, 0.2, 0.05, -0.2),
    head: strokes(5, 44, 0.2, 0.56, -0.14, 0.1, 0.045, 0.15),
    cheek: strokes(6, 22, 0.24, 0.5, 0.04, 0.12, 0.045, -0.15),
  };
  const DOWN = {
    light: strokes(7, 46, -0.2, 0.4, -0.14, 0.12, 0.05, -0.7),
    dark: strokes(8, 46, -0.25, 0.36, 0.06, 0.26, 0.05, -0.5),
    back: strokes(9, 30, -0.3, 0.26, -0.26, -0.08, 0.06, -0.35),
    crown: strokes(10, 20, -0.08, 0.15, -0.18, -0.07, 0.04, 0.1),
  };

  /* Facing, eased through a narrow side-on squash so a turn reads as a turn. */
  const facing = (p) => (p.look < 0 ? -1 : 1) * Math.max(0.3, Math.abs(p.look));

  function mouse(c, p, s) {
    const run = clamp(p.speed * 1.6, 0, 1);
    const is = (act) => (p.act === act ? p.pose : 0);
    const groom = is('groom');
    const sniff = is('sniff');
    const up = is('sitUp') * 0.95 + groom * 0.75; // how far it has reared up
    const wig = p.state === 'caught' ? Math.sin(p.clock * 26) * 0.09 : 0;
    oval(c, -s * 0.24 * up * Math.sign(p.look), s * 0.27, s * (0.52 - up * 0.2), s * 0.07, 'rgba(60,50,30,.28)');
    c.scale(s * facing(p), s);
    c.rotate(wig);
    const gait = p.phase * 2.2;
    const bound = Math.sin(gait) * run; // gathers and stretches as it runs
    c.translate(0, -Math.abs(Math.sin(gait)) * 0.05 * run);
    const sway = p.state === 'caught' ? 0.2 * Math.sin(p.age * 26) : Math.sin(p.clock * (run > 0.2 ? 9 : 1.6)) * (0.07 + run * 0.05);
    line(c, '#8d93a8', 0.045, () => {
      c.moveTo(-0.42, 0.13);
      c.bezierCurveTo(-0.7, 0.25, -0.85, 0.08 + sway, -1.15, 0.13 - sway * 1.6 - run * 0.08);
    });
    const leg = (x, o, col, reach = 0.16) => {
      const k = Math.sin(gait + o) * reach * run;
      line(c, col, 0.065, () => { c.moveTo(x, 0.1); c.lineTo(x + k, 0.25); c.lineTo(x + k + 0.05, 0.255); });
    };
    leg(-0.26, 0.5, '#1c2740', 0.22);
    leg(-0.34, 0, '#33415f', 0.22);
    c.save();
    c.translate(-0.3, 0.16); // everything in front of the hips tips back from here
    c.rotate(-up + bound * 0.06);
    c.translate(0.3, -0.16);
    if (up < 0.3) { leg(0.2, 3.5, '#1c2740'); leg(0.25, 3, '#33415f'); }
    const breath = 1 + Math.sin(p.clock * 5) * 0.015;
    const long = 1 + bound * 0.07;
    const trunk = () => {
      c.moveTo(0.36 * long, 0);
      c.bezierCurveTo(0.26, -0.16, 0.08, -0.17, -0.04, -0.2 * breath);
      c.bezierCurveTo(-0.28, -0.27 * breath, -0.5, -0.17, -0.5, 0.06);
      c.bezierCurveTo(-0.5, 0.21, -0.26, 0.22, 0, 0.19);
      c.bezierCurveTo(0.18, 0.18, 0.34, 0.16, 0.36 * long, 0);
    };
    line(c, '#4a5c88', 0.011, () => { // soft, furry outline along the back
      for (let i = 0; i <= 44; i++) {
        const t = i / 44;
        const q = 1 - t;
        const x = q * q * q * 0.1 - 3 * q * q * t * 0.2 - 3 * q * t * t * 0.49 - t * t * t * 0.49;
        const y = -q * q * q * 0.17 - 3 * q * q * t * 0.25 * breath - 3 * q * t * t * 0.2 + t * t * t * 0.08;
        c.moveTo(x, y); c.lineTo(x - 0.03, y - 0.008 + t * 0.018 - (i % 3) * 0.003);
      }
    });
    shape(c, ramp(c, 0, -0.27, 0, 0.22, '#5a6d97', '#33436a', '#1b2540'), trunk);
    clipped(c, trunk, () => {
      hair(c, FUR.dark, 'rgba(14,21,42,.55)', 0.011);
      hair(c, FUR.light, 'rgba(122,143,190,.5)', 0.01);
      hair(c, FUR.pale, 'rgba(178,196,232,.5)', 0.009);
      oval(c, -0.27, 0.1, 0.17, 0.13, 'rgba(84,103,148,.35)', -0.3); // haunch
    });
    shape(c, 'rgba(226,230,240,.72)', () => {
      c.moveTo(0.32, 0.1);
      c.bezierCurveTo(0.1, 0.09, -0.1, 0.11, -0.32, 0.18);
      c.bezierCurveTo(-0.05, 0.215, 0.24, 0.19, 0.32, 0.1);
    });
    hair(c, FUR.belly, 'rgba(255,255,255,.6)', 0.009);
    c.save(); // head, turning at the neck
    c.translate(0.24, -0.02);
    const wash = Math.sin(p.clock * 17);
    c.rotate(up * 0.8 + groom * (0.5 + wash * 0.07)
      + sniff * (Math.sin(p.clock * 2.3) * 0.2 + Math.sin(p.clock * 13) * 0.03)
      + is('sitUp') * Math.sin(p.clock * 1.9) * 0.18);
    c.translate(-0.24, 0.02);
    const ear = Math.sin(p.clock * 3.1) * 0.08 * (1 - run) + run * -0.3;
    oval(c, 0.2, -0.2, 0.085, 0.115, '#22304f', -0.3 + ear);
    const skull = () => {
      c.moveTo(0.64, 0.045);
      c.bezierCurveTo(0.54, -0.09, 0.42, -0.17, 0.28, -0.16);
      c.bezierCurveTo(0.12, -0.14, 0.1, 0.1, 0.26, 0.14);
      c.bezierCurveTo(0.42, 0.16, 0.58, 0.13, 0.64, 0.045);
    };
    shape(c, ramp(c, 0, -0.17, 0, 0.14, '#6074a0', '#34446b'), skull);
    clipped(c, skull, () => {
      oval(c, 0.42, 0.14, 0.2, 0.06, 'rgba(214,221,238,.6)', -0.12);
      hair(c, FUR.head, 'rgba(150,170,214,.5)', 0.009);
      hair(c, FUR.cheek, 'rgba(20,29,54,.35)', 0.009);
    });
    oval(c, 0.28, -0.19, 0.11, 0.13, '#4b5d85', 0.1 + ear);
    oval(c, 0.29, -0.18, 0.07, 0.088, '#d9c3b4', 0.1 + ear);
    const lid = p.clock % 3.7 < 0.12 || groom > 0.6 ? 0.2 : 1; // blinks; eyes close to wash
    oval(c, 0.44, -0.035, 0.038, 0.042 * lid, '#0a0d16');
    if (lid === 1) oval(c, 0.454, -0.05, 0.013, 0.013, '#fff');
    const tw = Math.sin(p.clock * (sniff > 0.2 ? 24 : 11)) * (0.02 + sniff * 0.02);
    oval(c, 0.64, 0.035 + tw * 0.4, 0.032, 0.028, '#e8b9a6');
    line(c, 'rgba(245,247,255,.8)', 0.009, () => {
      for (const d of [-0.1, -0.02, 0.07]) { c.moveTo(0.57, 0.055); c.lineTo(0.78, 0.045 + d + tw); }
    });
    if (groom > 0.05) { // both paws rub over the face
      line(c, '#8b97b8', 0.055, () => {
        c.moveTo(0.3, 0.16); c.lineTo(0.5 + wash * 0.07, 0.09 - wash * 0.09);
        c.moveTo(0.27, 0.17); c.lineTo(0.55 + wash * 0.06, 0.12 - wash * 0.09);
      });
    }
    c.restore();
    if (up >= 0.3 && groom <= 0.05) { // paws tucked against the chest
      line(c, '#8b97b8', 0.05, () => {
        c.moveTo(0.2, 0.14); c.lineTo(0.29, 0.23);
        c.moveTo(0.13, 0.16); c.lineTo(0.21, 0.25);
      });
    }
    c.restore();
  }

  function bird(c, p, s) {
    const air = !!p.flight && p.state !== 'creep';
    const hop = !!p.flight && !air;
    const is = (act) => (p.act === act ? p.pose : 0);
    const ruffle = is('ruffle');
    const preen = is('preen');
    const wig = p.state === 'caught' ? Math.sin(p.clock * 24) * 0.12 : 0;
    c.scale(s * facing(p), s);
    const peck = is('peck') * Math.max(0, Math.sin(p.age * 9)) * 0.8;
    const flap = air ? Math.sin(p.clock * 26) : 0;
    if (!air) { // feet stay planted while the body moves above them
      const crouch = hop ? 0.04 : 0;
      line(c, '#2d3a55', 0.035, () => {
        c.moveTo(-0.02, 0.2); c.lineTo(0.02, 0.42 - crouch); c.lineTo(0.08, 0.42 - crouch);
        c.moveTo(0.08, 0.2); c.lineTo(0.12, 0.42 - crouch); c.lineTo(0.18, 0.42 - crouch);
      });
    }
    c.rotate((air ? -0.05 : -0.42) + peck + wig + (hop ? 0.15 : 0));
    const flick = air ? 0 : Math.max(0, Math.sin(p.clock * 2.9) - 0.8) * 0.8; // tail flicks
    const shake = ruffle * Math.sin(p.clock * 34) * 0.03;
    c.save();
    c.rotate(flick + shake * 2);
    shape(c, '#1f4c9c', () => {
      const fan = ruffle * 0.07 + (air ? 0.04 : 0);
      c.moveTo(-0.34, -0.03); c.lineTo(-0.88, 0.02 - fan); c.lineTo(-0.86, 0.14 + fan); c.lineTo(-0.3, 0.14);
    });
    line(c, 'rgba(10,28,74,.6)', 0.011, () => {
      for (const y of [0.05, 0.08, 0.11]) { c.moveTo(-0.38, 0.05); c.lineTo(-0.86, y); }
    });
    c.restore();
    if (air) wing(c, -flap, '#183c80');
    c.save();
    const puff = 1 + ruffle * 0.13 + Math.sin(p.clock * 4) * 0.008;
    c.rotate(shake);
    c.scale(1 + ruffle * 0.05, puff);
    if (ruffle > 0.1) { // feathers standing out from the breast
      for (let i = 0; i < 9; i++) {
        const a = 0.1 + i * 0.3;
        oval(c, Math.cos(a) * (0.27 + 0.07 * ruffle), Math.sin(a) * (0.2 + 0.07 * ruffle), 0.085, 0.05, i % 2 ? '#f0bd2c' : '#ffd84a', a);
      }
    }
    const breast = () => {
      c.moveTo(-0.42, 0.03);
      c.bezierCurveTo(-0.3, -0.26, 0.1, -0.32, 0.32, -0.2);
      c.bezierCurveTo(0.48, 0, 0.3, 0.28, 0.02, 0.28);
      c.bezierCurveTo(-0.2, 0.28, -0.36, 0.16, -0.42, 0.03);
    };
    shape(c, ramp(c, 0, -0.25, 0, 0.3, '#ffe76e', '#ffd23a', '#d99a14'), breast);
    clipped(c, breast, () => {
      hair(c, DOWN.dark, 'rgba(176,112,8,.45)', 0.012);
      hair(c, DOWN.light, 'rgba(255,250,205,.75)', 0.012);
    });
    shape(c, '#3d78c9', () => {
      c.moveTo(-0.44, 0.03);
      c.bezierCurveTo(-0.3, -0.28, 0.08, -0.33, 0.3, -0.2);
      c.bezierCurveTo(0.05, -0.16, -0.2, -0.06, -0.44, 0.03);
    });
    clipped(c, breast, () => hair(c, DOWN.back, 'rgba(160,200,250,.5)', 0.012));
    c.restore();
    if (air) wing(c, flap, '#2f6fd0');
    else {
      c.save();
      c.rotate(shake * -2 + ruffle * 0.08);
      const fold = () => {
        c.moveTo(0.14, -0.13);
        c.bezierCurveTo(0, -0.24, -0.3, -0.12, -0.62, 0.08);
        c.bezierCurveTo(-0.3, 0.2, 0.06, 0.16, 0.14, -0.13);
      };
      shape(c, ramp(c, 0, -0.2, 0, 0.16, '#4a8ae6', '#1f4c9c'), fold);
      clipped(c, fold, () => {
        line(c, 'rgba(12,32,82,.6)', 0.011, () => { // long flight feathers
          for (let i = 0; i < 6; i++) { c.moveTo(-0.04 - i * 0.02, -0.1 + i * 0.045); c.quadraticCurveTo(-0.3, -0.06 + i * 0.035, -0.64, 0.055 + i * 0.012); }
        });
        for (const [x, n] of [[0.0, 4], [0.08, 4]]) { // short overlapping ones at the shoulder
          for (let i = 0; i < n; i++) {
            oval(c, x - i * 0.012, -0.11 + i * 0.065, 0.062, 0.04, 'rgba(12,32,82,.45)', 2.7);
            oval(c, x + 0.012 - i * 0.012, -0.115 + i * 0.065, 0.058, 0.036, i % 2 ? '#3f7fdc' : '#5a98ee', 2.7);
          }
        }
      });
      line(c, '#eef4ff', 0.03, () => { c.moveTo(-0.06, -0.06); c.quadraticCurveTo(-0.1, 0.03, -0.12, 0.11); });
      c.restore();
    }
    // Head last: it turns on its own, and reaches back over the wing to preen.
    const nibble = Math.sin(p.clock * 19) * 0.07;
    c.translate(0.3 - preen * 0.08, -0.18 + preen * 0.03);
    c.rotate((air ? 0 : 0.3) - preen * (0.75 + nibble));
    oval(c, 0, -0.02, 0.2, 0.185, '#fbfcff');
    shape(c, '#2a62bd', () => { c.ellipse(0, -0.05, 0.2, 0.155, 0, Math.PI, TAU); });
    hair(c, DOWN.crown, 'rgba(130,175,240,.65)', 0.01);
    const h = p.head;
    if (Math.abs(h) < 0.7) { // face on
      line(c, '#12213f', 0.045, () => { c.moveTo(-0.185, 0); c.lineTo(0.185, 0); });
      line(c, '#12213f', 0.05, () => { c.moveTo(-0.11, 0.13); c.quadraticCurveTo(0, 0.19, 0.11, 0.13); });
      for (const d of [-1, 1]) {
        oval(c, d * 0.095, -0.005, 0.034, 0.038, '#070b14');
        oval(c, d * 0.095 + 0.01, -0.018, 0.011, 0.011, '#fff');
      }
      shape(c, '#1b2438', () => { c.moveTo(-0.045, 0.02); c.lineTo(0, -0.02); c.lineTo(0.045, 0.02); c.lineTo(0, 0.1); });
      return;
    }
    const side = h < 0 ? -1 : 1;
    const wide = Math.max(0.35, Math.abs(h));
    c.scale(side * wide, 1);
    line(c, '#12213f', 0.045, () => { c.moveTo(-0.19, 0.01); c.lineTo(0.2, -0.005); });
    line(c, '#12213f', 0.05, () => { c.moveTo(-0.14, 0.12); c.quadraticCurveTo(0, 0.2, 0.14, 0.11); });
    const lid = p.clock % 4.3 < 0.1 ? 0.2 : 1;
    oval(c, 0.09, -0.005, 0.036, 0.038 * lid, '#070b14');
    if (lid === 1) oval(c, 0.102, -0.018, 0.012, 0.012, '#fff');
    shape(c, '#1b2438', () => { c.moveTo(0.18, -0.045); c.lineTo(0.34, 0.015); c.lineTo(0.18, 0.065); });
  }
  function wing(c, flap, fill) {
    shape(c, fill, () => {
      c.moveTo(0.14, -0.12);
      c.quadraticCurveTo(0.02, -0.12 - flap * 0.75, -0.34, -0.1 - flap * 0.8);
      c.quadraticCurveTo(-0.3, -0.08 - flap * 0.25, -0.2, 0.02);
    });
    line(c, 'rgba(10,28,74,.5)', 0.012, () => { // flight feathers
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        c.moveTo(0.1 - t * 0.2, -0.1);
        c.lineTo(-0.32 + t * 0.1, -0.1 - flap * 0.74 * (1 - t) + t * 0.08);
      }
    });
  }

  const KOI = [['#ffd84a', '#fff6d2'], ['#fdfdf6', '#ffc928'], ['#ffc933', '#fffbe8']];
  function fish(c, p, s, i) {
    const [base, patch] = KOI[i % KOI.length];
    const fast = clamp(p.speed * 1.5, 0, 1);
    const beat = p.clock * 3.2 + p.phase * 5;
    const amp = 0.05 + fast * 0.05 + (p.state === 'caught' ? 0.09 : 0);
    const N = 12;
    const spine = (t) => ({ x: 0.5 - t, y: Math.sin(beat - t * 4.2) * amp * (0.15 + t * 1.3) });
    const girth = (t) => 0.155 * Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.62) * 0.93 + 0.05));
    const body = () => {
      for (let j = 0; j <= N; j++) { const q = spine(j / N); c.lineTo(q.x, q.y - girth(j / N)); }
      for (let j = N; j >= 0; j--) { const q = spine(j / N); c.lineTo(q.x, q.y + girth(j / N)); }
      c.closePath();
    };
    c.save(); // shadow on the pond floor
    c.translate(s * 0.12, s * 0.3);
    c.rotate(p.heading);
    c.scale(s, s);
    shape(c, 'rgba(3,18,48,.32)', body);
    c.restore();

    c.rotate(p.heading);
    c.scale(s, s);
    const end = spine(1);
    const tip = Math.sin(beat - 5) * amp * 2.4;
    const fin = 'rgba(255,246,206,.8)';
    shape(c, fin, () => {
      c.moveTo(end.x + 0.06, end.y);
      c.quadraticCurveTo(-0.62, end.y - 0.1, -0.8, tip - 0.17);
      c.quadraticCurveTo(-0.7, tip, -0.8, tip + 0.15);
      c.quadraticCurveTo(-0.62, end.y + 0.1, end.x + 0.06, end.y);
    });
    const row = Math.sin(p.clock * 2.6) * 0.16;
    for (const d of [-1, 1]) {
      shape(c, fin, () => {
        c.moveTo(0.24, d * 0.12);
        c.quadraticCurveTo(0.12, d * (0.32 + row), -0.04, d * (0.29 + row));
        c.quadraticCurveTo(0.02, d * 0.18, 0.1, d * 0.12);
      });
    }
    shape(c, base, body);
    c.save();
    c.beginPath();
    body();
    c.clip();
    oval(c, 0.2, -0.05, 0.13, 0.12, patch, 0.4);
    oval(c, -0.12, 0.05 + spine(0.62).y, 0.15, 0.09, patch, -0.2);
    line(c, 'rgba(255,255,255,.55)', 0.035, () => {
      for (let j = 1; j < N - 1; j++) { const q = spine(j / N); c.lineTo(q.x, q.y - 0.03); }
    });
    c.restore();
    for (const d of [-1, 1]) oval(c, 0.4, d * 0.075, 0.022, 0.022, '#0a1530');
  }

  function moth(c, p, s) {
    const rest = p.state === 'freeze';
    const goal = rest ? 0 : 1;
    p.air = p.air === undefined ? goal : p.air + (goal - p.air) * 0.12;
    c.translate(Math.sin(p.clock * 7.3) * 0.02 * p.air, Math.sin(p.clock * 10.1) * 0.024 * p.air);
    c.rotate(p.heading * 0.12 + Math.sin(p.clock * 4) * 0.16 * p.air + (p.state === 'caught' ? Math.sin(p.clock * 25) * 0.2 : 0));
    c.scale(s, s);
    const open = 0.72 + 0.28 * Math.cos(p.clock * (rest ? 2 : 30)) * (rest ? 0.4 : 1);
    for (const d of [-1, 1]) {
      c.save();
      c.scale(d * open, 1);
      shape(c, '#d8c47e', () => {
        c.moveTo(0.03, 0.02);
        c.bezierCurveTo(0.35, 0, 0.5, 0.24, 0.32, 0.42);
        c.bezierCurveTo(0.18, 0.48, 0.05, 0.3, 0.03, 0.02);
      });
      shape(c, ramp(c, 0, -0.4, 0.4, 0.2, '#fffbe6', '#ffe98e'), () => {
        c.moveTo(0.03, -0.1);
        c.bezierCurveTo(0.2, -0.45, 0.62, -0.5, 0.66, -0.34);
        c.bezierCurveTo(0.66, -0.05, 0.4, 0.16, 0.03, 0.08);
      });
      oval(c, 0.4, -0.2, 0.075, 0.075, '#33508c');
      oval(c, 0.4, -0.2, 0.035, 0.035, '#fff7d0');
      c.restore();
    }
    line(c, '#fff3bd', 0.02, () => {
      c.moveTo(-0.02, -0.18); c.quadraticCurveTo(-0.08, -0.34, -0.2, -0.36);
      c.moveTo(0.02, -0.18); c.quadraticCurveTo(0.08, -0.34, 0.2, -0.36);
    });
    oval(c, 0, 0.03, 0.055, 0.22, '#f3dc93');
    oval(c, 0, -0.14, 0.055, 0.06, '#fff3bd');
  }

  function beetle(c, p, s) {
    oval(c, s * 0.04, s * 0.1, s * 0.52, s * 0.32, 'rgba(40,28,8,.35)', p.heading);
    c.rotate(p.heading + (p.state === 'caught' ? Math.sin(p.clock * 22) * 0.2 : 0));
    c.scale(s, s);
    [0.24, 0, -0.24].forEach((x, j) => {
      for (const d of [-1, 1]) {
        const k = Math.sin(p.phase * 3 + (j + (d > 0 ? 1 : 0)) * Math.PI) * 0.09 * (moving(p) ? 1 : 0);
        line(c, '#0b1530', 0.04, () => {
          c.moveTo(x, d * 0.18);
          c.lineTo(x + (1 - j) * 0.08 + k, d * 0.38);
          c.lineTo(x + (1 - j) * 0.17 + k, d * 0.48);
        });
      }
    });
    const feel = Math.sin(p.clock * 4) * 0.05;
    line(c, '#0b1530', 0.025, () => {
      for (const d of [-1, 1]) { c.moveTo(0.48, d * 0.05); c.quadraticCurveTo(0.6, d * 0.1, 0.72, d * 0.2 + feel); }
    });
    oval(c, 0.42, 0, 0.12, 0.13, '#0d1a3a');
    oval(c, 0.26, 0, 0.16, 0.23, '#16295a');
    oval(c, -0.1, 0, 0.4, 0.28, ramp(c, 0, -0.28, 0, 0.28, '#4f86e0', '#1c3b86', '#0e1f4d'));
    line(c, '#0a1533', 0.02, () => { c.moveTo(0.24, 0); c.lineTo(-0.5, 0); });
    oval(c, -0.02, -0.13, 0.2, 0.045, 'rgba(225,238,255,.65)', -0.06);
  }

  function string(c, p, s) {
    c.translate(-p.x, -p.y); // the string is already in screen units
    const n = p.rope.length;
    const twitch = p.act === 'twitch' ? p.pose * clamp(Math.sin(p.clock * 4) * 2, 0, 1) : 0;
    const wiggle = p.act === 'wiggle' ? p.pose : 0;
    const shiver = p.state === 'caught' ? 1 : 0;
    const pts = p.rope.map((q, i) => { // sideways waves, strongest towards the free end
      const a = p.rope[Math.max(0, i - 1)];
      const b = p.rope[Math.min(n - 1, i + 1)];
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const t = i / (n - 1);
      const off = s * (twitch * t * t * 0.45 * Math.sin(p.clock * 15 - i * 0.45)
        + wiggle * Math.sin(Math.PI * t * 0.6) * 0.3 * Math.sin(p.clock * 6 - i * 0.55)
        + shiver * 0.07 * Math.sin(p.clock * 30 - i));
      return { x: q.x - ((b.y - a.y) / d) * off, y: q.y + ((b.x - a.x) / d) * off };
    });
    const path = (dx, dy) => {
      c.moveTo(pts[0].x + dx, pts[0].y + dy);
      for (let i = 1; i < n - 1; i++) {
        c.quadraticCurveTo(pts[i].x + dx, pts[i].y + dy, (pts[i].x + pts[i + 1].x) / 2 + dx, (pts[i].y + pts[i + 1].y) / 2 + dy);
      }
      c.lineTo(pts[n - 1].x + dx, pts[n - 1].y + dy);
    };
    c.lineJoin = 'round';
    line(c, 'rgba(4,14,40,.4)', s * 0.15, () => path(s * 0.05, s * 0.09));
    line(c, '#d79a16', s * 0.15, () => path(0, 0));
    line(c, '#ffdc55', s * 0.115, () => path(-s * 0.008, -s * 0.012));
    c.lineCap = 'butt';
    c.setLineDash([s * 0.05, s * 0.07]); // twist of the yarn
    c.beginPath();
    path(-s * 0.01, -s * 0.02);
    c.strokeStyle = '#fff6c4';
    c.lineWidth = s * 0.055;
    c.stroke();
    c.setLineDash([]);
    // a tuft of feathers on the free end
    const e = pts[n - 1];
    const k = pts[n - 4];
    c.translate(e.x, e.y);
    c.rotate(Math.atan2(e.y - k.y, e.x - k.x));
    const air = Math.sin(p.clock * 5) * 0.06 + twitch * Math.sin(p.clock * 19) * 0.25;
    const plume = (a, l, col, rib) => {
      c.save();
      c.rotate(a + air);
      c.save();
      c.translate(s * 0.05, s * 0.09);
      oval(c, l * 0.52, 0, l * 0.5, l * 0.15, 'rgba(4,14,40,.3)');
      c.restore();
      shape(c, col, () => { c.moveTo(0, 0); c.quadraticCurveTo(l * 0.4, -l * 0.32, l, 0); c.quadraticCurveTo(l * 0.4, l * 0.3, 0, 0); });
      line(c, rib, s * 0.022, () => {
        c.moveTo(0, 0); c.lineTo(l * 0.9, 0);
        for (let i = 2; i < 8; i++) { const x = (l * i) / 9; c.moveTo(x, 0); c.lineTo(x + l * 0.09, -l * 0.09); c.moveTo(x, 0); c.lineTo(x + l * 0.09, l * 0.09); }
      });
      c.restore();
    };
    plume(-0.5, s * 0.95, '#f4f8ff', '#b9c9e6');
    plume(0.5, s * 0.9, '#ffe88a', '#d9a92c');
    plume(0, s * 1.15, '#ffffff', '#c3d1ea');
    oval(c, 0, 0, s * 0.13, s * 0.12, '#d79a16');
    oval(c, -s * 0.02, -s * 0.03, s * 0.08, s * 0.06, '#ffe884');
  }

  const ANIMALS = { ball, feather, string, mouse, bird, fish, moth, beetle };

  /* ---------- habitats ---------- */
  function strawPile(c, r, x, half, top) {
    const mound = () => {
      c.moveTo(x - half, 1.02);
      c.bezierCurveTo(x - half * 0.85, top + 0.06, x - half * 0.4, top, x, top);
      c.bezierCurveTo(x + half * 0.45, top, x + half * 0.85, top + 0.07, x + half, 1.02);
    };
    shape(c, ramp(c, 0, top, 0, 1, '#f3cf62', '#c8942c', '#94651a'), mound);
    for (let i = 0; i < 420; i++) {
      const t = r.range(-0.97, 1);
      const edge = top + Math.pow(Math.abs(t), 2.3) * (1 - top);
      const y = edge + Math.pow(r(), 1.5) * (1.02 - edge);
      const a = r.range(-0.9, 0.9) + t * 0.6;
      const l = r.range(0.025, 0.075);
      line(c, r.pick(['#ffe694', '#f6d267', '#dcae3f', '#a87722', '#fff1b8']), r.range(0.002, 0.005), () => {
        c.moveTo(x + t * half, y);
        c.lineTo(x + t * half + Math.cos(a) * l, y + Math.sin(a) * l);
      });
    }
  }

  const barn = {
    id: 'barn', name: 'Barn mice',
    layout(w) {
      const u = unit(w);
      const half = 0.27 * u;
      const covers = [{ x: 0.13 * w, y: 0.86, r: half }, { x: 0.88 * w, y: 0.86, r: half }];
      if (w > 1.25) covers.push({ x: 0.53 * w, y: 0.88, r: half * 0.85 });
      const place = { zone: { x0: 0.09 * w, y0: 0.66, x1: 0.91 * w, y1: 0.88 }, covers };
      return { u, covers, prey: Array.from({ length: w > 1.1 ? 3 : 2 }, () => ({ kind: 'mouse', size: 0.19 * u, place })) };
    },
    back(c, w) {
      const r = makeRng(11);
      const u = unit(w);
      c.fillStyle = ramp(c, 0, 0, 0, 0.6, '#3d5273', '#5d7597');
      c.fillRect(0, 0, w, 0.6);
      const n = Math.ceil(w / 0.13);
      for (let i = 0; i < n; i++) {
        const x = (i * w) / n;
        const pw = w / n;
        c.fillStyle = `rgba(${r() < 0.5 ? '18,30,54' : '190,210,240'},${r.range(0.03, 0.13)})`;
        c.fillRect(x, 0, pw, 0.6);
        for (let g = 0; g < 5; g++) {
          const gx = x + r() * pw;
          line(c, 'rgba(20,32,58,.18)', 0.0016, () => {
            c.moveTo(gx, 0); c.bezierCurveTo(gx + 0.006, 0.2, gx - 0.006, 0.4, gx, 0.6);
          });
        }
        line(c, 'rgba(14,24,46,.65)', 0.005, () => { c.moveTo(x, 0); c.lineTo(x, 0.6); });
      }
      // window, with the light it throws across the wall and floor
      const wx = 0.3 * w;
      const s = 0.13 * u;
      // a coil of rope on a peg
      const rx = 0.74 * w;
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.ellipse(rx + i * 0.004, 0.25 + i * 0.006, (0.05 + i * 0.006) * u, (0.09 + i * 0.008) * u, 0.06 * i, 0, TAU);
        c.strokeStyle = i % 2 ? '#c5a765' : '#a38447';
        c.lineWidth = 0.011 * u;
        c.stroke();
      }
      oval(c, rx, 0.25 - 0.09 * u, 0.012, 0.012, '#1b2740');
      // skirting beam and floor
      c.fillStyle = ramp(c, 0, 0.545, 0, 0.605, '#33476a', '#1d2b47');
      c.fillRect(0, 0.545, w, 0.06);
      c.fillStyle = ramp(c, 0, 0.6, 0, 1, '#cda958', '#ecd189', '#f5dfa0');
      c.fillRect(0, 0.6, w, 0.4);
      c.fillStyle = ramp(c, 0, 0.6, 0, 0.66, 'rgba(50,35,10,.45)', 'rgba(50,35,10,0)');
      c.fillRect(0, 0.6, w, 0.06);
      for (let i = 0; i < 260 * w; i++) {
        const y = 0.615 + r() * 0.38;
        const x = r() * w;
        const l = r.range(0.01, 0.04) * (0.5 + y);
        const a = r.range(-0.5, 0.5);
        line(c, r.pick(['#fff0b8', '#e3bf67', '#b98f3f', '#f9e29a']), 0.0028, () => {
          c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5);
        });
      }
      shape(c, ramp(c, wx, 0.15, wx + 0.5 * u, 0.95, 'rgba(255,240,170,.42)', 'rgba(255,240,170,.03)'), () => {
        c.moveTo(wx - s, 0.2 - s); c.lineTo(wx + s, 0.2 - s);
        c.lineTo(wx + 0.85 * u, 1); c.lineTo(wx + 0.1 * u, 1);
      });
      c.fillStyle = '#26354f';
      c.fillRect(wx - s * 1.14, 0.2 - s * 1.14, s * 2.28, s * 2.28);
      c.fillStyle = ramp(c, 0, 0.08, 0, 0.32, '#fff9dc', '#ffe48a');
      c.fillRect(wx - s, 0.2 - s, s * 2, s * 2);
      c.fillStyle = '#26354f';
      c.fillRect(wx - 0.007, 0.2 - s, 0.014, s * 2);
      c.fillRect(wx - s, 0.193, s * 2, 0.014);
    },
    front(c, w, L) {
      const r = makeRng(12);
      L.covers.forEach((v, i) => strawPile(c, r, v.x, v.r * 1.2, i === 2 ? 0.77 : 0.71));
    },
    alive(c, w, t) { // dust drifting in the light
      const u = unit(w);
      for (let i = 0; i < 16; i++) {
        const k = (t * 0.018 + i * 0.137) % 1;
        const x = 0.3 * w + u * (0.06 + k * 0.4) + Math.sin(t * 0.4 + i * 2) * 0.05;
        c.globalAlpha = 0.5 * Math.sin(Math.PI * k);
        oval(c, x, 0.15 + k * 0.6, 0.0028, 0.0028, '#fff6cc');
      }
      c.globalAlpha = 1;
    },
  };

  const birds = {
    id: 'birds', name: 'Garden birds',
    layout(w, zoom = 1) {
      const u = unit(w);
      const size = 0.17 * u;
      const up = size * zoom * 0.42; // perch points sit at the bird's middle, not its feet
      const perches = [
        { x: 0.24 * w, y: 0.36 - up, span: 0.13 * w },
        { x: 0.7 * w, y: 0.56 - up, span: 0.1 * u },
        { x: 0.27 * w, y: 0.85 - up, span: 0.17 * w },
        { x: 0.76 * w, y: 0.85 - up, span: 0.16 * w },
      ];
      const covers = [{ x: -0.2, y: 0.3, r: 0.1 }, { x: w + 0.2, y: 0.25, r: 0.1 }];
      const place = { zone: { x0: 0, y0: 0.1, x1: w, y1: 0.9 }, covers, perches };
      return { u, prey: Array.from({ length: w > 1.1 ? 3 : 2 }, () => ({ kind: 'bird', size, place })) };
    },
    back(c, w) {
      const r = makeRng(21);
      const u = unit(w);
      c.fillStyle = ramp(c, 0, 0, 0, 0.8, '#a9cdf3', '#d6e8fa', '#fff8dc');
      c.fillRect(0, 0, w, 1);
      const hills = [[0.56, '#bcd2e8', 0.05, 2.1], [0.64, '#a3bfda', 0.045, 3.3], [0.74, '#d8d08a', 0.03, 2.4]];
      for (const [y, col, h, f] of hills) {
        shape(c, col, () => {
          c.moveTo(0, 1);
          for (let x = 0; x <= w + 0.05; x += 0.05) c.lineTo(x, y + Math.sin(x * f + f) * h + Math.sin(x * f * 2.7) * h * 0.3);
          c.lineTo(w + 0.05, 1);
        });
      }
      for (let i = 0; i < 9 * w; i++) { // far trees
        const x = r() * w;
        const s = r.range(0.025, 0.05);
        oval(c, x, 0.66 + Math.sin(x * 3.3 + 3.3) * 0.04 - s * 0.7, s, s * 1.1, r.pick(['#8facc9', '#9ab5cf', '#86a3c2']));
      }
      // branch from the left, flat enough to sit on
      const end = 0.42 * w;
      shape(c, ramp(c, 0, 0.35, 0, 0.43, '#6c6250', '#3a3428'), () => {
        c.moveTo(-0.02, 0.35);
        c.bezierCurveTo(end * 0.4, 0.365, end * 0.7, 0.355, end, 0.35);
        c.bezierCurveTo(end * 0.75, 0.39, end * 0.4, 0.405, -0.02, 0.44);
      });
      line(c, '#4b4436', 0.013, () => { c.moveTo(end * 0.72, 0.37); c.quadraticCurveTo(end * 0.85, 0.44, end * 0.98, 0.47); });
      line(c, '#4b4436', 0.01, () => { c.moveTo(end * 0.3, 0.385); c.quadraticCurveTo(end * 0.36, 0.46, end * 0.32, 0.51); });
      const leaf = (x, y, a, s) => {
        c.save(); c.translate(x, y); c.rotate(a);
        shape(c, r.pick(['#8d9a45', '#a9b155', '#74853c']), () => {
          c.moveTo(0, 0); c.quadraticCurveTo(s * 0.5, -s * 0.4, s, 0); c.quadraticCurveTo(s * 0.5, s * 0.4, 0, 0);
        });
        c.restore();
      };
      for (let i = 0; i < 12; i++) leaf(end * r.range(0.8, 0.99), 0.455 + r.range(-0.03, 0.03), r.range(-0.6, 1.8), 0.05 * u);
      for (let i = 0; i < 9; i++) leaf(end * r.range(0.3, 0.36), 0.48 + r.range(-0.03, 0.03), r.range(0.3, 2.6), 0.045 * u);
      // hanging feeder
      const fx = 0.7 * w;
      const fw = 0.17 * u;
      line(c, '#4a5670', 0.004, () => { c.moveTo(fx, 0); c.lineTo(fx, 0.17); });
      shape(c, ramp(c, 0, 0.16, 0, 0.28, '#5b7fb5', '#34517f'), () => {
        c.moveTo(fx, 0.15); c.lineTo(fx + fw * 1.1, 0.29); c.lineTo(fx - fw * 1.1, 0.29);
      });
      c.fillStyle = '#7d6a48';
      c.fillRect(fx - fw * 0.95, 0.28, 0.013, 0.29);
      c.fillRect(fx + fw * 0.95 - 0.013, 0.28, 0.013, 0.29);
      c.fillStyle = ramp(c, 0, 0.555, 0, 0.6, '#b2935a', '#6f5830');
      c.fillRect(fx - fw * 1.15, 0.56, fw * 2.3, 0.036);
      for (let i = 0; i < 60; i++) oval(c, fx + r.range(-0.95, 0.95) * fw, 0.559 - r() * 0.007, 0.006, 0.0035, r.pick(['#f1d27a', '#3b3a3a', '#fff0b4', '#c9983a']), r() * 3);
      // garden fence
      c.fillStyle = '#c3b184';
      for (let x = 0.06; x < w; x += 0.3) c.fillRect(x, 0.83, 0.045, 0.2);
      c.fillStyle = ramp(c, 0, 0.85, 0, 0.905, '#efe0b2', '#b5a06c');
      c.fillRect(0, 0.85, w, 0.052);
      line(c, 'rgba(90,72,36,.4)', 0.002, () => { c.moveTo(0, 0.873); c.lineTo(w, 0.877); });
      c.fillStyle = ramp(c, 0, 0.95, 0, 1, '#dccb96', '#a08b58');
      c.fillRect(0, 0.95, w, 0.05);
    },
    front() {},
    alive(c, w, t) {
      for (let i = 0; i < 3; i++) {
        const span = w + 0.8;
        const x = ((t * 0.008 * (1 + i * 0.4) + i * 0.62) % span) - 0.4;
        const y = 0.1 + i * 0.07;
        c.globalAlpha = 0.6;
        for (const [dx, dy, s] of [[0, 0, 0.06], [0.07, -0.02, 0.07], [0.15, 0, 0.055], [0.07, 0.015, 0.09]]) oval(c, x + dx, y + dy, s, s * 0.45, '#fff');
      }
      c.globalAlpha = 1;
    },
    aliveBehind: true,
  };

  const pond = {
    id: 'pond', name: 'Fish pond',
    layout(w) {
      const u = unit(w);
      const covers = [
        { x: 0.14 * w, y: 0.8, r: 0.21 * u }, { x: 0.88 * w, y: 0.24, r: 0.2 * u },
        { x: 0.84 * w, y: 0.9, r: 0.19 * u },
      ];
      const place = { zone: { x0: 0.1 * w, y0: 0.13, x1: 0.9 * w, y1: 0.87 }, covers };
      return { u, covers, prey: Array.from({ length: w > 1.1 ? 4 : 3 }, (_, i) => ({ kind: 'fish', size: [0.27, 0.22, 0.24, 0.18][i] * u, place })) };
    },
    back(c, w) {
      const r = makeRng(31);
      const g = c.createRadialGradient(w * 0.42, 0.4, 0.05, w * 0.5, 0.5, Math.max(w, 1) * 0.75);
      g.addColorStop(0, '#2f7cc4');
      g.addColorStop(0.55, '#195298');
      g.addColorStop(1, '#0b2a5e');
      c.fillStyle = g;
      c.fillRect(0, 0, w, 1);
      for (let i = 0; i < 90 * w; i++) { // pebbles, soft and deep
        const s = r.range(0.012, 0.045);
        const x = r() * w;
        const y = r();
        oval(c, x + 0.004, y + 0.006, s, s * 0.75, 'rgba(5,24,60,.16)');
        oval(c, x, y, s, s * 0.72, r.pick(['rgba(120,170,220,.10)', 'rgba(20,60,120,.18)', 'rgba(170,200,230,.08)']));
      }
    },
    front(c, w, L) {
      const r = makeRng(32);
      const pad = (x, y, s, a) => {
        const disc = (dx, dy, k) => {
          c.moveTo(x + dx, y + dy);
          c.arc(x + dx, y + dy, s * k, a + 0.22, a + TAU - 0.22);
          c.closePath();
        };
        shape(c, 'rgba(3,18,48,.35)', () => disc(0.014, 0.024, 1));
        shape(c, '#6d8130', () => disc(0, 0, 1));
        shape(c, ramp(c, x - s, y - s, x + s, y + s, '#d3d26a', '#97a43f'), () => disc(-0.002, -0.004, 0.965));
        for (let i = 0; i < 11; i++) {
          const b = a + 0.45 + (i * (TAU - 0.9)) / 10;
          line(c, 'rgba(240,240,170,.5)', 0.0028, () => { c.moveTo(x, y); c.lineTo(x + Math.cos(b) * s * 0.88, y + Math.sin(b) * s * 0.88); });
        }
      };
      L.covers.forEach((v, i) => {
        pad(v.x, v.y, v.r, r.range(0, TAU));
        const a = [-0.8, 2.6, 3.7][i];
        pad(v.x + Math.cos(a) * v.r * 1.15, v.y + Math.sin(a) * v.r * 1.05, v.r * 0.55, r.range(0, TAU));
      });
      const f = L.covers[0]; // one water lily
      const fx = f.x - f.r * 0.25;
      const fy = f.y - f.r * 0.2;
      const s = f.r * 0.55;
      for (const [n, k, col] of [[9, 1, '#e4ecfb'], [8, 0.74, '#f6f9ff'], [6, 0.48, '#fff']]) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + k;
          oval(c, fx + Math.cos(a) * s * k * 0.5, fy + Math.sin(a) * s * k * 0.5, s * k * 0.5, s * 0.17, col, a);
        }
      }
      oval(c, fx, fy, s * 0.2, s * 0.2, '#ffcf33');
    },
    alive(c, w, t) { // slow bands of light through the water
      c.globalAlpha = 0.1;
      for (let i = 0; i < 9; i++) {
        const y = (i + 0.5) / 9;
        line(c, '#d5ecff', 0.007, () => {
          for (let x = 0; x <= w + 0.06; x += 0.06) {
            c.lineTo(x, y + Math.sin(x * 4 + t * 0.5 + i * 1.7) * 0.03 + Math.sin(x * 9 - t * 0.35 + i) * 0.014);
          }
        });
      }
      c.globalAlpha = 1;
    },
    aliveBehind: true,
  };

  const dusk = {
    id: 'dusk', name: 'Moths at dusk',
    layout(w) {
      const u = unit(w);
      const air = {
        zone: { x0: 0.1 * w, y0: 0.14, x1: 0.9 * w, y1: 0.6 },
        covers: [{ x: -0.16, y: 0.4, r: 0.1 }, { x: w + 0.16, y: 0.3, r: 0.1 }],
      };
      const covers = [{ x: 0.07 * w, y: 0.84, r: 0.17 * u }, { x: 0.94 * w, y: 0.84, r: 0.17 * u }];
      const log = { zone: { x0: 0.12 * w, y0: 0.79, x1: 0.88 * w, y1: 0.89 }, covers };
      const prey = Array.from({ length: w > 1.1 ? 3 : 2 }, (_, i) => ({ kind: 'moth', size: (0.19 - i * 0.02) * u, place: air }));
      for (let i = 0; i < 2; i++) prey.push({ kind: 'beetle', size: (0.15 - i * 0.025) * u, place: log });
      return { u, covers, prey };
    },
    back(c, w) {
      const r = makeRng(41);
      c.fillStyle = ramp(c, 0, 0, 0, 0.8, '#0c1c44', '#22418a', '#6f8fc9');
      c.fillRect(0, 0, w, 1);
      for (let i = 0; i < 60 * w; i++) { c.globalAlpha = r.range(0.2, 0.7); oval(c, r() * w, r() * 0.5, 0.0017, 0.0017, '#fff'); }
      c.globalAlpha = 1;
      const mx = 0.78 * w;
      glow(c, mx, 0.2, 0.36, 'rgba(255,246,205,.42)', 'rgba(255,246,205,0)');
      oval(c, mx, 0.2, 0.07, 0.07, '#fff6d4');
      oval(c, mx - 0.02, 0.185, 0.014, 0.012, 'rgba(214,199,150,.5)');
      oval(c, mx + 0.022, 0.215, 0.02, 0.016, 'rgba(214,199,150,.4)');
      for (const [y, col, h] of [[0.66, '#4a69a8', 0.05], [0.72, '#2b478a', 0.035]]) {
        shape(c, col, () => {
          c.moveTo(0, 1);
          for (let x = 0; x <= w + 0.04; x += 0.04) c.lineTo(x, y + Math.sin(x * 2.6 + y * 30) * h + Math.sin(x * 23) * 0.007);
          c.lineTo(w + 0.04, 1);
        });
      }
      for (let i = 0; i < 95 * w; i++) { // meadow grass
        const x = r() * w;
        const h = r.range(0.08, 0.3) * (r() < 0.2 ? 1.3 : 0.8);
        const b = r.range(-0.06, 0.06);
        line(c, r.pick(['#142a5c', '#1b356d', '#10224c']), r.range(0.003, 0.007), () => {
          c.moveTo(x, 0.82); c.quadraticCurveTo(x, 0.82 - h * 0.6, x + b, 0.82 - h);
        });
      }
      // fallen log: pale, so the dark beetles stand out
      c.fillStyle = ramp(c, 0, 0.74, 0, 1, '#f0dba2', '#d3b26c', '#7f6230');
      c.fillRect(0, 0.745, w, 0.255);
      for (let i = 0; i < 46; i++) {
        const y = 0.75 + r() * 0.24;
        const x = r.range(-0.2, 1) * w;
        const l = r.range(0.1, 0.5);
        line(c, `rgba(98,70,26,${r.range(0.12, 0.35)})`, r.range(0.0015, 0.004), () => {
          c.moveTo(x, y); c.bezierCurveTo(x + l * 0.3, y + 0.008, x + l * 0.6, y - 0.008, x + l, y);
        });
      }
      for (const [k, y] of [[0.36, 0.85], [0.67, 0.93]]) {
        for (let j = 3; j > 0; j--) oval(c, k * w, y, 0.014 * j, 0.007 * j, j % 2 ? 'rgba(98,70,26,.35)' : '#cfae69');
      }
    },
    front(c, w, L) {
      const r = makeRng(42);
      L.covers.forEach((v, n) => {
        const dir = n ? -1 : 1;
        for (let i = 0; i < 13; i++) {
          const a = -Math.PI / 2 + r.range(-0.5, 1.75) * dir;
          const l = v.r * r.range(1, 1.5);
          c.save();
          c.translate(v.x - dir * v.r * 0.35 + r.range(-0.03, 0.03), 0.97);
          c.rotate(a);
          shape(c, ramp(c, 0, 0, l, 0, '#0f2553', r.pick(['#3b62ad', '#2c5098', '#4a73bd'])), () => {
            c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, -l * 0.27, l, 0); c.quadraticCurveTo(l * 0.45, l * 0.27, 0, 0);
          });
          line(c, 'rgba(160,190,240,.35)', 0.0025, () => { c.moveTo(l * 0.08, 0); c.lineTo(l * 0.92, 0); });
          c.restore();
        }
      });
    },
    alive(c, w, t) { // fireflies: slow swells, never a flash
      for (let i = 0; i < 7; i++) {
        const x = w * (0.1 + ((i * 0.37) % 0.8)) + Math.sin(t * 0.23 + i * 2.1) * 0.08;
        const y = 0.55 + Math.sin(t * 0.31 + i * 1.3) * 0.08;
        c.globalAlpha = 0.25 + 0.25 * Math.sin(t * 0.9 + i * 1.9);
        glow(c, x, y, 0.028, 'rgba(255,240,140,1)', 'rgba(255,240,140,0)');
      }
      c.globalAlpha = 1;
    },
    aliveBehind: true,
  };

  const stringToy = {
    id: 'string', name: 'String toy',
    layout(w, zoom = 1) {
      const u = unit(w);
      const size = 0.135 * u;
      const out = size * zoom * 7.2; // far enough off screen to take the whole string
      const place = {
        zone: { x0: 0.16 * w, y0: 0.17, x1: 0.84 * w, y1: 0.83 },
        covers: [{ x: -out, y: 0.7, r: 0.1 }, { x: w + out, y: 0.34, r: 0.1 }],
      };
      return { u, prey: [{ kind: 'string', size, place }] };
    },
    back(c, w) { // looking straight down at a rug
      const r = makeRng(51);
      c.fillStyle = '#e6cf95';
      c.fillRect(0, 0, w, 1);
      for (let y = 0; y < 1; y += 0.125) {
        c.fillStyle = `rgba(150,108,40,${r.range(0.03, 0.16)})`;
        c.fillRect(0, y, w, 0.125);
        line(c, 'rgba(96,66,22,.5)', 0.003, () => { c.moveTo(0, y); c.lineTo(w, y); });
      }
      const m = 0.055;
      const fringe = (y, d) => line(c, '#f7ecca', 0.005, () => {
        for (let x = m + 0.012; x < w - m; x += 0.016) { c.moveTo(x, y); c.lineTo(x + r.range(-0.004, 0.004), y + d * r.range(0.024, 0.034)); }
      });
      c.fillStyle = 'rgba(60,38,8,.28)';
      c.fillRect(m + 0.008, m + 0.012, w - m * 2, 1 - m * 2);
      fringe(m, -1);
      fringe(1 - m, 1);
      c.fillStyle = ramp(c, 0, 0, w, 1, '#2a5fae', '#1f4c94', '#183d7c');
      c.fillRect(m, m, w - m * 2, 1 - m * 2);
      for (const [d, col, lw] of [[0.022, '#13315f', 0.014], [0.046, '#5b8bd0', 0.006]]) {
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.strokeRect(m + d, m + d, w - (m + d) * 2, 1 - (m + d) * 2);
      }
      // quiet pattern, kept low in contrast so the string stands out
      const cols = Math.round((w - 0.3) / 0.27);
      const gap = (w - 0.3) / cols;
      for (let i = 0; i <= cols; i++) {
        for (let j = 0; j <= 3; j++) {
          const x = 0.15 + i * gap;
          const y = 0.17 + j * 0.22;
          c.strokeStyle = 'rgba(120,165,225,.2)';
          c.lineWidth = 0.006;
          for (const k of [0.07, 0.04]) { c.beginPath(); c.moveTo(x, y - k); c.lineTo(x + k, y); c.lineTo(x, y + k); c.lineTo(x - k, y); c.closePath(); c.stroke(); }
        }
      }
      line(c, 'rgba(8,24,60,.10)', 0.0016, () => { for (let y = m; y < 1 - m; y += 0.006) { c.moveTo(m, y); c.lineTo(w - m, y); } });
    },
    front(c, w, L) { // cushions at the edges: the string slips in and out from under them
      const { u } = L;
      const cushion = (x, y, a, base, light, trim) => {
        const s = 0.17 * u;
        const pad = () => {
          c.moveTo(-s, -s * 0.92);
          c.quadraticCurveTo(0, -s * 0.76, s, -s * 0.92);
          c.quadraticCurveTo(s * 0.84, 0, s, s * 0.92);
          c.quadraticCurveTo(0, s * 0.76, -s, s * 0.92);
          c.quadraticCurveTo(-s * 0.84, 0, -s, -s * 0.92);
        };
        c.save();
        c.translate(x + 0.014, y + 0.024); c.rotate(a);
        shape(c, 'rgba(4,14,40,.38)', pad);
        c.restore();
        c.save();
        c.translate(x, y); c.rotate(a);
        shape(c, ramp(c, -s, -s, s, s, light, base), pad);
        line(c, trim, 0.007, pad);
        for (const t of [-0.45, 0, 0.45]) line(c, trim, 0.009, () => { c.moveTo(-s * 0.86, t * s); c.lineTo(s * 0.86, t * s); });
        c.restore();
      };
      cushion(0.01, 0.69, 0.16, '#e0aa2e', '#ffe27a', '#fff3c0');
      cushion(w - 0.01, 0.35, -0.2, '#e0aa2e', '#ffe27a', '#fff3c0');
    },
    alive() {},
  };

  function blanket(c, p, s) {
    const wiggle = Math.sin(p.clock * (p.state === 'caught' ? 26 : 6));
    const spacing = p.fabric || 0.18;
    const r = s * (1 + wiggle * 0.025);
    const length = s * (0.98 + 0.48 * Math.sin(p.clock * 2));
    const dir = Math.sign(p.look || 1);
    line(c, '#343553', s * 0.045, () => {
      c.moveTo(-0.2 * s * dir, 0.13 * s);
      c.bezierCurveTo(-0.7 * s * dir, 0.1 * s, -0.84 * s * dir, 0.45 * s,
        -length * dir, (0.15 + wiggle * 0.09) * s);
    });
    c.save();
    c.scale(r, r * 0.75);
    const shade = c.createRadialGradient(-0.15, -0.29, 0.03, 0, 0, 1.04);
    shade.addColorStop(0, '#fff5c8');
    shade.addColorStop(0.32, '#ffdc77');
    shade.addColorStop(0.61, '#a85420cf');
    shade.addColorStop(1, '#a8542000');
    oval(c, 0, 0, 1.05, 1.05, shade);
    c.restore();
    // Continue the quilt's world-space seams over the crest of the moving fold.
    for (const d of [-1, 1]) {
      const center = p.x - d * p.y;
      const offset = Math.round(center / spacing) * spacing - center;
      for (let i = -4; i <= 4; i++) {
        const base = offset + i * spacing;
        if (Math.abs(base) > 1.45 * r) continue;
        line(c, '#fff5c987', 0.006, () => {
          for (let j = -16; j <= 16; j++) {
            const y = j * r / 16;
            const x = base + d * y;
            const lift = r * 0.24 * Math.max(0, 1 - (x*x + y*y) / (r*r)) ** 2;
            if (!lift) c.moveTo(x, y);
            else c.lineTo(x, y - lift);
          }
        });
      }
    }
  }

  function feather(c, p, s) {
    const swing = Math.sin(p.clock * 5) * 0.17 - Math.cos(p.heading) * p.speed * 0.65;
    line(c, '#cad8ed', 0.003, () => {
      c.moveTo(-swing * s, -1.4);
      c.quadraticCurveTo(swing * s, -0.3, 0, -0.32 * s);
    });
    c.scale(s, s);
    c.rotate(swing + (p.state === 'caught' ? Math.sin(p.age * 29) * 0.2 : 0));
    c.translate(0, -0.34);
    for (const angle of [-0.64, 0.53, 0]) {
      c.save();
      c.rotate(angle);
      if (angle) c.scale(0.75, 0.75);
      shape(c, ramp(c, 0, 0, 0, 1, '#fff8cb', angle ? '#73b4ee' : '#ffca3b', angle ? '#3872bc' : '#da6c28'), () => {
        c.moveTo(0, 0); c.bezierCurveTo(-0.28, 0.25, -0.2, 0.7, 0.1, 1);
        c.bezierCurveTo(0.24, 0.63, 0.21, 0.26, 0, 0);
      });
      line(c, '#fff4c8', 0.014, () => {
        c.moveTo(0, 0); c.quadraticCurveTo(-0.04, 0.46, 0.1, 0.99);
        for (let i = 1; i <= 8; i++) {
          const y = i * 0.09, x = 0.1 * y * y;
          for (const side of [-1, 1]) { c.moveTo(x, y); c.lineTo(x + side * 0.14, y + 0.1); }
        }
      });
      c.restore();
    }
    oval(c, 0, 0, 0.1, 0.1, '#fff4cd');
  }

  function ball(c, p, s) {
    c.scale(s, s);
    oval(c, 0.08, 0.24, 0.51, 0.36, '#49240655');
    const paint = c.createRadialGradient(-0.16, -0.24, 0.04, 0, 0, 0.52);
    paint.addColorStop(0, '#699af8'); paint.addColorStop(1, '#091a56');
    oval(c, 0, 0, 0.5, 0.5, paint);
    c.save();
    c.rotate(p.phase + (p.state === 'caught' ? Math.sin(p.age * 23) * 0.09 : 0));
    line(c, '#fff5bb', 0.085, () => {
      c.moveTo(-0.44, -0.11); c.bezierCurveTo(-0.05, 0.56, 0.02, -0.54, 0.44, 0.12);
    });
    c.restore();
    oval(c, -0.18, -0.26, 0.12, 0.06, '#ffffffac', -0.54);
  }

  function leaf(c, x, y, a, s, color) {
    c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
    shape(c, color, () => {
      c.moveTo(-1, 0); c.quadraticCurveTo(0, -1.05, 1, 0);
      c.quadraticCurveTo(0, 1.05, -1, 0);
    });
    line(c, '#59371670', 0.035, () => {
      c.moveTo(-1.25, 0); c.lineTo(0.92, 0);
      for (const dx of [-0.55, -0.25, 0.05, 0.35]) {
        for (const side of [-1, 1]) { c.moveTo(dx, 0); c.lineTo(dx + 0.25, side * 0.32); }
      }
    });
    c.restore();
  }

  function toyScene(id, name, kind, scale, colors) {
    return {
      id, name,
      layout(w, zoom = 1) {
        const u = unit(w), size = scale * u;
        const zone = { x0: 0.14 * w, x1: 0.86 * w, y0: 0.16, y1: 0.84 };
        const covers = [{ x: -size * 0.5, y: 0.32, r: size * 2 }, { x: w + size * 0.5, y: 0.66, r: size * 2 }];
        if (id === 'holes') {
          covers.length = 0;
          for (const [x, y] of [[0.19, 0.25], [0.78, 0.35], [0.38, 0.76], [0.82, 0.8]]) {
            covers.push({ x: x * w, y, r: size * 0.75 });
          }
        }
        if (id === 'ball') {
          const d = size * zoom * 0.55;
          Object.assign(zone, { x0: d, x1: w - d, y0: d, y1: 1 - d });
          covers[0].x = d; covers[1].x = w - d;
        }
        const r = makeRng(84);
        const leaves = id === 'leaves' ? Array.from({ length: 56 }, () => ({
          x: r() * w, y: r(), a: r() * TAU, s: r.range(0.06, 0.15) * u,
          color: r.pick(['#f6bf47', '#c46027', '#ffe38c', '#b28428']),
        })) : [];
        return { u, covers, leaves, prey: [{ kind, size, place: { zone, covers }, skin: id === 'blanket' ? blanket : null }] };
      },
      back(c, w, L) {
        c.fillStyle = ramp(c, 0, 0, 0, 1, ...colors);
        c.fillRect(0, 0, w, 1);
        if (id === 'blanket') {
          for (let x = -1; x < w + 1; x += 0.18 * L.u) {
            for (const d of [-1, 1]) line(c, '#fffae247', 0.007, () => {
              c.moveTo(x, 0); c.lineTo(x + d, 1);
            });
          }
        }
        if (id === 'holes') for (const h of L.covers) {
          oval(c, h.x, h.y + 0.012, h.r, h.r * 0.6, '#ffeda2');
          oval(c, h.x, h.y, h.r, h.r * 0.6, '#91542d');
          oval(c, h.x, h.y + 0.009, h.r * 0.93, h.r * 0.5, '#152340');
        }
        if (id === 'bug' || id === 'ball') {
          const r = makeRng(23);
          for (let i = 0; i < 950; i++) oval(c, r() * w, r(), r.range(0.003, 0.023), 0.0015, '#8a482220');
          for (let y = 0.08; y < 1; y += 0.21) line(c, '#74421b40', 0.003, () => {
            c.moveTo(0, y); c.lineTo(w, y);
          });
        }
        for (const l of L.leaves.slice(0, 36)) leaf(c, l.x, l.y, l.a, l.s, l.color);
      },
      front() {},
      alive(c, w, t, L, prey) {
        if (id !== 'leaves') return;
        const p = prey[0];
        for (const l of L.leaves.slice(36)) {
          const near = p.state === 'hidden' ? 0 : clamp(1 - Math.hypot(p.x - l.x, p.y - l.y) / (l.s * 2), 0, 1);
          leaf(c, l.x, l.y - near * 0.03, l.a + near * Math.sin(t * 16) * 0.48, l.s, l.color);
        }
      },
    };
  }

  const toys = [
    toyScene('simple', 'Plain mouse', 'mouse', 0.2, ['#ffeaa4', '#ffeaa4']),
    toyScene('blanket', 'Under a quilt', 'mouse', 0.21, ['#ffdf84', '#dc913f']),
    toyScene('holes', 'Mouse holes', 'mouse', 0.18, ['#ffe595', '#d99149']),
    toyScene('feather', 'Feather wand', 'feather', 0.24, ['#132759', '#26528b']),
    toyScene('bug', 'Scurrying bug', 'beetle', 0.17, ['#ffedba', '#dda857']),
    toyScene('leaves', 'Rustling leaves', 'mouse', 0.19, ['#965629', '#593526']),
    toyScene('ball', 'Rolling ball', 'ball', 0.17, ['#ffedb2', '#e6af57']),
  ];

  /* Short-lived marks: water ripples, kicked-up dust, and a soft ring for a catch. */
  function effect(c, f) {
    const k = f.age / f.life;
    c.globalAlpha = (1 - k) * 0.7;
    if (f.type === 'ripple') {
      for (const d of [0, 0.35]) {
        const q = k - d * 0.4;
        if (q <= 0) continue;
        c.beginPath();
        c.arc(f.x, f.y, 0.02 + q * f.size, 0, TAU);
        c.strokeStyle = '#e3f2ff';
        c.lineWidth = 0.004;
        c.stroke();
      }
    } else {
      const col = f.type === 'dust' ? '#fff0bd' : f.type === 'feather' ? '#fff' : '#ffe98e';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + f.seed;
        const d = f.size * (1 - (1 - k) * (1 - k));
        oval(c, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * 0.7 + k * k * 0.03, 0.007, 0.0045, col, a + k * 3);
      }
    }
    c.globalAlpha = 1;
  }
  const effectFor = { ball: 'glint', feather: 'feather', mouse: 'dust', beetle: 'dust', bird: 'feather', moth: 'glint', string: 'glint', fish: 'ripple' };

  function drawPrey(c, p, i) {
    if (p.state === 'hidden') return;
    c.save();
    c.translate(p.x, p.y);
    if (p.state === 'caught' && p.vanish) c.globalAlpha = clamp(p.timer / 0.4, 0, 1);
    (p.skin || ANIMALS[p.kind])(c, p, p.size, i);
    c.restore();
  }

  root.CatScenes = { list: [barn, birds, pond, dusk, stringToy, ...toys], drawPrey, effect, effectFor };
})(globalThis);
