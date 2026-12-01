import { activeTopics, allTopics, getProgress, replaceProgress, resetProgress, nextChallenge } from '../challenges/engine';
import type { Progress } from '../challenges/engine';
import { NOME, TEMPO_DOMANDA_BOSS_SEC } from '../config';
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
      panel.innerHTML = `<h2>🛒 Negozio di Gino</h2><div class="wallet">🪙 <b>${s.coins}</b> &nbsp; 💎 <b>${s.gems}</b></div>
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
      panel.appendChild(button('Chiudi', 'alt', () => {
        close();
        res();
      }));
    };
    render();
  });
}

// ─────────────────────────── BOSS ───────────────────────────

const PORTRAITS: Record<'slime' | 'golem', { rows: string[]; col: Record<string, string> }> = {
  slime: {
    rows: ['....gggggg....', '..gggggggggg..', '.gggggggggggg.', '.ggwwgggggwwg.', 'gggwkgggggwkgg', 'gggwkgggggwkgg',
      'gggggggggggggg', 'ggggGkkkkkGggg', 'gggggkrrkggggg', 'GgggggggggggGG', '.GGgggggggGGG.', '..GGGGGGGGGG..'],
    col: { g: '#6cc04a', G: '#3f8a2c', w: '#fff', k: '#1a1a1a', r: '#d8343c' }
  },
  golem: {
    rows: ['...ssssssss...', '..ssssssssss..', '..sSccsSccSs..', '..ssssssssss..', '...sSdddSss...', 'sss.ssssss.sss',
      'sSssSsccsSssSs', 'sSs.ssssss.sSs', 'ss..sSssSs..ss', '....ss..ss....', '...sss..sss...', '...SSS..SSS...'],
    col: { s: '#9a9aa6', S: '#6d6d7a', c: '#5ae2e8', d: '#2a2a30' }
  }
};

function bossPortrait(kind: 'slime' | 'golem'): string {
  const { rows, col } = PORTRAITS[kind];
  const c = document.createElement('canvas');
  c.width = 14 * 8;
  c.height = 12 * 8;
  const g = c.getContext('2d')!;
  rows.forEach((r, y) => [...r].forEach((ch, x) => ch !== '.' && ((g.fillStyle = col[ch]), g.fillRect(x * 8, y * 8, 8, 8))));
  return c.toDataURL();
}

export async function bossFight(s: GameState, kind: 'slime' | 'golem' = 'slime'): Promise<boolean> {
  const golem = kind === 'golem';
  const name = golem ? 'Golem di Pietra' : 'Re Slime';
  const maxHp = Math.min(36, (golem ? 8 : 4) + s.level * 3);
  let hp = maxHp;
  const maxH = maxHearts(s);
  let hearts = maxH;
  const power = swordPower(s);
  const src = bossPortrait(kind);

  const go = await say(
    `${golem ? '🗿' : '👑'} ${name}`,
    `<img class="boss-img" src="${src}">${golem ? `GRRR… Nessuno passa sulla mia isola, ${NOME}! Sono duro come la roccia:` : `Chi osa entrare nel mio castello?! Ah, sei tu, ${NOME}… Ho`} <b>${maxHp}</b> punti vita.<br>
     Ogni tua risposta giusta è un colpo da <b>${power}</b>${power === 1 ? ' (con una spada dal negozio colpiresti più forte!)' : ''}.
     Ogni errore ti costa un ❤️. Hai <b>${maxH}</b> cuori.`,
    ['⚔️ Combatti!', 'Torno dopo']
  );
  if (go !== 0) return false;

  while (hp > 0 && hearts > 0) {
    const header = el('div');
    const render = (hit = false) => {
      header.innerHTML = `<img class="boss-img ${hit ? 'hit' : ''}" src="${src}">
        <div class="boss-stats"><b>${name}</b><span>${'❤️'.repeat(hearts)}${'🖤'.repeat(maxH - hearts)}</span></div>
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
  const loot = golem ? { coins: 60, gems: 3 } : { coins: 40, gems: 2 };
  if (win) {
    s.coins += loot.coins;
    s.gems += loot.gems;
    await say('🏆 Vittoria!', `Grande ${NOME}! Hai sconfitto il <b>${name}</b>!<br>Bottino: 🪙 +${loot.coins} &nbsp; 💎 +${loot.gems}<br><br>${
      golem
        ? 'L\'Isola dei Venti è salva! Ma sull\'Isola dei Numeri il Re Slime si è risvegliato, più forte di prima… <b>nuovo livello</b>!'
        : s.golemWins
          ? 'Il castello è di nuovo libero! Gli amici dell\'<b>Isola dei Venti</b> hanno bisogno di te: torna a sud!'
          : 'Il castello è libero! E ora… a sud si intravede una nuova isola. <b>Torna al villaggio e parla con la Mamma</b>!'
    }`, ['Evviva!']);
  } else {
    await say('😵 Sconfitta…', `${golem ? 'Il Golem' : 'Il Re Slime'} ha avuto la meglio, per stavolta. Le tue monete sono salve!<br>
      Consiglio: compra spada, armatura e scudo da Gino e riprova.`, ['Ok']);
  }
  saveGame(s);
  return win;
}

// ─────────────────────────── AREA GENITORI ───────────────────────────

export function openParents(onClose: () => void) {
  const { panel, close } = overlay();
  const p = getProgress();
  const game = loadGame();
  panel.appendChild(el('h2', '', '👨‍👧 Area genitori'));
  const tot = Object.values(p.stats).reduce((a, s) => [a[0] + s.ok, a[1] + s.ko], [0, 0]);
  panel.appendChild(
    el('p', '', `Domande risposte: <b>${p.answered}</b> · giuste <b>${tot[0]}</b> · sbagliate <b>${tot[1]}</b>${game ? ` · livello: <b>${game.level}</b>` : ''}`)
  );
  panel.appendChild(el('h3', '', 'Per argomento'));
  const ids = new Set([...activeTopics().map((t) => t.id), ...Object.keys(p.stats)]);
  const rows = [...ids].map((id) => {
    const t = allTopics.find((x) => x.id === id);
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
      const t = allTopics.find((x) => x.id === e.topic);
      panel.appendChild(el('div', 'err', `<b>${t?.nome ?? e.topic}</b> · ${new Date(e.t).toLocaleDateString('it-IT')}<br>${e.text}`));
    }
  }
  panel.appendChild(el('h3', '', 'Backup e trasferimento'));
  panel.appendChild(el('p', '', '<small>Copia il codice per salvare i progressi o vederli su un altro telefono (incollalo in "Importa").</small>'));
  const ta = el('textarea');
  panel.appendChild(ta);
  panel.appendChild(button('📤 Esporta codice', 'alt', async () => {
    ta.value = btoa(unescape(encodeURIComponent(JSON.stringify({ v: 2, progress: getProgress(), game: loadGame() }))));
    try {
      await navigator.clipboard.writeText(ta.value);
      toast('Codice copiato negli appunti');
    } catch {
      ta.select();
    }
  }));
  panel.appendChild(button('📥 Importa codice', 'alt', () => {
    try {
      const data = JSON.parse(decodeURIComponent(escape(atob(ta.value.trim())))) as { progress: Progress; game: GameState | null };
      replaceProgress(data.progress);
      if (data.game) saveGame(data.game);
      toast('Importato! Ricarico…');
      setTimeout(() => location.reload(), 900);
    } catch {
      toast('Codice non valido');
    }
  }));
  const reset = button('🗑️ Azzera statistiche', 'warn', () => {
    if (reset.dataset.sure) {
      resetProgress();
      close();
      openParents(onClose);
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

export function openTitle(onPlay: (s: GameState | null) => void) {
  const { panel, close } = overlay();
  const save = loadGame();
  panel.classList.add('title');
  panel.innerHTML = `<h1>🏝️ L'Isola<br>dei Numeri</h1><div class="sub">L'avventura di ${NOME}: esplora, trova i tesori e sconfiggi il Re Slime</div>`;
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
    openHelp(() => openTitle(onPlay));
  }));
  panel.appendChild(button('👨‍👧 Area genitori', 'alt', () => {
    close();
    openParents(() => openTitle(onPlay));
  }));
}

export function openHelp(onClose: () => void) {
  const { panel, close } = overlay();
  panel.innerHTML = `<h2>❓ Come si gioca</h2>
    <p>🕹️ <b>Pollice sinistro</b>: appoggialo a sinistra dello schermo e muovilo per camminare.</p>
    <p>👆 <b>Pollice destro</b>: trascina a destra dello schermo per girare la visuale. ⤒ per saltare.</p>
    <p>🪙 Le monete e i 💠 cristalli si prendono passandoci sopra.</p>
    <p>Quando sei vicina a qualcosa compare il pulsante giallo: <b>💬 Parla</b>, <b>📦 Apri</b>…</p>
    <p>📦 I forzieri si aprono risolvendo un problema. Se sbagli, riprova con un altro!</p>
    <p>🛒 Da Gino compri stivali veloci, doppio salto, spade e cappelli.</p>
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
