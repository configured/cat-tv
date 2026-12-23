/* Loop, session, paw input and human controls. */
(function (root) {
  'use strict';
  const { makeRng, Prey, planSession, energyAt, clamp } = root.CatMotion;
  const { list: SCENES, drawPrey, effect, effectFor } = root.CatScenes;
  const { Sound } = root.CatSound;

  const FADE = 1.4; // seconds each side of a scene change
  const HOLD = 2; // seconds to hold a corner for the controls
  const CORNER = 72; // px
  const MAX_PIXELS = 2.6e6; // plenty for cats, and keeps TVs smooth
  const KEY = 'cat-tv';

  const $ = (id) => document.getElementById(id);
  const canvas = $('stage');
  const g = canvas.getContext('2d', { alpha: false });
  const byId = (id) => SCENES.find((s) => s.id === id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const { Paws, Round, ranking } = root.CatPlay;
  const lengths = { hunt: [2, 5, 10], watch: [10, 20, 40] };
  const ids = SCENES.map(s => s.id);
  const settings = {
    scenes: ids.slice(), style: 'hunt', hunt: 5, watch: 10, volume: 25,
    speed: 100, size: 100, music: false, paws: true, adaptive: true,
    guide: false, track: false, profile: '1',
  };
  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  const saved = read(KEY, {});
  if (Array.isArray(saved.scenes) && saved.scenes.some(byId)) {
    settings.scenes = ids.filter(id => saved.scenes.includes(id));
  }
  if (saved.style === 'watch' || (!saved.style && saved.minutes)) settings.style = 'watch';
  if (lengths.watch.includes(saved.minutes)) settings.watch = saved.minutes;
  for (const k of ['watch', 'hunt']) if (lengths[k].includes(saved[k])) settings[k] = saved[k];
  for (const [k, value] of Object.entries(settings)) {
    if (typeof value === 'boolean' && typeof saved[k] === 'boolean') settings[k] = saved[k];
  }
  for (const k of ['volume', 'speed', 'size']) {
    if (Number.isFinite(saved[k])) settings[k] = clamp(saved[k], +$(k).min, +$(k).max);
  }
  if (/^(?:[1-9]|10)$/.test(saved.profile)) settings.profile = String(saved.profile);
  const save = () => write(KEY, settings);
  const historyKey = () => KEY + '-history-' + settings.profile;
  function history() {
    const entries = read(historyKey(), []);
    return Array.isArray(entries) ? entries.filter(e => e?.rows).slice(0, 30) : [];
  }
  /* Anonymous play counts. gtag exists only on the public site (see index.html). */
  const report = (name, params) => root.gtag?.('event', name, params);
  const contacts = new Paws(record);
  const arrows = new Set();
  let guide = null;
  let lastEntry = null;

  let mode = 'menu'; // menu | play | paused | end
  let W = 1.6;
  let H = 900;
  let stage = null;
  let effects = [];
  let session = null;
  let sound = null;
  let clock = 0;
  let hold = null;
  let lock = null;
  let rng = makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0);

  /* ---------- scene set-up ---------- */
  function layer(paint) {
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    const x = c.getContext('2d');
    x.setTransform(H, 0, 0, H, 0, 0);
    paint(x);
    return c;
  }

  function build(def) {
    const L = def.layout(W, settings.size / 100);
    const specs = settings.style === 'hunt' ? L.prey.slice(0, 2) : L.prey;
    const prey = specs.map(s => {
      const p = new Prey(s.kind, s.place, rng, s.size * settings.size / 100);
      if (def.id === 'bug') p.k = { ...p.k, dash: 0.72, creep: 0.13, turn: 6, hidden: [0.7, 2] };
      p.baseSize = s.size;
      p.fabric = L.u * 0.18;
      p.skin = s.skin;
      return p;
    });
    resetInput();
    effects = [];
    stage = { def, L, prey, back: layer((x) => def.back(x, W, L)), front: layer((x) => def.front(x, W, L)) };
  }

  function preview(id) {
    build(byId(id));
    for (let i = 0; i < 420; i++) stage.prey.forEach((p) => p.update(1 / 60, 0.9));
  }

  function resize() {
    const cw = innerWidth;
    const ch = innerHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (cw * ch)));
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    H = canvas.height;
    W = canvas.width / canvas.height;
    if (sound) sound.width = W;
    if (stage) {
      if (mode === 'menu') preview(stage.def.id); else build(stage.def);
      if (mode === 'paused') draw(0); // resizing clears the canvas
    }
  }

  /* ---------- frame ---------- */
  function mark(type, x, y, size) {
    if (effects.length < 24) effects.push({ type, x, y, size, age: 0, life: type === 'ripple' ? 1.6 : 0.8, seed: rng() * 6 });
  }

  function step(dt, energy, audible) {
    clock += dt;
    const round = session?.round;
    const adapt = settings.adaptive && settings.paws && round;
    const quiet = adapt && session.t < round.quietUntil;
    const speed = settings.speed / 100 * (adapt ? round.pace : 1) * (quiet ? 0.25 : 1);
    if (arrows.size && settings.guide && session) {
      const p = stage.prey[0];
      const dx = Number(arrows.has('ArrowRight')) - Number(arrows.has('ArrowLeft'));
      const dy = Number(arrows.has('ArrowDown')) - Number(arrows.has('ArrowUp'));
      guide = { x: clamp(p.x + dx * 0.08, 0, W), y: clamp(p.y + dy * 0.08, 0, 1), until: session.t + 0.4 };
    }
    const active = Math.ceil(stage.prey.length * clamp(energy * 1.5 - 0.1, 0, 1));
    stage.prey.forEach((p, i) => {
      p.resting = i >= active;
      if (!i && settings.guide && guide && session && guide.until > session.t &&
          p.guide(guide.x, guide.y, dt * speed)) return;
      if (p.state === 'guided') p.enter('freeze');
      if (adapt && round.pace > 1 && p.state === 'dash' && !p.flight && !p.veer &&
          p.kind !== 'ball' && rng() < dt * (round.pace - 1) * 3) p.veer = p.age + 0.01;
      for (const e of p.update(p.state === 'caught' ? dt : dt * speed, energy)) {
        if (audible && sound && !quiet) sound.play(e);
        if (e.type === 'dash' && e.kind !== 'moth' && e.kind !== 'string') mark(effectFor[e.kind], e.x, e.y + (e.kind === 'fish' ? 0 : p.size * 0.25), p.size * 0.5);
      }
    });
    if (session && settings.paws) contacts.check(stage.prey);
    effects.forEach((f) => { f.age += dt; });
    effects = effects.filter((f) => f.age < f.life);
  }

  function draw(veil) {
    const { def, prey, back, front, L } = stage;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(back, 0, 0);
    g.setTransform(H, 0, 0, H, 0, 0);
    if (def.aliveBehind) def.alive(g, W, clock);
    prey.map((p, i) => [p, i]).sort((a, b) => a[0].y - b[0].y).forEach(([p, i]) => drawPrey(g, p, i));
    effects.forEach((f) => effect(g, f));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(front, 0, 0);
    g.setTransform(H, 0, 0, H, 0, 0);
    if (!def.aliveBehind) def.alive(g, W, clock, L, prey);
    if (veil > 0) {
      g.fillStyle = `rgba(8,18,40,${Math.min(1, veil)})`;
      g.fillRect(0, 0, W, 1);
    }
  }

  /* One slice of a session. Returns how dark the veil is. */
  function runSession(dt, audible = true, elapsed = dt) {
    const s = session;
    const next = Math.min(s.total, s.t + elapsed);
    for (const part of s.plan) {
      const overlap = Math.min(next, part.end) - Math.max(s.t, part.start);
      if (overlap > 0) s.round.visit(part.scene, overlap);
    }
    s.t = next;
    if (s.t >= s.total) { finish(); return 1; }
    const i = s.plan.findIndex((p) => s.t < p.end);
    if (i !== s.index) {
      s.index = i;
      build(byId(s.plan[i].scene));
      report('scene_play', { scene: s.plan[i].scene, play_mode: settings.style });
      if (sound) {
        sound.setScene(s.plan[i].scene);
        setMusic();
      }
    }
    const part = s.plan[i];
    const left = s.total - s.t;
    const fade = Math.min(FADE, s.total / 20);
    const edge = Math.max(1 - (s.t - part.start) / fade, 1 - (part.end - s.t) / fade, 0);
    const wind = clamp(1 - left / (s.total * 0.1), 0, 1);
    if (sound && wind > 0) sound.setVolume((settings.volume / 100) * (1 - wind * 0.75));
    step(dt, left < 8 ? 0 : energyAt(s.t, s.total), audible);
    if (sound && audible && !(settings.adaptive && settings.paws && s.t < s.round.quietUntil)) sound.tick();
    return Math.max(edge, wind * 0.5);
  }

  let before = 0;
  const stats = { frames: 0, slow: 0, since: 0 };
  function frame(now) {
    requestAnimationFrame(frame);
    const gap = Math.max(0, (now - before) / 1000);
    before = now;
    const dt = Math.min(0.05, gap);
    if (mode === 'paused' || mode === 'end' || !stage) return;
    stats.frames++;
    if (gap > 0.025) stats.slow++;
    if (mode === 'menu') {
      if (!calm.matches) step(dt, 0.85, false);
      draw(0);
      return;
    }
    if (hold && now - hold.at > HOLD * 1000) { hold = null; openControls(); return; }
    const veil = runSession(dt, true, gap);
    if (mode === 'play') draw(veil);
  }

  /* ---------- session control ---------- */
  function setMode(next) {
    mode = next;
    document.body.dataset.mode = next;
    $('panel').inert = !(next === 'menu' || next === 'paused');
    $('go').textContent = next === 'paused' ? 'Resume' : 'Start';
    $('stop').hidden = next !== 'paused';
  }

  async function keepAwake() {
    try { lock = await navigator.wakeLock.request('screen'); } catch { lock = null; }
  }

  function fullscreen() {
    try { document.documentElement.requestFullscreen?.()?.catch(() => {}); } catch { /* optional */ }
  }

  function setMusic() {
    if (sound) sound.setMusic(settings.music && stage.def.id !== 'simple');
  }

  function startSound() {
    try {
      if (!sound) {
        sound = new Sound(new AudioContext(), rng);
        sound.width = W;
      }
      sound.ctx.resume();
      sound.setVolume(settings.volume / 100, undefined, 1.2);
      sound.ambBus.gain.value = settings.style === 'hunt' ? 0.08 : 0.5;
      setMusic();
    } catch (err) {
      console.warn('Cat TV: no sound available', err);
      sound = null;
    }
  }

  function start(minutes = settings[settings.style]) {
    const total = minutes * 60;
    const top = settings.track && settings.adaptive && settings.paws && ranking(history(), settings.scenes)[0];
    const favourite = top && top.tries >= 3 ? top.id : null;
    session = { t: 0, total, plan: planSession(rng, minutes, settings.scenes, favourite), index: -1, round: new Round() };
    report('play_start', { play_mode: settings.style, minutes, scenes_selected: settings.scenes.length });
    runSession(0, false);
    startSound();
    if (sound && sound.scene !== stage.def.id) sound.setScene(stage.def.id);
    play();
    $('hint').classList.add('show');
    setTimeout(() => $('hint').classList.remove('show'), 5000);
  }

  function play() {
    before = performance.now();
    setMode('play');
    hold = null;
    if (sound) sound.ctx.resume();
    fullscreen();
    keepAwake();
  }

  function openControls() {
    if (mode !== 'play') return;
    resetInput();
    setMode('paused');
    $('panel').scrollTop = 0;
    if (sound) sound.ctx.suspend();
    lock?.release().catch(() => {});
    $('go').focus();
  }

  function finish() {
    resetInput();
    report('play_end', {
      play_mode: settings.style,
      seconds_played: Math.round(session.t),
      catches: session.round.catches,
      finished: session.t >= session.total ? 'yes' : 'no',
    });
    showResults(session);
    $('hint').classList.remove('show');
    if (sound) {
      sound.setMusic(false);
      sound.setScene(null);
      sound.setVolume(0);
      const { ctx } = sound;
      setTimeout(() => { if (mode === 'end') ctx.suspend(); }, 5000);
    }
    lock?.release().catch(() => {});
    session = null;
    setMode('end');
    $('end').scrollTop = 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = 'rgb(8,18,40)';
    g.fillRect(0, 0, canvas.width, canvas.height);
  }

  function toMenu() {
    session = null;
    if (sound) { sound.setMusic(false); sound.setScene(null); sound.ctx.suspend(); }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setMode('menu');
    select(settings.scenes, settings.scenes[0]);
    $('panel').scrollTop = 0;
    showHistory();
  }

  /* ---------- paws ---------- */
  function resetInput() {
    contacts.active.clear();
    arrows.clear();
    hold = guide = null;
  }

  function record(result, hit) {
    if (!session) return;
    const caught = result === 'catch';
    const round = session.round;
    round.record(stage.def.id, session.t, caught, settings.adaptive);
    if (caught) {
      report('prey_catch', { scene: stage.def.id, prey: hit.p.kind, play_mode: settings.style });
      // Alternate a complete catch with an escape.
      hit.p.vanish = round.catches % 2 === 1;
      mark(effectFor[hit.p.kind], hit.at.x, hit.at.y, hit.p.size * 0.9);
    }
  }

  function paw(x, y) {
    if (mode !== 'play' || !settings.paws) return null;
    contacts.active.set('tap', { x, y });
    return contacts.move('tap', { x, y }, stage.prey, true);
  }

  const position = e => ({ x: e.clientX / innerWidth * W, y: e.clientY / innerHeight });
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (mode !== 'play') return;
    canvas.setPointerCapture?.(e.pointerId);
    const corner = (e.clientX < CORNER || e.clientX > innerWidth - CORNER) && (e.clientY < CORNER || e.clientY > innerHeight - CORNER);
    if (corner && !hold) {
      hold = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), point: position(e) };
      return;
    }
    if (!settings.paws) return;
    const pt = position(e);
    if (stage.def.id === 'pond') mark('ripple', pt.x, pt.y, 0.12);
    contacts.down(e.pointerId, pt, stage.prey);
  });
  addEventListener('pointerup', e => {
    if (mode !== 'play') return;
    if (hold?.id === e.pointerId) {
      if (settings.paws) contacts.active.set(e.pointerId, hold.point);
      hold = null;
    }
    contacts.move(e.pointerId, position(e), stage.prey, true);
  });
  addEventListener('pointercancel', e => {
    if (hold?.id === e.pointerId) hold = null;
    contacts.active.delete(e.pointerId);
  });
  addEventListener('pointermove', e => {
    if (mode !== 'play') return;
    if (hold?.id === e.pointerId && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 30) {
      if (settings.paws) contacts.active.set(e.pointerId, hold.point);
      hold = null;
    }
    if (settings.guide && e.pointerType === 'mouse' && !e.buttons) {
      guide = { ...position(e), until: session.t + 1 };
    }
    contacts.move(e.pointerId, position(e), stage.prey);
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });

  addEventListener('keydown', e => {
    if (mode === 'play' && settings.guide && e.key.startsWith('Arrow')) {
      e.preventDefault();
      arrows.add(e.key);
    }
    if (e.key !== 'Escape' || e.repeat) return;
    if (mode === 'play') openControls();
    else if (mode === 'paused') play();
  });
  addEventListener('keyup', e => arrows.delete(e.key));
  addEventListener('blur', resetInput);
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) openControls(); // Esc leaves full screen without a key event
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) openControls();
  });
  addEventListener('resize', resize);

  function thumbs() {
    $('scenes').innerHTML = SCENES.map((s) => `
      <label class="${s.id}"><input type="checkbox" id="scene-${s.id}" value="${s.id}"><canvas width="320" height="180"></canvas><span>${s.name}</span></label>`).join('');
    const poses = { barn: [0.95, 0.77, 1.9], birds: [0.45, 0.72, 1.9], pond: [0.8, 0.5, 1.9], dusk: [0.8, 0.4, 2] };
    SCENES.forEach((s) => {
      const input = $(`scene-${s.id}`);
      const c = input.nextElementSibling.getContext('2d');
      const w = c.canvas.width / 180;
      const L = s.layout(w);
      c.setTransform(180, 0, 0, 180, 0, 0);
      s.back(c, w, L);
      if (s.id === 'string') { // let it slither to the middle, then draw it there
        const q = L.prey[0];
        const toy = new Prey('string', q.place, makeRng(3), q.size * 2.6);
        for (let i = 0; i < 6000 && !(toy.state === 'creep' && Math.abs(toy.x - w * 0.62) < 0.1 && toy.nearest(w * 0.35, 0.5).d < 0.25); i++) toy.update(1 / 60, 1);
        drawPrey(c, toy, 0);
        s.front(c, w, L);
        return;
      }
      const [x, y, zoom] = poses[s.id] || [0.88, 0.5, 2.4];
      s.front(c, w, L);
      const p = new Prey(L.prey[0].kind, L.prey[0].place, makeRng(3), L.prey[0].size * zoom);
      Object.assign(p, { state: 'freeze', x, y, face: 1, look: 1, heading: -0.5, clock: 2.2 });
      p.skin = L.prey[0].skin;
      p.fabric = L.u * 0.18;
      if (s.id === 'birds') p.y = 0.85 - p.size * 0.42;
      if (s.id === 'dusk') p.heading = 0.4;
      drawPrey(c, p, 0);
    });
  }

  function select(on, id) {
    settings.scenes = on;
    for (const s of SCENES) $('scene-' + s.id).checked = on.includes(s.id);
    preview(id);
    $('solo').value = on.length === 1 ? id : '';
    $('scene-info').textContent = on.length === 1 ? byId(id).name + ' will play.' :
      on.length + ' selected. Each round picks up to ' + Math.min(on.length, Math.round(settings[settings.style] / 3)) + '.';
  }

  function style() {
    const k = settings.style;
    $(k).checked = true;
    $('mode-info').textContent = k === 'hunt' ? 'One or two targets with quiet surroundings.' : 'Full habitats with ambient sound.';
    $('lengths').innerHTML = lengths[k].map(n =>
      '<label><input type="radio" name="minutes" value="' + n + '"' +
      (settings[k] === n ? ' checked' : '') + '><span>' + n + ' min</span></label>').join('');
    select(settings.scenes, stage?.def.id || settings.scenes[0]);
  }

  function showHistory() {
    const entries = history();
    const lines = ranking(entries, ids).filter(r => r.seconds).map(r =>
      byId(r.id).name + ' · ' + r.catches + '/' + r.tries + ' caught in ' + Math.round(r.seconds) + 's');
    $('history').textContent = lines.length ? ['Scene activity', ...lines, '', 'Recent observations',
      ...entries.slice(0, 5).map(e => new Date(e.date).toLocaleDateString() + ' · ' +
        Object.keys(e.rows).map(id => byId(id)?.name).join(', ') + ' · ' +
        (e.first == null ? 'No touch' : 'First touch ' + Math.round(e.first) + 's') +
        (e.look ? ' · First look ' + e.look + 's' : '') + (e.watching ? ' · Watched ' + e.watching + 's' : '') +
        (e.return && e.return !== 'Unknown' ? ' · Returned ' + e.return : '') +
        (e.behaviour && e.behaviour !== 'Unknown' ? ' · ' + e.behaviour : ''))].join('\n') : 'No sessions saved yet.';
    $('clear').hidden = !entries.length;
  }

  function showResults(s) {
    const { rows, first } = s.round;
    const total = Math.round(s.t);
    const duration = Math.floor(total / 60) + 'm ' + total % 60 + 's';
    $('results').textContent = [duration + ' played · ' + (first == null ? 'No recorded contacts' :
      'First contact at ' + first.toFixed(1) + 's'), ...Object.entries(rows).map(([id, row]) =>
      byId(id).name + ' · ' + row.catches + ' catches · ' + row.tries + ' contacts')].join('\n');
    $('notes').hidden = !settings.track;
    $('notes').open = false;
    $('saved').textContent = '';
    if (!settings.track) return;
    lastEntry = { date: Date.now(), rows, first, style: settings.style };
    for (const id of ['look', 'watching']) {
      $(id).value = '';
      $(id).max = Math.ceil(s.t);
    }
    for (const id of ['return', 'behaviour']) $(id).selectedIndex = 0;
    storeEntry();
  }

  function storeEntry() {
    const entries = history().filter(e => e.date !== lastEntry.date);
    $('saved').textContent = write(historyKey(), [lastEntry, ...entries].slice(0, 30))
      ? 'Saved to Cat ' + settings.profile + ' on this device.' : 'Browser storage unavailable. Session not saved.';
  }

  function wire() {
    thumbs();
    $('solo').innerHTML = '<option disabled value="">Pick one scene…</option>' +
      SCENES.map(s => `<option value="${s.id}">Only ${s.name}</option>`).join('');
    style();
    for (const s of SCENES) {
      const input = $('scene-' + s.id);
      input.addEventListener('change', () => {
        const on = ids.filter(id => $('scene-' + id).checked);
        if (!on.length) { input.checked = true; return; }
        select(on, input.checked ? s.id : on[0]);
        save();
      });
    }
    $('all').onclick = () => { select(ids.slice(), stage.def.id); save(); };
    $('solo').onchange = () => {
      const id = $('solo').value;
      if (byId(id)) { select([id], id); save(); }
    };
    $('lengths').onchange = e => {
      settings[settings.style] = +e.target.value;
      select(settings.scenes, stage.def.id);
      save();
    };
    for (const k of ['hunt', 'watch']) $(k).onchange = () => {
      settings.style = k;
      settings.paws = settings.adaptive = k === 'hunt';
      settings.music = k === 'watch';
      for (const key of ['paws', 'adaptive', 'music']) $(key).checked = settings[key];
      style();
      save();
    };
    for (const k of ['volume', 'speed', 'size']) {
      const input = $(k);
      const display = () => $(k + '-out').textContent = settings[k] ? settings[k] + '%' : 'Off';
      input.value = settings[k];
      display();
      input.oninput = () => {
        settings[k] = +input.value;
        display();
        save();
        if (k === 'volume' && sound) sound.setVolume(settings.volume / 100);
        if (k === 'size') {
          const zoom = settings.size / 100;
          const updated = stage.def.layout(W, zoom);
          stage.prey.forEach((p, i) => {
            p.size = p.baseSize * zoom;
            const next = updated.prey[i].place;
            Object.assign(p.place.zone, next.zone);
            p.place.covers.forEach((v, j) => Object.assign(v, next.covers[j]));
            p.place.perches?.forEach((v, j) => Object.assign(v, next.perches[j]));
            if (p.perch && !p.flight && p.state === 'freeze') p.y = p.perch.y;
            if (p.kind === 'ball') {
              p.x = clamp(p.x, next.zone.x0, next.zone.x1);
              p.y = clamp(p.y, next.zone.y0, next.zone.y1);
            }
          });
          if (mode === 'paused') draw(0);
        }
      };
    }
    for (const k of ['music', 'paws', 'adaptive', 'guide', 'track']) {
      $(k).checked = settings[k];
      $(k).onchange = () => {
        settings[k] = $(k).checked;
        save();
        if (k === 'music' && session) setMusic();
      };
    }
    $('profile').value = settings.profile;
    $('profile').onchange = () => { settings.profile = $('profile').value; save(); showHistory(); };
    $('clear').onclick = () => {
      if (confirm('Clear saved sessions for Cat ' + settings.profile + '?')) {
        if (write(historyKey(), [])) showHistory();
        else $('history').textContent = 'Could not clear browser storage.';
      }
    };
    showHistory();
    for (const id of ['look', 'watching', 'return', 'behaviour']) $(id).oninput = () => {
      if (!$(id).checkValidity()) { $(id).reportValidity(); return; }
      lastEntry[id] = $(id).value;
      storeEntry();
    };
    $('go').addEventListener('click', () => mode === 'paused' ? (startSound(), play()) : start());
    $('stop').addEventListener('click', finish);
    $('again').addEventListener('click', toMenu);
  }

  resize();
  wire();
  setMode('menu');
  requestAnimationFrame(frame);

  /* For testing from the console. */
  root.CatTV = {
    settings, stats, start, paw, openControls,
    get mode() { return mode; },
    get stage() { return stage; },
    get session() { return session; },
    get sound() { return sound; },
    show(id) { if (session) session = null; preview(id); mode = 'menu'; },
    skip(seconds) { for (let t = 0; t < seconds && session; t += 1 / 30) runSession(1 / 30, false); },
  };
})(globalThis);
