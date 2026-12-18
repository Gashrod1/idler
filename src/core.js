// Logique pure du jeu (aucun DOM). Utilisée par index.html et par la simulation Node.
(function (g) {
  const TIERS = [
    { n: 'Neurone', base: 10, step: 1e3 },
    { n: 'Couche dense', base: 100, step: 1e4 },
    { n: "Tête d'attention", base: 1e4, step: 1e5 },
    { n: 'Puce GPU', base: 1e6, step: 1e6 },
    { n: 'Baie de serveurs', base: 1e9, step: 1e8 },
    { n: 'Datacenter', base: 1e13, step: 1e10 },
    { n: 'Campus de calcul', base: 1e18, step: 1e12 },
    { n: 'Sphère orbitale', base: 1e24, step: 1e15 }
  ];

  // Niveaux d'intelligence (équivalent des "dimension boosts")
  const LEVELS = ['Réflexe', 'Mémoire', 'Perception', 'Langage', 'Raisonnement', 'Planification',
    'Abstraction', 'Créativité', 'Intuition', 'Métacognition', 'Généralité', 'Sagesse'];

  // Couches de rebirth : un modèle par couche
  const LAYERS = [
    { model: 'Perceptron', act: null },
    { model: 'Transformeur', act: 'Entraînement', cur: 'Paramètres' },
    { model: "Mélange d'experts", act: 'Distillation', cur: 'Connaissances' },
    { model: 'Agent autonome', act: 'Alignement', cur: 'Valeurs' },
    { model: 'Superintelligence', act: 'Singularité', cur: '?' }
  ];

  const TRAIN_AT = globalThis.TA || 1e100; // un gogol de FLOP // seuil du premier entraînement (hypothèse à équilibrer)

  // Améliorations achetées avec les Paramètres
  const UPG = [
    { id: 'poids', n: 'Poids pré-entraînés', d: 'Toutes les couches ×2 par niveau.', cost: l => 3 ** l, max: 20 },
    { id: 'auto1', n: 'Auto-achat I', d: 'Achète automatiquement les couches 1 à 4.', cost: () => 1, max: 1 },
    { id: 'clic', n: 'Attention multi-têtes', d: 'Un clic rapporte 25 % du calcul/s au lieu de 5 %.', cost: () => 1, max: 1 },
    { id: 'horl', n: 'Auto-horloge', d: "Achète automatiquement la fréquence d'horloge.", cost: () => 2, max: 1 },
    { id: 'rl', n: 'Apprentissage par renforcement', d: 'Bonus qui grandit avec la durée de la partie en cours.', cost: () => 3, max: 1 },
    { id: 'auto2', n: 'Auto-achat II', d: 'Achète automatiquement les couches 5 à 8.', cost: () => 4, max: 1 },
    { id: 'echelle', n: "Lois d'échelle", d: 'Neurones boostés par les Paramètres gagnés au total.', cost: () => 5, max: 1 },
    { id: 'autoint', n: 'Auto-intelligence', d: "Monte de niveau d'intelligence dès que possible.", cost: () => 6, max: 1 },
    { id: 'fine', n: 'Fine-tuning', d: "Chaque niveau d'intelligence donne ×2,5 au lieu de ×2.", cost: () => 8, max: 1 },
    { id: 'curri', n: 'Curriculum', d: "Chaque partie commence avec 3 niveaux d'intelligence.", cost: () => 12, max: 1 },
    { id: 'percee', n: 'Puces gravées plus fin', d: "Chaque Percée renforce davantage l'horloge.", cost: () => 20, max: 1 },
    { id: 'distil', n: 'Préparer la distillation', d: 'Révèle la deuxième couche de rebirth (bientôt).', cost: () => 100, max: 1 }
  ];

  // Jalons : chacun +5 % de production
  const ACH = [
    ['Premier neurone', s => s.t[0].b > 0],
    ['Réseau profond', s => s.t[3].b > 0],
    ['Un million', s => s.best >= 1e6],
    ['Première idée', s => s.lvl >= 1 || s.trains > 0],
    ['Huit couches', s => s.t[7].b > 0],
    ['Percée', s => s.perc >= 1],
    ['Gogol en vue', s => s.best >= 1e30],
    ['Cliqueur fou', s => s.clicks >= 1000],
    ['Premier entraînement', s => s.trains >= 1],
    ['Sans les mains', s => (s.up.auto1 || 0) > 0],
    ['Mille milliards de mille', s => s.best >= 1e60],
    ['Dix générations', s => s.trains >= 10]
  ];

  function fresh() {
    return {
      v: 1, c: 10, best: 10, t: TIERS.map(() => ({ a: 0, b: 0 })), clk: 0, lvl: 0, perc: 0,
      P: 0, Ptot: 0, trains: 0, up: {}, ach: [], clicks: 0, run: 0, play: 0,
      bestRun: null, auto: { on: true }, saved: Date.now()
    };
  }

  const has = (s, id) => (s.up[id] || 0) > 0;
  const unlocked = s => Math.min(8, 4 + s.lvl);
  const tierCost = (i, b) => TIERS[i].base * TIERS[i].step ** Math.floor(b / 10);
  const clockCost = s => 1e3 * 10 ** s.clk;
  const clockBase = s => 1.1 + s.perc * (has(s, 'percee') ? 0.04 : 0.02);
  const clockMult = s => clockBase(s) ** s.clk;

  function levelReq(s) {
    if (s.lvl < 4) return { tier: 3 + s.lvl, n: 20 };
    return { tier: 7, n: 20 + 25 * (s.lvl - 4) };
  }
  const percReq = s => ({ tier: 7, n: 100 + 80 * s.perc });
  const levelBase = s => (has(s, 'fine') ? 2.5 : 2);

  function globalMult(s) {
    let m = levelBase(s) ** s.lvl;
    m *= 2 ** (s.up.poids || 0);
    m *= 1.2 ** s.trains; // chaque génération du modèle : ×1,2
    m *= 1 + 0.05 * s.ach.length;
    if (has(s, 'rl')) m *= 1 + Math.sqrt(s.run / 60);
    return m;
  }
  function tierMult(s, i) {
    let m = 2 ** Math.floor(s.t[i].b / 10) * globalMult(s) * clockMult(s);
    if (i === 0 && has(s, 'echelle')) m *= 1 + s.Ptot;
    return m;
  }
  const perSec = s => s.t[0].a * tierMult(s, 0);
  const clickGain = s => Math.max(1, perSec(s) * (has(s, 'clic') ? 0.25 : 0.05));
  const trainGain = s => (s.c < TRAIN_AT ? 0 : Math.floor(10 ** ((Math.log10(s.c) - Math.log10(TRAIN_AT)) / 20)));

  function tick(s, dt) {
    const u = unlocked(s);
    for (let i = u - 1; i >= 1; i--) s.t[i - 1].a += s.t[i].a * tierMult(s, i) * dt;
    s.c = Math.min(1.79e308, s.c + perSec(s) * dt);
    if (s.c > s.best) s.best = s.c;
    s.run += dt; s.play += dt;
    if (s.auto.on) autobuy(s);
  }

  function buyTier(s, i, max) {
    if (i >= unlocked(s)) return 0;
    let n = 0;
    const t = s.t[i];
    do {
      const cost = tierCost(i, t.b);
      const left = 10 - (t.b % 10);
      let k = max ? Math.min(left, Math.floor(s.c / cost)) : (s.c >= cost ? 1 : 0);
      if (k <= 0) break;
      s.c -= cost * k; t.a += k; t.b += k; n += k;
    } while (max);
    return n;
  }
  function buyClock(s, max) {
    let n = 0;
    while (s.c >= clockCost(s)) { s.c -= clockCost(s); s.clk++; n++; if (!max) break; }
    return n;
  }
  function softReset(s) {
    s.c = 10; s.t = TIERS.map(() => ({ a: 0, b: 0 })); s.clk = 0;
  }
  const canLevel = s => { const r = levelReq(s); return s.t[r.tier].b >= r.n; };
  function levelUp(s) { if (!canLevel(s)) return false; s.lvl++; softReset(s); return true; }
  const canPerc = s => s.lvl >= 4 && s.t[7].b >= percReq(s).n;
  function percee(s) { if (!canPerc(s)) return false; s.perc++; s.lvl = has(s, 'curri') ? 3 : 0; softReset(s); return true; }

  function train(s) {
    const g = trainGain(s);
    if (g <= 0) return 0;
    s.P += g; s.Ptot += g; s.trains++;
    if (s.bestRun === null || s.run < s.bestRun) s.bestRun = s.run;
    s.lvl = has(s, 'curri') ? 3 : 0; s.perc = 0; s.run = 0; softReset(s);
    return g;
  }
  function buyUpg(s, id) {
    const u = UPG.find(x => x.id === id), l = s.up[id] || 0;
    if (!u || l >= u.max || s.P < u.cost(l)) return false;
    s.P -= u.cost(l); s.up[id] = l + 1;
    if (id === 'curri' && s.lvl < 3) s.lvl = 3;
    return true;
  }
  function autobuy(s) {
    if (has(s, 'autoint') && !canPerc(s)) levelUp(s);
    if (has(s, 'horl')) buyClock(s, true);
    for (let i = 7; i >= 0; i--) {
      if ((i < 4 && has(s, 'auto1')) || (i >= 4 && has(s, 'auto2'))) buyTier(s, i, true);
    }
  }
  function checkAch(s) {
    const got = [];
    ACH.forEach(([n, f], i) => { if (!s.ach.includes(i) && f(s)) { s.ach.push(i); got.push(n); } });
    return got;
  }
  const layer = s => (s.trains > 0 ? 1 : 0);

  g.IdleCore = {
    TIERS, LEVELS, LAYERS, UPG, ACH, TRAIN_AT, fresh, unlocked, tierCost, clockCost, clockBase, clockMult,
    levelReq, percReq, canLevel, levelUp, canPerc, percee, globalMult, tierMult, perSec, clickGain,
    trainGain, tick, buyTier, buyClock, train, buyUpg, checkAch, layer, has
  };
})(typeof window !== 'undefined' ? window : globalThis);
