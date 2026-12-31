// Small helpers. The page reads and works without them.
for (const command of document.querySelectorAll('[data-copy]')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Copy';
  button.setAttribute('aria-label', 'Copy the command');
  const said = document.createElement('span');
  said.setAttribute('role', 'status');
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command.textContent);
      button.textContent = 'Copied';
      said.textContent = 'Copied';
      setTimeout(() => { button.textContent = 'Copy'; said.textContent = ''; }, 2500);
    } catch {
      getSelection().selectAllChildren(command);
      said.textContent = 'Selected. Press Ctrl+C or ⌘C to copy.';
    }
  });
  command.after(button, said);
}

// After a click the arrow keys should scroll the page again, not change the example.
// Keyboard choices report a click with no position, and keep their focus.
document.querySelector('.tabs').addEventListener('click', e => {
  if (e.target.matches('input') && (e.detail || e.clientX || document.documentElement.dataset.pointer)) e.target.blur();
});
addEventListener('pointerdown', () => { document.documentElement.dataset.pointer = 1; });
addEventListener('keydown', () => { delete document.documentElement.dataset.pointer; });

// The film plays while it's in view. Its own button replaces the browser's controls, which can catch the scroll wheel.
const film = document.querySelector('.film video'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const play = document.createElement('button');
let stopped = still;
const label = () => { play.textContent = film.paused ? 'Play' : 'Pause'; };
play.type = 'button';
film.after(play);
film.addEventListener('play', label);
film.addEventListener('pause', label);
play.addEventListener('click', () => { stopped = !film.paused; if (stopped) film.pause(); else film.play().catch(label); });
new IntersectionObserver(([seen]) => { if (!seen.isIntersecting) film.pause(); else if (!stopped) film.play().catch(label); }, { threshold: .4 }).observe(film);
label();

// One deliberate scroll, one screen. A light touch only nudges the page and it settles back.
// CSS snapping handles touch, keys and the scrollbar. A part taller than the window scrolls inside itself first.
const RESISTANCE = 150; // how far to push, in pixels of wheel movement, before the page moves on
const snaps = matchMedia('(min-width: 62rem) and (min-height: 40rem)'), screens = [...document.querySelectorAll('.screen')];
let push = 0, last = 0, size = 0, coasting = false, moving = 0, settle;
// Only what's inside the screen moves. Moving the screen itself would move the place it snaps to.
function nudge(screen, by) {
  if (still) return;
  for (const part of screen.children) {
    part.style.transition = by ? 'none' : 'translate .28s ease-out';
    part.style.translate = by ? `0 ${by}px` : '';
  }
}
addEventListener('wheel', e => {
  if (!snaps.matches || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY) return;
  const delta = e.deltaY * [1, 40, innerHeight][e.deltaMode], down = delta > 0, amount = Math.abs(delta);
  const here = screens.findLastIndex(s => s.offsetTop <= scrollY + 2), now = screens[here];
  const bottom = now.offsetTop + now.offsetHeight, room = down ? bottom > scrollY + innerHeight + 2 : now.offsetTop < scrollY - 2;
  const quiet = e.timeStamp - last > 160;
  // A trackpad keeps coasting after a flick. Wait for it to stop, or for a clear new push.
  if (quiet || (coasting && amount > size * 1.6 + 6)) { coasting = false; push = 0; }
  last = e.timeStamp; size = amount;
  if (e.timeStamp < moving) return e.preventDefault();
  if (room) { if (now.offsetHeight > innerHeight + 2) { coasting = true; return; } }
  e.preventDefault();
  if (coasting) return;
  const next = screens[here + (down ? 1 : -1)];
  if (!next) return;
  if (push && push > 0 !== down) push = 0;
  push += delta;
  clearTimeout(settle);
  if (Math.abs(push) < RESISTANCE) {
    nudge(now, -Math.sign(push) * 34 * (1 - Math.exp(-Math.abs(push) / 90)));
    settle = setTimeout(() => { push = 0; nudge(now, 0); }, 160);
    return;
  }
  push = 0; coasting = true; moving = e.timeStamp + 600;
  nudge(now, 0);
  scrollTo({ top: down || next.offsetHeight <= innerHeight + 2 ? next.offsetTop : next.offsetTop + next.offsetHeight - innerHeight, behavior: still ? 'auto' : 'smooth' });
}, { passive: false });
