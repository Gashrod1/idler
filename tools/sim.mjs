// Joueur automatique « optimal » pour mesurer le rythme du jeu.
// Il achète tout au maximum chaque seconde, monte de niveau et fait les Percées dès que possible,
// et entraîne quand le gain de Paramètres par minute commence à baisser. Il ne clique pas.
// Usage : node tools/sim.mjs [heures] [--log]
import '../src/core.js';

const C = globalThis.IdleCore;

export function simulate({ hours = 4, dt = 1, stopAtWall = true, contracts = true, sacAt = 2 } = {}) {
  const S = C.fresh();
  let rep0 = 0, last0 = null, fails = 0, nsac = 0;
  const events = [];
  let t = 0, peak = 0;
  const add = (kind, text) => events.push({ t, kind, text });
  const ms = {};
  const mark = k => { if (!(k in ms)) ms[k] = t; };

  function spend() {
    for (;;) {
      const next = C.UPG.filter(u => (S.up[u.id] || 0) < u.max)
        .map(u => ({ u, c: C.upgCost(u, S.up[u.id] || 0) }))
        .sort((a, b) => a.c.cmp(b.c))[0];
      if (!next || S.P.lt(next.c)) return;
      C.buyUpg(S, next.u.id);
      add('upg', next.u.n + (next.u.id === 'poids' ? ' ' + S.up.poids : ''));
      if (next.u.id === 'autoint') mark('autoint');
      if (next.u.id === 'distil') mark('distil');
    }
  }

  while (t < hours * 3600) {
    C.tick(S, dt); t += dt;
    if (!(C.has(S, 'auto1') && C.has(S, 'auto2') && C.has(S, 'horl'))) {
      C.buyClock(S, true);
      for (let i = 7; i >= 0; i--) C.buyTier(S, i, true);
    }
    // Contrats : le bot prend l'offre la plus facile dès qu'il n'en a pas en cours
    if (contracts && S.ctr.on && !S.ctr.act && S.ctr.board.length && C.ctrReady(S)) {
      const o = S.ctr.board[0]; C.acceptCtr(S, o.k); add('ctr', `Contrat accepté (${o.min} min, +${S.ctr.act.d} ordres${o.rule !== 'free' ? ', ' + C.ruleText(o.rule) : ''})`); mark('ctr1');
    }
    if (S.ctr.rep !== rep0) { rep0 = S.ctr.rep; add('ctr', `Contrat réussi (${rep0} au total)`); mark('rep' + rep0); }
    if (S.ctr.last && S.ctr.last !== last0) { last0 = S.ctr.last; if (!last0.ok) { fails++; add('ctrko', 'Contrat raté'); } }
    // Élagage : le bot élague dès que le multiplicateur des Sphères au moins double
    if (C.canSac(S) && C.sacGain(S).gte(sacAt)) { C.sacrifice(S); mark('sac1'); nsac++; }
    if (C.canPerc(S)) { C.percee(S); add('perc', 'Percée ' + S.perc); mark('perc1'); }
    else if (C.canLevel(S)) { C.levelUp(S); add('lvl', 'Niveau ' + S.lvl); mark('lvl' + S.lvl); }
    C.checkAch(S).forEach(n => add('ach', n));
    for (const e of [30, 60, 100, 150, 200]) if (S.best.gte('1e' + e)) mark('1e' + e);
    if (S.best.gte(C.WALL)) { mark('wall'); if (stopAtWall) break; }
    const g = C.trainGain(S);
    if (g.gt(0)) {
      const r = g.toNumber() / S.run;
      if (r > peak) peak = r;
      if (S.trains === 0 || r < 0.9 * peak) {
        const run = S.run;
        C.train(S); peak = 0;
        add('train', `Entraînement ${S.trains} +${g.toString()} P (partie ${(run / 60).toFixed(1)} min)`);
        mark('train' + S.trains);
        spend();
      }
    }
  }

  // Temps morts : écarts entre deux événements (niveau, percée, entraînement, amélioration, jalon)
  let maxGap = 0, gapEnd = null;
  for (let i = 1; i < events.length; i++) {
    const d = events[i].t - events[i - 1].t;
    if (d > maxGap) { maxGap = d; gapEnd = events[i]; }
  }
  const trains = events.filter(e => e.kind === 'train');
  const emptyTrains = trains.slice(0, 15).filter(tr => !events.some(e => e.kind === 'upg' && e.t === tr.t)).length;
  return { ms, events, maxGap, gapEnd, emptyTrains, fails, nsac, state: S };
}

export const fmtTime = x => {
  x = Math.round(x);
  const h = Math.floor(x / 3600), m = Math.floor((x % 3600) / 60), s = x % 60;
  return (h ? h + 'h' + String(m).padStart(2, '0') : m) + 'm' + String(s).padStart(2, '0') + 's';
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const hours = +(process.argv[2] || 4);
  const r = simulate({ hours });
  if (process.argv.includes('--log')) r.events.filter(e => e.kind !== 'ach').forEach(e => console.log(fmtTime(e.t).padStart(10), e.text));
  console.log('Jalons :', Object.fromEntries(['lvl1', '1e30', 'rep1', 'rep5', '1e60', 'sac1', 'perc1', '1e100', 'train1', 'train2', 'train5', 'autoint', 'distil', 'wall']
    .map(k => [k, k in r.ms ? fmtTime(r.ms[k]) : '-'])));
  console.log(`Plus long temps mort : ${fmtTime(r.maxGap)} (avant « ${r.gapEnd?.text} »)`);
  console.log(`Entraînements sans achat parmi les 15 premiers : ${r.emptyTrains}`);
  console.log(`Contrats : ${r.state.ctr.rep} réussis, ${r.fails} ratés · Élagages : ${r.nsac}`);
}
