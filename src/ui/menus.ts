import { getProgress, resetProgress, nextChallenge } from '../challenges/engine';
import { TEMPO_DOMANDA_BOSS_SEC } from '../config';
import { MATERIALI, PEZZI_NEGOZIO } from '../costruzione';
import { iconaMateriale } from '../three/materiali';
import { argomentiDi } from '../contenuti';
import { MONDO } from '../contenuti/mondo';
import type { Boss } from '../contenuti/mondo';
import { negoziante, riempi } from '../missioni';
import { PROFILI, nome, profiloById, profilo } from '../profili';
import type { ProfiloId } from '../profili';
import { controllaBackup, creaBackup, ripristinaBackup } from '../salvataggi';
import { ritratti } from '../three/ritratto';
import { SHOP, has, maxHearts, qLevel, swordPower, loadGame, saveGame, deleteGame } from '../three/state';
import type { GameState } from '../three/state';
import { button, el, overlay, toast } from './dom';
import { ask } from './question';

// ─────────────────────────── DIALOGHI ───────────────────────────

/** Fumetto di un personaggio. Risolve con l'indice del pulsante scelto. */
export function say(who: string, html: string, buttons: string[] = ['Ok!']): Promise<number> {
  return new Promise((res) => {
    const { panel, close } = overlay();
    panel.classList.add('dialog');
    panel.innerHTML = `<div class="who">${who}</div><p class="speech">${html}</p>`;
    buttons.forEach((b, i) =>
      panel.appendChild(
        button(b, i === 0 ? '' : 'alt', () => {
          close();
          res(i);
        })
      )
    );
  });
}

/** Una domanda con ricompensa: +5 monete bonus se giusta. */
export async function quiz(s: GameState, tags: string[], title: string): Promise<boolean> {
  const ok = await ask(nextChallenge(tags, qLevel(s)), { title });
  if (ok) s.coins += 5;
  return ok;
}

// ─────────────────────────── NEGOZIO ───────────────────────────

export function openShop(s: GameState, onChange: () => void): Promise<void> {
  return new Promise((res) => {
    const { panel, close } = overlay();
    const render = () => {
      panel.innerHTML = `<h2>🛒 Negozio di ${negoziante()}</h2><div class="wallet">🪙 <b>${s.coins}</b> &nbsp; 💎 <b>${s.gems}</b></div>
        <p><small>Le monete si trovano in giro, nei forzieri e rispondendo bene alle domande.</small></p>`;
      for (const it of SHOP) {
        if (it.requires && !has(s, it.requires) && !has(s, it.id)) continue;
        const owned = has(s, it.id);
        const row = el('div', 'recipe');
        const price = `🪙 ${it.coins}${it.gems ? ` + 💎 ${it.gems}` : ''}`;
        row.innerHTML = `<div class="ri">${it.icon}</div><div class="rt"><b>${it.nome}</b><small>${it.desc}</small><div class="cost">${owned ? '✔ tuo' : price}</div></div>`;
        let b: HTMLButtonElement;
        if (owned && it.kind === 'hat') {
          const on = s.hat === it.id;
          b = button(on ? 'Togli' : 'Indossa', on ? 'alt' : '', () => {
            s.hat = on ? null : it.id;
            onChange();
            render();
          });
        } else if (owned) {
          b = button('Preso', 'alt');
          b.disabled = true;
        } else {
          b = button('Compra', '', () => {
            s.coins -= it.coins;
            s.gems -= it.gems ?? 0;
            s.owned.push(it.id);
            if (it.kind === 'hat') s.hat = it.id;
            toast(`${it.icon} Hai comprato: <b>${it.nome}</b>!`);
            saveGame(s);
            onChange();
            render();
          });
          b.disabled = s.coins < it.coins || s.gems < (it.gems ?? 0);
        }
        row.appendChild(b);
        panel.appendChild(row);
      }
      panel.appendChild(el('h3', '', '🧱 Materiali per costruire'));
      for (const m of MATERIALI) {
        const row = el('div', 'recipe');
        row.innerHTML = `<img class="ri" src="${iconaMateriale(m.id)}" alt=""><div class="rt"><b>${m.nome} ×${PEZZI_NEGOZIO}</b><small>Ne hai ${s.materiali[m.id]}</small><div class="cost">🪙 ${m.prezzo}</div></div>`;
        const b = button('Compra', '', () => {
          s.coins -= m.prezzo;
          s.materiali[m.id] += PEZZI_NEGOZIO;
          saveGame(s);
          render();
        });
        b.disabled = s.coins < m.prezzo;
        row.appendChild(b);
        panel.appendChild(row);
      }
      panel.appendChild(button('Chiudi', 'alt', () => {
        close();
        res();
      }));
    };
    render();
  });
}

// ─────────────────────────── BOSS ───────────────────────────

/** I ritratti dei boss nello scontro: la chiave è "aspetto" in luoghi.json. */
const RITRATTI: Record<string, { righe: string[]; col: Record<string, string> }> = {
  sindaco: {
    righe: ['....kkkkkk....', '....kkkkkk....', '....rrrrrr....', '..kkkkkkkkkk..', '...pppppppp...', '...pkkppkkp...',
      '...pwkppkwp...', '...pppPPppp...', '...mmmmmmmm...', '....pprrpp....', '..bgwrbbbbbb..', '.bbbgwrbbbbbb.'],
    col: { k: '#1a1a1f', r: '#d8343c', p: '#f1c39a', P: '#d89a70', m: '#6a5a50', w: '#fff', g: '#2f9a4a', b: '#33405e' }
  },
  timbro: {
    righe: ['...o..oo..o...', '...oooooooo...', '...lkkllkkl...', '...lwkllkwl...', '...llkkkkll...', '.....LLLL.....',
      '.....LLLL.....', '...LLLLLLLL...', '..LLLLLLLLLL..', '..LLLLLLLLLL..', '..rrrrrrrrrr..', '.rrrrrrrrrrrr.'],
    col: { o: '#ffc928', l: '#b87840', L: '#9a6233', r: '#d8343c', k: '#1a1a1f', w: '#fff' }
  },
  polpo: {
    righe: ['....pppppp....', '..pppppppppp..', '.pppppppppppp.', '.pkkppppppkkp.', '.ppkkppppkkpp.', '.ppwkppppkwpp.',
      '.ppwkppppkwpp.', '..pppkkkkppp..', '.pppppppppppp.', 'pPpPpPppPpPpPp', 'pP.pP.pp.Pp.Pp', 'P..P..PP..P..P'],
    col: { p: '#c05a9a', P: '#e08ac0', k: '#1a1a1f', w: '#fff' }
  },
  limone: {
    righe: ['.......bgg....', '......bgggg...', '....yyyyyy....', '..yyyyyyyyyy..', '.ykkyyyyyykky.', 'yyykkyyyykkyyy',
      'yyywkyyyykwyyy', 'yyywkyyyykwyyy', 'yyyyyyyyyyyyyy', '.yyyykkkkyyyy.', '..YykyyyykyY..', '....YYYYYY....'],
    col: { y: '#ffe23c', Y: '#d8b020', g: '#3f9a3a', b: '#8a5a32', w: '#fff', k: '#1a1a1a' }
  }
};

function ritrattoBoss(aspetto: string): string {
  const { righe, col } = RITRATTI[aspetto] ?? RITRATTI.sindaco;
  const c = document.createElement('canvas');
  c.width = 14 * 8;
  c.height = 12 * 8;
  const g = c.getContext('2d')!;
  righe.forEach((r, y) => [...r].forEach((ch, x) => ch !== '.' && ((g.fillStyle = col[ch]), g.fillRect(x * 8, y * 8, 8, 8))));
  return c.toDataURL();
}

export async function bossFight(s: GameState, boss: Boss): Promise<boolean> {
  const maxHp = Math.min(36, boss.vita + s.level * boss.vitaPerLivello);
  let hp = maxHp;
  const maxH = maxHearts(s);
  let hearts = maxH;
  const power = swordPower(s);
  const src = ritrattoBoss(boss.aspetto);

  const go = await say(
    `${boss.icona} ${boss.nome}`,
    `<img class="boss-img" src="${src}">${riempi(boss.inizio)}<br><br>
     Ha <b>${maxHp}</b> punti vita: ogni tua risposta giusta è un colpo da <b>${power}</b>${power === 1 ? ' (con una spada dal negozio colpiresti più forte!)' : ''}.
     Ogni errore ti costa un ❤️. Hai <b>${maxH}</b> cuori.`,
    ['⚔️ Combatti!', 'Torno dopo']
  );
  if (go !== 0) return false;

  while (hp > 0 && hearts > 0) {
    const header = el('div');
    const render = (hit = false) => {
      header.innerHTML = `<img class="boss-img ${hit ? 'hit' : ''}" src="${src}">
        <div class="boss-stats"><b>${boss.nome}</b><span>${'❤️'.repeat(hearts)}${'🖤'.repeat(maxH - hearts)}</span></div>
        <div class="hp"><div style="width:${(hp / maxHp) * 100}%"></div></div>`;
    };
    render();
    await ask(nextChallenge(['veloce'], qLevel(s)), {
      title: `Colpo da ${power}`,
      seconds: TEMPO_DOMANDA_BOSS_SEC,
      header,
      onAnswer: (ok) => {
        if (ok) hp = Math.max(0, hp - power);
        else hearts--;
        render(ok);
      }
    });
  }
  const win = hp <= 0;
  if (win) {
    const { monete, cristalli } = boss.premio;
    s.coins += monete;
    s.gems += cristalli;
    const nuove = MONDO.luoghi.filter((l) => l.livello === s.level + 1).map((l) => `<b>${l.nome}</b>`);
    await say('🏆 Vittoria!', `${riempi(boss.vittoria)}<br><br>🪙 +${monete} &nbsp; 💎 +${cristalli}<br>
      Comincia il <b>livello ${s.level + 1}</b>! ${nuove.length ? `🗺️ Si apre una zona nuova: ${nuove.join(', ')}!` : 'Le missioni ricominciano, con sfide più difficili.'}`, ['Evviva!']);
  } else {
    await say('😵 Sconfitta…', `${riempi(boss.sconfitta)}<br>Consiglio: compra spada, armatura e scudo da ${negoziante()} e riprova.`, ['Ok']);
  }
  return win;
}

// ─────────────────────────── AREA GENITORI ───────────────────────────

export function openParents(onClose: () => void, id: ProfiloId = profilo().id) {
  const { panel, close } = overlay();
  const p = getProgress(id);
  const game = loadGame(id);
  const topics = argomentiDi(id);
  const chi = profiloById(id).nome;
  panel.appendChild(el('h2', '', '👨‍👧 Area genitori'));
  const tabs = el('div', 'tabs');
  for (const x of PROFILI)
    tabs.appendChild(
      button(x.nome, x.id === id ? '' : 'alt', () => {
        if (x.id === id) return;
        close();
        openParents(onClose, x.id);
      })
    );
  panel.appendChild(tabs);
  const tot = Object.values(p.stats).reduce((a, s) => [a[0] + s.ok, a[1] + s.ko], [0, 0]);
  panel.appendChild(
    el('p', '', `Domande risposte: <b>${p.answered}</b> · giuste <b>${tot[0]}</b> · sbagliate <b>${tot[1]}</b>${game ? ` · livello: <b>${game.level}</b>` : ''}`)
  );
  panel.appendChild(el('h3', '', 'Per argomento'));
  const ids = new Set([...topics.map((t) => t.id), ...Object.keys(p.stats)]);
  const rows = [...ids].map((id) => {
    const t = topics.find((x) => x.id === id);
    const s = p.stats[id] ?? { ok: 0, ko: 0, box: 1 };
    const n = s.ok + s.ko;
    return { name: t?.nome ?? id, n, pct: n ? Math.round((s.ok / n) * 100) : -1 };
  });
  rows.sort((a, b) => (a.n ? a.pct : 101) - (b.n ? b.pct : 101));
  const table = el('table', 'stats');
  table.innerHTML =
    '<tr><th>Argomento</th><th>Risp.</th><th>Giuste</th><th></th></tr>' +
    rows
      .map(
        (r) =>
          `<tr><td>${r.name}</td><td>${r.n}</td><td>${r.pct < 0 ? '–' : r.pct + '%'}</td><td><div class="bar"><div style="width:${Math.max(0, r.pct)}%;background:${r.pct >= 75 ? '#4a9a3c' : r.pct >= 50 ? '#d8a23c' : '#c8443c'}"></div></div></td></tr>`
      )
      .join('');
  panel.appendChild(table);
  panel.appendChild(el('p', '', '<small>In alto gli argomenti più deboli: sono quelli che il gioco le ripropone più spesso.</small>'));
  const errs = p.history.filter((h) => !h.ok).slice(0, 15);
  if (errs.length) {
    panel.appendChild(el('h3', '', 'Ultimi errori'));
    for (const e of errs) {
      const t = topics.find((x) => x.id === e.topic);
      panel.appendChild(el('div', 'err', `<b>${t?.nome ?? e.topic}</b> · ${new Date(e.t).toLocaleDateString('it-IT')}<br>${e.text}`));
    }
  }
  panel.appendChild(el('h3', '', 'Backup e trasferimento'));
  panel.appendChild(el('p', '', `<small>Il codice contiene i progressi di <b>tutte e due</b>. Copialo per conservarli o per portarli su un altro telefono (incollalo e tocca "Importa"). Un codice dei giochi precedenti viene importato su <b>${chi}</b>.</small>`));
  const ta = el('textarea');
  panel.appendChild(ta);
  panel.appendChild(button('📤 Esporta codice', 'alt', async () => {
    ta.value = btoa(unescape(encodeURIComponent(JSON.stringify(creaBackup()))));
    try {
      await navigator.clipboard.writeText(ta.value);
      toast('Codice copiato negli appunti');
    } catch {
      ta.select();
    }
  }));
  const importa = button('📥 Importa codice', 'alt', () => {
    let backup;
    try {
      backup = controllaBackup(JSON.parse(decodeURIComponent(escape(atob(ta.value.trim())))), id);
    } catch {
      toast('Codice non valido');
      return;
    }
    // conferma legata a questo codice: se nel frattempo cambia, si chiede di nuovo
    if (importa.dataset.sure !== ta.value) {
      importa.dataset.sure = ta.value;
      const nomi = PROFILI.filter((x) => backup.profili[x.id]).map((x) => x.nome).join(' e ');
      importa.textContent = `Sostituisce i dati di ${nomi}: tocca di nuovo`;
      return;
    }
    try {
      ripristinaBackup(backup);
      toast('Importato! Ricarico…');
      setTimeout(() => location.reload(), 900);
    } catch {
      toast('Importazione non riuscita: i dati di prima sono rimasti');
    }
  });
  panel.appendChild(importa);
  const reset = button(`🗑️ Azzera statistiche di ${chi}`, 'warn', () => {
    if (reset.dataset.sure) {
      resetProgress(id);
      close();
      openParents(onClose, id);
    } else {
      reset.dataset.sure = '1';
      reset.textContent = 'Tocca di nuovo per confermare';
    }
  });
  panel.appendChild(reset);
  panel.appendChild(button('Chiudi', '', () => {
    close();
    onClose();
  }));
}

// ─────────────────────────── TITOLO, AIUTO, PAUSA ───────────────────────────

let immagini: string[] | null = null;

/** Prima schermata: chi gioca? */
export function openProfili(onScelta: (id: ProfiloId) => void) {
  const { panel, close } = overlay();
  panel.classList.add('title');
  panel.innerHTML = '<h1>🍋 Sorrento <br>Avventura</h1><div class="sub">Chi gioca?</div>';
  immagini ??= ritratti(PROFILI.map((p) => p.look));
  const cards = el('div', 'profili');
  PROFILI.forEach((p, i) => {
    const save = loadGame(p.id);
    const card = el('button', 'profilo', `<img src="${immagini![i]}" alt=""><b>${p.nome}</b><small>${save ? `livello ${save.level} · 🪙 ${save.coins}` : 'nuova avventura'}</small>`);
    card.style.setProperty('--colore', p.colore);
    card.addEventListener('click', () => {
      close();
      onScelta(p.id);
    });
    cards.appendChild(card);
  });
  panel.appendChild(cards);
}

export function openTitle(onPlay: (s: GameState | null) => void, onCambia: () => void) {
  const { panel, close } = overlay();
  const save = loadGame();
  panel.classList.add('title');
  panel.innerHTML = `<h1>🍋 Sorrento <br>Avventura</h1><div class="sub">L'avventura di ${nome()}</div>`;
  if (save)
    panel.appendChild(button(`▶ Continua (livello ${save.level})`, '', () => {
      close();
      onPlay(save);
    }));
  const fresh = button('✨ Nuova partita', save ? 'alt' : '', () => {
    if (save && !fresh.dataset.sure) {
      fresh.dataset.sure = '1';
      fresh.textContent = 'Sicura? Tocca di nuovo (le statistiche restano)';
      return;
    }
    deleteGame();
    close();
    onPlay(null);
  });
  panel.appendChild(fresh);
  panel.appendChild(button('❓ Come si gioca', 'alt', () => {
    close();
    openHelp(() => openTitle(onPlay, onCambia));
  }));
  panel.appendChild(button('👨‍👧 Area genitori', 'alt', () => {
    close();
    openParents(() => openTitle(onPlay, onCambia));
  }));
  panel.appendChild(button('👭 Cambia giocatrice', 'alt', () => {
    close();
    onCambia();
  }));
}

export function openHelp(onClose: () => void) {
  const { panel, close } = overlay();
  panel.innerHTML = `<h2>❓ Come si gioca</h2>
    <p>🕹️ <b>Pollice sinistro</b>: appoggialo a sinistra dello schermo e muovilo per camminare.</p>
    <p>👆 <b>Pollice destro</b>: trascina a destra dello schermo per girare la visuale. ⤒ per saltare.</p>
    <p>🪙 Le monete e gli oggetti delle missioni si prendono passandoci sopra.</p>
    <p>Quando sei vicina a qualcosa compare il pulsante giallo: <b>💬 Parla</b>, <b>📦 Apri</b>…</p>
    <p>📦 I forzieri si aprono rispondendo a una domanda. Se sbagli, riprova con un altro!</p>
    <p>🛒 Da ${negoziante()} compri stivali veloci, doppio salto, spade e cappelli.</p>
    <p>🧱 Nel <b>tuo terreno</b>, in fondo a corso Italia verso est, costruisci con legno, pietra e mattoni.</p>
    <p>⚔️ Vicino ai nemici compaiono <b>⚔️</b> e, se hai l'arco, <b>🏹</b>: la mira è automatica. Quando un nemico <b>si gonfia</b> sta per colpire: scappa!</p>
    <p>❤️ I cuori tornano da soli se resti un po' al sicuro. Se finiscono, con una risposta giusta ti rialzi. Piazza, scuola e il tuo terreno sono <b>sempre sicuri</b>.</p>
    <p>🌙 Di notte arrivano le <b>Ombrette</b>: spariscono col giorno.</p>
    <p>⬇️ La freccia gialla indica dove andare per la missione.</p>`;
  panel.appendChild(button('Ho capito!', '', () => {
    close();
    onClose();
  }));
}

export function openPause(onResume: () => void, onTitle: () => void) {
  const { panel, close } = overlay();
  panel.innerHTML = '<h2>⏸️ Pausa</h2>';
  panel.appendChild(button('▶ Riprendi', '', () => {
    close();
    onResume();
  }));
  panel.appendChild(button('❓ Come si gioca', 'alt', () => {
    close();
    openHelp(() => openPause(onResume, onTitle));
  }));
  panel.appendChild(button('👨‍👧 Area genitori', 'alt', () => {
    close();
    openParents(() => openPause(onResume, onTitle));
  }));
  panel.appendChild(button('🏠 Torna al menu', 'alt', () => {
    close();
    onTitle();
  }));
}
