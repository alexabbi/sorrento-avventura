export const ui = () => document.getElementById('ui')!;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

export function overlay(): { root: HTMLDivElement; panel: HTMLDivElement; close: () => void } {
  const root = el('div', 'overlay');
  const panel = el('div', 'panel');
  root.appendChild(panel);
  ui().appendChild(root);
  return { root, panel, close: () => root.remove() };
}

export function button(text: string, cls = '', onClick?: () => void): HTMLButtonElement {
  const b = el('button', `btn ${cls}`, text);
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

let toastEl: HTMLDivElement | null = null;
let toastTimer = 0;
export function toast(html: string, ms = 2600) {
  if (!toastEl) {
    toastEl = el('div', 'toast');
    ui().appendChild(toastEl);
  }
  toastEl.innerHTML = html;
  toastEl.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl && (toastEl.style.opacity = '0'), ms);
}
