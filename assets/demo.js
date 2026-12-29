// The hero demo: the alarm only stops once the three signals stay on together.
const demo = document.querySelector(".demo");
const status = demo.querySelector(".status");
const arc = demo.querySelector(".arc");
const clock = demo.querySelector(".clock");
const replay = demo.querySelector(".replay");
const signals = [...demo.querySelectorAll(".signal")];
const HOLD_MS = 5000;
let frame = 0;

const say = (text) => { if (status.textContent !== text) status.textContent = text; };
const isOn = (b) => b.getAttribute("aria-pressed") === "true";

function draw(part) {
  arc.classList.toggle("on", part > 0);
  arc.style.strokeDasharray = `${part * 100} 100`;
}

function update() {
  cancelAnimationFrame(frame);
  draw(0);
  const left = signals.filter((b) => !isOn(b)).length;
  if (left === signals.length) return say(demo.dataset.ring);
  if (left > 0) return say(demo.dataset.more.replace("{n}", left));
  say(demo.dataset.hold);
  const start = performance.now();
  const tick = (now) => {
    const part = Math.min(1, Math.max(0, now - start) / HOLD_MS);
    draw(part);
    if (part < 1) frame = requestAnimationFrame(tick);
    else finish();
  };
  frame = requestAnimationFrame(tick);
}

function finish() {
  demo.classList.replace("ringing", "done");
  clock.textContent = "06:46";
  say(demo.dataset.done);
  replay.hidden = false;
  replay.focus({ preventScroll: true });
}

signals.forEach((b) => b.addEventListener("click", () => {
  b.setAttribute("aria-pressed", String(!isOn(b)));
  update();
}));
replay.addEventListener("click", () => {
  demo.classList.replace("done", "ringing");
  clock.textContent = "06:45";
  replay.hidden = true;
  signals.forEach((b) => b.setAttribute("aria-pressed", "false"));
  update();
  signals[0].focus({ preventScroll: true });
});
update();
