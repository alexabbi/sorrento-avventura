import type { Challenge } from '../challenges/types';
import { recordAnswer } from '../challenges/engine';
import { H, key, parseFrac } from '../challenges/frac';
import { button, el, overlay } from './dom';
import { nome } from '../profili';

const praise = () => ['Esatto!', 'Perfetto!', `Grande ${nome()}!`, 'Giusto!', `Bravissima ${nome()}!`];
const ENCOURAGE = ['Quasi!', 'Non proprio…', 'Ci sei vicina!', 'Riproviamo la prossima!'];

interface AskOptions {
  title: string;
  /** secondi a disposizione (facoltativo) */
  seconds?: number;
  /** elemento da mostrare sopra la domanda (es. il boss) */
  header?: HTMLElement;
  /** chiamata appena si risponde, prima della spiegazione */
  onAnswer?: (ok: boolean) => void;
}

/** Mostra una sfida a scelta multipla. Risolve true/false dopo che lei ha letto la spiegazione. */
export function ask(ch: Challenge, opts: AskOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const { panel, close } = overlay();
    if (opts.header) panel.appendChild(opts.header);
    panel.appendChild(el('div', 'q-title', opts.title));
    let timerBar: HTMLDivElement | null = null;
    let timer = 0;
    if (opts.seconds) {
      const t = el('div', 'timer');
      timerBar = el('div');
      timerBar.style.width = '100%';
      t.appendChild(timerBar);
      panel.appendChild(t);
    }
    panel.appendChild(el('div', 'q-prompt', ch.prompt));
    let done = false;
    const verdictOf = (ok: boolean, timeout: boolean, extra = '') => {
      const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
      return `${timeout ? '⏰ Tempo scaduto!' : ok ? `✅ ${pick(praise())}` : `❌ ${pick(ENCOURAGE)}`}${extra}`;
    };
    const conclude = (ok: boolean, verdict: string) => {
      recordAnswer(ch, ok);
      opts.onAnswer?.(ok);
      const exp = el('div', 'q-exp', `<div class="verdict">${verdict}</div>${ch.explanation}`);
      panel.appendChild(exp);
      const next = button('Avanti ▶', '', () => {
        close();
        resolve(ok);
      });
      panel.appendChild(next);
      next.scrollIntoView({ behavior: 'smooth', block: 'end' });
    };

    let finish: (chosen: number | null) => void;
    if (ch.input) {
      // ── risposta scritta col tastierino
      const inp = ch.input;
      const shown = el('div', 'q-typed');
      let typed = '';
      const render = () => {
        const f = parseFrac(typed);
        shown.innerHTML = typed
          ? `${f && typed.includes('/') && !typed.endsWith('/') ? H(f) : `<span>${typed}</span>`}<span class="unit">${inp.unit}</span>`
          : `<span class="ph">scrivi la risposta${inp.answer.includes('/') ? ' (usa / per la frazione)' : ''}</span>`;
      };
      render();
      panel.appendChild(shown);
      const pad = el('div', 'keypad');
      const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '/', '0', '⌫'];
      for (const k of keys) {
        const b = el('button', 'key', k);
        b.addEventListener('click', () => {
          if (done) return;
          if (k === '⌫') typed = typed.slice(0, -1);
          else if (k === '/') typed = typed && !typed.includes('/') ? typed + '/' : typed;
          else if (typed.length < 7) typed += k;
          render();
        });
        pad.appendChild(b);
      }
      panel.appendChild(pad);
      const ok = button('Conferma ✔', '');
      panel.appendChild(ok);
      finish = (chosen) => {
        if (done) return;
        done = true;
        clearInterval(timer);
        pad.remove();
        ok.remove();
        const target = parseFrac(inp.answer)!;
        const f = chosen === null ? null : parseFrac(typed);
        const sameValue = !!f && f.eq(target);
        const right = sameValue && (!inp.exact || key(f!) === key(f!.reduced()));
        const extra = sameValue && !right ? '<br><small>Il valore è giusto, ma andava <b>ridotta ai minimi termini</b>.</small>' : '';
        shown.classList.add(right ? 'ok' : 'ko');
        const sol = `<div>Risposta giusta: <b>${target.d === 1 ? target.n : H(target)}${inp.unit}</b></div>`;
        conclude(right, verdictOf(right, chosen === null, extra) + (right ? '' : sol));
      };
      ok.addEventListener('click', () => typed && !typed.endsWith('/') && finish(0));
    } else {
      // ── scelta multipla
      // le risposte a parole possono essere lunghe: carattere più piccolo e, se serve, una per riga
      const lunga = Math.max(...ch.options.map((o) => o.html.replace(/<[^>]+>/g, '').length));
      const grid = el('div', `q-opts${lunga > 14 ? ' testo' : ''}${lunga > 40 ? ' riga' : ''}`);
      panel.appendChild(grid);
      const buttons = ch.options.map((o) => {
        const b = el('button', 'q-opt', o.html);
        grid.appendChild(b);
        return b;
      });
      if (ch.options.length === 3 && lunga <= 40) buttons[2].style.gridColumn = '1 / span 2';
      finish = (chosen) => {
        if (done) return;
        done = true;
        clearInterval(timer);
        const ok = chosen !== null && ch.options[chosen].correct;
        buttons.forEach((b, i) => {
          b.disabled = true;
          if (ch.options[i].correct) b.classList.add('ok');
          else if (i === chosen) b.classList.add('ko');
          else b.classList.add('dim');
        });
        conclude(ok, verdictOf(ok, chosen === null));
      };
      buttons.forEach((b, i) => b.addEventListener('click', () => finish(i)));
    }

    if (opts.seconds && timerBar) {
      const end = Date.now() + opts.seconds * 1000;
      timer = window.setInterval(() => {
        const left = Math.max(0, end - Date.now());
        timerBar!.style.width = `${(left / (opts.seconds! * 1000)) * 100}%`;
        if (left <= 0) finish(null);
      }, 250);
    }
  });
}
