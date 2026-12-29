const isOn = (b) => b.getAttribute("aria-pressed") === "true";
const press = (b, on) => b.setAttribute("aria-pressed", String(on));

// --- The app's "Living" ringtone, synthesized here with the same recipe as LivingLoops.kt:
// three 20 s loops at 96 BPM (drums, melody, pad) that stay in time.
const RATE = 22050, FRAMES = 20 * RATE, BEAT = RATE * 60 / 96, TAU = 2 * Math.PI;
const LEVELS = [[1, 1, 1], [0, 1, 1], [0, 0, 1], [0, 0, 1]];

function loop(peak, compose) {
  const buf = new Float32Array(FRAMES);
  compose((beats, seconds, voice) => {
    const start = Math.round(beats * BEAT), len = Math.floor(seconds * RATE);
    for (let i = 0; i < len; i++) buf[(start + i) % FRAMES] += Math.min(1, i / 88) * voice(i / RATE, i);
  });
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  for (let i = 0; i < FRAMES; i++) buf[i] *= peak / max;
  return buf;
}

function hiss(seconds) {
  const n = Float32Array.from({ length: Math.ceil(seconds * RATE) }, () =>
    Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(TAU * Math.random()));
  return (i) => n[Math.max(1, i)] - n[Math.max(1, i) - 1];
}

const drums = () => loop(0.34, (add) => {
  for (let beat = 0; beat < 32; beat++) {
    if (beat % 2 === 0) add(beat, 0.5, (t) => Math.sin(TAU * (45 * t + 3 * (1 - Math.exp(-t / 0.04)))) * Math.exp(-t / 0.22));
    else { const h = hiss(0.3); add(beat, 0.3, (t, i) => 0.35 * h(i) * Math.exp(-t / 0.09) + 0.4 * Math.sin(TAU * 190 * t) * Math.exp(-t / 0.07)); }
    for (const [half, level] of [[0, 0.2], [0.5, 0.3]]) { const h = hiss(0.12); add(beat + half, 0.12, (t, i) => level * h(i) * Math.exp(-t / 0.03)); }
  }
});
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const PHRASE = [76,,72,,69,,72,74,76,,,79,76,,74,,72,,69,,72,,74,76,72,,,,69,,72,,76,,79,,81,,79,76,74,,,76,72,,74,,74,,79,,76,,74,72,69,,,,74,,,,];
const melody = () => loop(0.30, (add) => PHRASE.forEach((note, i) => {
  const w = TAU * hz(note);
  add(i * 0.5, 1.5, (t) => Math.sin(w * t) * Math.exp(-t / 0.45) + 0.35 * Math.sin(2 * w * t) * Math.exp(-t / 0.25) + 0.12 * Math.sin(3 * w * t) * Math.exp(-t / 0.12));
}));
const pad = () => loop(0.26, (add) => [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]].forEach((chord, c) => {
  for (const n of chord) for (const detune of [0.9975, 1.0025]) {
    const w = TAU * hz(n) * detune;
    add(c * 8, 6.2, (t) => (t < 1 ? 0.5 - 0.5 * Math.cos(Math.PI * t) : t < 5 ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (t - 5) / 1.2)) * (Math.sin(w * t) + 0.3 * Math.sin(2 * w * t)));
  }
}));

let audio, buffers, playing = null;
function start(owner, off) {
  stop();
  audio ??= new AudioContext();
  audio.resume();
  buffers ??= [drums, melody, pad].map((make) => {
    const b = audio.createBuffer(1, FRAMES, RATE);
    b.copyToChannel(make(), 0);
    return b;
  });
  const master = audio.createGain();
  master.connect(audio.destination);
  const at = audio.currentTime + 0.05;
  const layers = buffers.map((buffer, i) => {
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = buffer; source.loop = true;
    gain.gain.value = LEVELS[off][i];
    source.connect(gain).connect(master);
    source.start(at);
    return { source, gain };
  });
  playing = { owner, master, layers };
  label();
}
const glide = (param, to, seconds) => {
  const now = audio.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(to, now + seconds);
};
function setLayers(owner, off, volume = 1) {
  if (playing?.owner !== owner) return;
  playing.layers.forEach((l, i) => glide(l.gain.gain, LEVELS[off][i], 2));
  glide(playing.master.gain, volume, volume < 1 ? 4 : 0.5);
}
function stop() {
  if (!playing) return;
  glide(playing.master.gain, 0, 0.4);
  playing.layers.forEach((l) => l.source.stop(audio.currentTime + 0.5));
  playing = null;
  label();
}
function label() {
  for (const [b, owner] of [[sound, "demo"], [listen, "living"]]) b.textContent = playing?.owner === owner ? b.dataset.off : b.dataset.on;
}

// --- The phone: the alarm only stops once the three signals stay on together.
const demo = document.querySelector(".demo");
const [status, arc, clock, replay, sound] = [".status", ".arc", ".clock", ".replay", ".sound"].map((s) => demo.querySelector(s));
const signals = [...demo.querySelectorAll(".signal")];
const HOLD_MS = 5000;
let frame = 0;

const onCount = () => signals.filter(isOn).length;
const say = (text) => { if (status.textContent !== text) status.textContent = text; };
function draw(part) {
  arc.classList.toggle("on", part > 0);
  arc.style.strokeDasharray = `${part * 100} 100`;
}
function update() {
  cancelAnimationFrame(frame);
  draw(0);
  signals.forEach((b) => { const v = b.querySelector("b"); v.textContent = isOn(b) ? v.dataset.yes : v.dataset.no; });
  const on = onCount(), all = on === signals.length;
  setLayers("demo", on, all ? 0.15 : 1);
  say(on === 0 ? demo.dataset.ring : all ? demo.dataset.hold : demo.dataset.more.replace("{n}", signals.length - on));
  if (!all) return;
  const began = performance.now();
  const tick = (now) => {
    const part = Math.min(1, Math.max(0, now - began) / HOLD_MS);
    draw(part);
    if (part < 1) frame = requestAnimationFrame(tick); else finish();
  };
  frame = requestAnimationFrame(tick);
}
function finish() {
  if (playing?.owner === "demo") stop();
  demo.classList.replace("ringing", "done");
  clock.textContent = "06:46";
  say(demo.dataset.done);
  sound.hidden = true;
  replay.hidden = false;
  replay.focus({ preventScroll: true });
}
signals.forEach((b) => b.addEventListener("click", () => { press(b, !isOn(b)); update(); }));
sound.addEventListener("click", () => {
  if (playing?.owner === "demo") return stop();
  start("demo", onCount());
});
replay.addEventListener("click", () => {
  demo.classList.replace("done", "ringing");
  clock.textContent = "06:45";
  replay.hidden = true;
  sound.hidden = false;
  signals.forEach((b) => press(b, false));
  update();
  signals[0].focus({ preventScroll: true });
});

// --- The three layers, drawn and heard.
const living = document.querySelector(".living");
const listen = living.querySelector(".listen");
const pills = [...living.querySelectorAll("[aria-pressed]")];
const offCount = () => pills.filter(isOn).length;
pills.forEach((b) => b.addEventListener("click", () => {
  press(b, !isOn(b));
  living.dataset.off = offCount();
  setLayers("living", offCount());
}));
listen.addEventListener("click", () => {
  if (playing?.owner === "living") return stop();
  start("living", offCount());
});
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
update();
