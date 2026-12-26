const anchors = [...document.querySelectorAll('[data-detail]')];
const layer = document.querySelector('.detail-layer');
const panel = document.querySelector('#detail-panel');
const paths = [...document.querySelectorAll('.connectors path')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const settings = { enterBand: .15, exitBand: .24, switchBuffer: 48, verticalOffset: -48, curve: .48, followMs: 110 };
let active = null;
let requested = null;
let switching = false;
let frame = 0;
let manual = null;
let dismissed = null;
let panelY = null;
let lastPositionTime = 0;

function anchorRect(anchor) {
  const rects = [...anchor.getClientRects()];
  return rects.reduce((best, rect) => Math.abs(rect.top + rect.height / 2 - innerHeight / 2) < Math.abs(best.top + best.height / 2 - innerHeight / 2) ? rect : best);
}

function position() {
  if (!active) return;
  const bounds = anchorRect(active);
  const style = getComputedStyle(active);
  const outline = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth) / 2;
  const rect = {
    left: bounds.left - outline,
    right: bounds.right + outline,
    top: bounds.top - outline,
    bottom: bounds.bottom + outline,
  };
  const mobile = innerWidth <= 760;
  const x = mobile ? 16 : innerWidth * .67;
  const y = mobile ? innerHeight - panel.offsetHeight - 16 : Math.max(16, Math.min(innerHeight - panel.offsetHeight - 16, rect.top + settings.verticalOffset));
  const now = performance.now();
  const elapsed = Math.min(now - lastPositionTime, 64);
  lastPositionTime = now;
  if (panelY === null || mobile || reducedMotion.matches) {
    panelY = y;
  } else {
    panelY += (y - panelY) * (1 - Math.exp(-elapsed / settings.followMs));
    panelY = Math.max(16, Math.min(innerHeight - panel.offsetHeight - 16, panelY));
    if (Math.abs(y - panelY) < .1) panelY = y;
    else schedule();
  }
  panel.style.left = `${x}px`;
  panel.style.top = `${panelY}px`;
  const end = panel.getBoundingClientRect();
  if (mobile) {
    [rect.left, rect.right].forEach((startX, index) => {
      const endX = index ? end.right : end.left;
      const bend = (end.top - rect.bottom) * settings.curve;
      paths[index].setAttribute('d', `M ${startX} ${rect.bottom} C ${startX} ${rect.bottom + bend}, ${endX} ${end.top - bend}, ${endX} ${end.top}`);
    });
  } else {
    const bend = (end.left - rect.right) * settings.curve;
    [rect.top, rect.bottom].forEach((startY, index) => {
      const endY = index ? end.bottom : end.top;
      paths[index].setAttribute('d', `M ${rect.right} ${startY} C ${rect.right + bend} ${startY}, ${end.left - bend} ${endY}, ${end.left} ${endY}`);
    });
  }
}

function switchTo(next) {
  requested = next;
  if (switching || next === active) return;
  switching = true;
  layer.classList.remove('visible');
  layer.setAttribute('aria-hidden', 'true');
  panel.inert = true;
  const delay = active && !reducedMotion.matches ? 180 : 0;
  setTimeout(() => {
    active?.classList.remove('active');
    if (active?.matches('button')) active.setAttribute('aria-expanded', 'false');
    active = requested;
    panelY = null;
    if (active) {
      panel.replaceChildren(document.getElementById(active.dataset.detail).content.cloneNode(true));
      active.classList.add('active');
      if (active.matches('button')) active.setAttribute('aria-expanded', 'true');
      position();
      layer.classList.add('visible');
      layer.setAttribute('aria-hidden', 'false');
      panel.inert = false;
    }
    switching = false;
    schedule();
  }, delay);
}

function update() {
  frame = 0;
  const center = innerHeight / 2;
  const distances = anchors.map(anchor => {
    const rect = anchorRect(anchor);
    return { anchor, distance: Math.abs(rect.top + rect.height / 2 - center) };
  });
  if (dismissed && distances.find(item => item.anchor === dismissed).distance > innerHeight * settings.exitBand) dismissed = null;
  const current = distances.find(item => item.anchor === active);
  const nearest = distances.filter(item => item.anchor !== dismissed && item.distance < innerHeight * settings.enterBand).sort((a, b) => a.distance - b.distance)[0];
  let next = nearest?.anchor ?? null;
  if (current && current.anchor !== dismissed && current.distance < innerHeight * settings.exitBand && (!nearest || current.distance < nearest.distance + settings.switchBuffer)) next = active;
  if (manual) next = manual;
  if (active && (panel.matches(':hover') || panel.contains(document.activeElement))) next = active;
  switchTo(next);
  position();
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(update);
}

anchors.forEach(anchor => {
  const reveal = () => { manual = anchor; dismissed = null; schedule(); };
  anchor.addEventListener('click', reveal);
  anchor.addEventListener('focus', reveal);
  anchor.addEventListener('keydown', event => {
    if (!anchor.matches('button') && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); reveal(); }
  });
  anchor.addEventListener('blur', () => { manual = null; schedule(); });
});
addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (panel.contains(document.activeElement)) active?.focus({ preventScroll: true });
    dismissed = active;
    manual = null;
    switchTo(null);
  }
});
addEventListener('scroll', () => { manual = null; schedule(); }, { passive: true });
addEventListener('resize', schedule);
panel.addEventListener('mouseleave', schedule);
panel.addEventListener('focusout', schedule);
const observer = new ResizeObserver(schedule);
observer.observe(document.body);
observer.observe(panel);
document.fonts.ready.then(schedule);
schedule();
