// Small DOM helpers shared by all views.

/** h('button', { class: 'btn', onclick: fn }, 'Label') */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
}

/** Replace the content of `el`. Like h(), it skips null and false children. */
export function fill(el, ...children) {
  el.replaceChildren();
  append(el, children);
  return el;
}

const ICONS = {
  speaker: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  left: '<polyline points="15 18 9 12 15 6"/>',
  right: '<polyline points="9 18 15 12 9 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  pairs: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  ear: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
};

export function icon(name) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

/** A row of mutually exclusive buttons. options: [[value, label], …] */
export function segmented(label, options, value, onChange) {
  const group = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
  for (const [optionValue, optionLabel] of options) {
    group.append(
      h(
        'button',
        {
          type: 'button',
          class: optionValue === value ? 'on' : '',
          'aria-pressed': String(optionValue === value),
          onclick: () => {
            if (optionValue === value) return;
            value = optionValue;
            for (const button of group.children) {
              const on = button.dataset.value === String(optionValue);
              button.classList.toggle('on', on);
              button.setAttribute('aria-pressed', String(on));
            }
            onChange(optionValue);
          },
          'data-value': String(optionValue),
        },
        optionLabel,
      ),
    );
  }
  return group;
}

/** A thin progress bar: `done` out of `total`. */
export function meter(done, total, label) {
  const bar = h('div', {
    class: 'meter',
    role: 'progressbar',
    'aria-label': label,
    'aria-valuemin': '0',
    'aria-valuemax': String(total),
    'aria-valuenow': String(done),
  });
  const fill = h('span');
  fill.style.width = `${total ? (done / total) * 100 : 0}%`;
  bar.append(fill);
  return bar;
}

/** A short message at the bottom of the screen that goes away by itself. */
export function toast(message, seconds = 8) {
  document.querySelector('.toast')?.remove();
  const box = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(box);
  setTimeout(() => box.remove(), seconds * 1000);
}

export const L1_NAMES = { ja: 'Japanese speakers', zh: 'Chinese speakers' };
export const L1_BADGES = { ja: '日本語', zh: '中文' };

export function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
