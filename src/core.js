// Logique pure du jeu (aucun DOM). Utilisée par index.html et par la simulation Node.
// Les grandeurs qui peuvent dépasser 1e308 sont des Decimal (break_infinity.js) :
// calcul (c, best), quantités des couches (t[i].a), Paramètres (P, Ptot), coûts et multiplicateurs.
// Les compteurs (achats, niveaux, horloge, percées, entraînements) restent des nombres.
(function (g) {
  const Decimal = g.Decimal || (typeof require === 'function' ? require('./lib/break_infinity.min.js') : null);
  if (!Decimal) throw new Error('break_infinity.js doit être chargé avant core.js');
  const D = x => (x instanceof Decimal ? x : new Decimal(x));

  const TIERS = [
    { n: 'Neurone', base: 10, step: 1e3 },
    { n: 'Couche dense', base: 100, step: 1e4 },
    { n: "Tête d'attention", base: 1e4, step: 1e5 },
    { n: 'Puce GPU', base: 1e6, step: 1e6 },
    { n: 'Baie de serveurs', base: 1e9, step: 1e8 },
    { n: 'Datacenter', base: 1e13, step: 1e10 },
    { n: 'Campus de calcul', base: 1e18, step: 1e12 },
    { n: 'Sphère orbitale', base: 1e24, step: 1e15 } // step réglé par BAL.sphStep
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

  // Réglages d'équilibrage, regroupés pour la simulation (tools/sim.mjs peut les surcharger).
  const BAL = Object.assign({
    sphStep: 1e15,     // coût des Sphères orbitales × sphStep par lot de 10
    lot: 1.3,          // multiplicateur par lot de 10 achetés
    level: 1.7,        // multiplicateur par niveau d'intelligence
    levelFine: 2.2,    // avec Fine-tuning
    level1: 10,        // Puces GPU pour le 1er niveau (puis 20 pour les niveaux 2 à 4)
    levelStep: 10,     // Sphères en plus par niveau au-delà du 4e
    perc0: 50, percStep: 30,       // Sphères pour la 1re Percée, puis en plus par Percée
    percKeep: 0.5,                 // part des niveaux gardés après une Percée
    percClock: 0.04, percClockUp: 0.06, // horloge en plus par Percée (sans / avec Puces gravées)
    gainMul: 2, gainDiv: 40,       // Paramètres = gainMul × 10^((log10 FLOP − 100) / gainDiv)
    poidsBase: 1.6,                // coût des Poids pré-entraînés : poidsBase^niveau
    sacAt: 60,                     // l'Élagage s'ouvre à 1e60 FLOP
    sacDiv: 10, sacPow: 2,         // multiplicateur des Sphères = (log10(Neurones) / sacDiv)^sacPow
    ctrAt: 30,                     // les Contrats s'ouvrent à 1e30 FLOP
    ctrEvery: 1800,                // le tableau se renouvelle toutes les 30 min de jeu
    ctrBonus: 1.15, ctrMax: 25,    // +15 % de production par contrat réussi, 25 au maximum
    // Difficultés : gagner d ordres de grandeur sur le record de la partie en min minutes,
    // avec d = vitesse récente (ordres/min) × min × f
    ctrDiff: [{ f: 0.5, min: 10 }, { f: 0.8, min: 15 }, { f: 1.1, min: 20 }]
  }, g.IDLE_BALANCE || {});

  TIERS[7].step = BAL.sphStep;
  const TRAIN_AT = new Decimal('1e100'); // un gogol de FLOP : seuil du premier entraînement
  const WALL = new Decimal('1.79e308'); // mur des données : le calcul est plafonné ici

  // Améliorations achetées avec les Paramètres
  const UPG = [
    { id: 'poids', n: 'Poids pré-entraînés', d: `Toutes les couches ×2 par niveau, prix ×${String(BAL.poidsBase).replace('.', ',')} à chaque niveau.`, cost: l => Math.ceil(BAL.poidsBase ** l), max: 20 },
    { id: 'auto1', n: 'Auto-achat I', d: 'Achète automatiquement les couches 1 à 4.', cost: () => 1, max: 1 },
    { id: 'clic', n: 'Attention multi-têtes', d: 'Un clic rapporte 25 % du calcul/s au lieu de 5 %.', cost: () => 1, max: 1 },
    { id: 'horl', n: 'Auto-horloge', d: "Achète automatiquement la fréquence d'horloge.", cost: () => 2, max: 1 },
    { id: 'rl', n: 'Apprentissage par renforcement', d: 'Bonus qui grandit avec la durée de la partie en cours.', cost: () => 3, max: 1 },
    { id: 'auto2', n: 'Auto-achat II', d: 'Achète automatiquement les couches 5 à 8.', cost: () => 4, max: 1 },
    { id: 'echelle', n: "Lois d'échelle", d: 'Neurones ×(1 + log des Paramètres gagnés au total)².', cost: () => 5, max: 1 },
    { id: 'autoint', n: 'Auto-intelligence', d: "Monte de niveau d'intelligence dès que possible.", cost: () => 6, max: 1 },
    { id: 'fine', n: 'Fine-tuning', d: `Chaque niveau d'intelligence donne ×${String(BAL.levelFine).replace('.', ',')} au lieu de ×${String(BAL.level).replace('.', ',')}.`, cost: () => 8, max: 1 },
    { id: 'curri', n: 'Curriculum', d: "Chaque partie commence avec 3 niveaux d'intelligence.", cost: () => 12, max: 1 },
    { id: 'percee', n: 'Puces gravées plus fin', d: `Chaque Percée donne +${String(BAL.percClockUp).replace('.', ',')} à l'horloge au lieu de +${String(BAL.percClock).replace('.', ',')}.`, cost: () => 20, max: 1 },
    { id: 'distil', n: 'Préparer la distillation', d: 'Révèle la deuxième couche de rebirth (bientôt).', cost: () => 100, max: 1 }
  ];
  const upgCost = (u, l) => D(u.cost(l));

  // Jalons : chacun +5 % de production
  const ACH = [
    ['Premier neurone', s => s.t[0].b > 0],
    ['Réseau profond', s => s.t[3].b > 0],
    ['Un million', s => s.best.gte(1e6)],
    ['Première idée', s => s.lvl >= 1 || s.trains > 0],
    ['Huit couches', s => s.t[7].b > 0],
    ['Percée', s => s.perc >= 1],
    ['Gogol en vue', s => s.best.gte(1e30)],
    ['Cliqueur fou', s => s.clicks >= 1000],
    ['Premier entraînement', s => s.trains >= 1],
    ['Sans les mains', s => (s.up.auto1 || 0) > 0],
    ['Mille milliards de mille', s => s.best.gte(1e60)],
    ['Dix générations', s => s.trains >= 10]
  ];

  // Contrats : commandes de clients, chacune avec un objectif chronométré et une contrainte
  const CLIENTS = [
    'Une startup veut un chatbot pour vendre des chaussettes.',
    'Un cabinet de conseil veut « une IA » pour sa présentation de demain matin.',
    'Une banque veut prédire le bitcoin. Elle ne veut pas savoir comment.',
    'Un ministère veut un assistant qui répond « c\'est en cours ».',
    'Un influenceur veut 300 légendes Instagram avant midi.',
    'Une agence veut des mains à cinq doigts. Cinq, pas six.',
    'Une licorne veut un pitch qui dit « agentique » quarante fois.',
    'Un fabricant de grille-pain veut un grille-pain qui a des opinions.',
    'Un assureur veut refuser les dossiers plus vite, mais avec empathie.',
    'Un média veut mille articles « Top 10 », pour hier.',
    'Un fonds veut un rapport ESG qui ne dit rien, en douze langues.',
    'Une école veut détecter les devoirs écrits par une IA. Avec une IA.'
  ];
  const RULES = [
    { id: 'free', t: '' },
    { id: 'noclock', t: 'sans horloge' },
    { id: 'four', t: 'avec les couches 1 à 4 seulement' },
    { id: 'nolevel', t: "sans monter de niveau d'intelligence" }
  ];

  const freshTiers = () => TIERS.map(() => ({ a: new Decimal(0), b: 0 }));
  // rep : contrats réussis ; board : offres ; act : contrat en cours ; next : prochain renouvellement (temps de jeu)
  // hist : relevés [temps de jeu, log10 du record de la partie], pour mesurer la vitesse récente
  const freshCtr = () => ({ on: false, rep: 0, board: [], act: null, next: 0, seed: 1, hist: [] });
  function fresh() {
    return {
      v: 2, c: new Decimal(10), best: new Decimal(10), t: freshTiers(), clk: 0, lvl: 0, perc: 0,
      P: new Decimal(0), Ptot: new Decimal(0), trains: 0, up: {}, ach: [], clicks: 0, run: 0, play: 0,
      bestRun: null, auto: { on: true }, saved: Date.now(), rb: new Decimal(10),
      ctr: freshCtr(), sac: new Decimal(1), sacOn: false
    };
  }

  // Remet en Decimal les champs d'une sauvegarde (v1 : nombres ; v2 : chaînes "1.5e400").
  function revive(s) {
    s.c = D(s.c ?? 10); s.best = D(s.best ?? s.c);
    s.P = D(s.P ?? 0); s.Ptot = D(s.Ptot ?? 0);
    s.t = TIERS.map((_, i) => ({ a: D(s.t?.[i]?.a ?? 0), b: +(s.t?.[i]?.b ?? 0) }));
    s.rb = D(s.rb ?? s.c);
    s.sac = D(s.sac ?? 1); s.sacOn = !!s.sacOn;
    s.ctr = Object.assign(freshCtr(), s.ctr || {});
    if (s.ctr.act) s.ctr.act.goal = D(s.ctr.act.goal);
    // Une sauvegarde v1 a pu enregistrer null pour Infinity (JSON) : on repart du plafond.
    if (s.c.mantissa !== s.c.mantissa) s.c = new Decimal(WALL);
    s.v = 2;
    return s;
  }

  const has = (s, id) => (s.up[id] || 0) > 0;
  const unlocked = s => Math.min(8, 4 + s.lvl);
  const tierCost = (i, b) => Decimal.pow(TIERS[i].step, Math.floor(b / 10)).mul(TIERS[i].base);
  const clockCost = s => Decimal.pow(10, s.clk).mul(1e3);
  const clockBase = s => 1.1 + s.perc * (has(s, 'percee') ? BAL.percClockUp : BAL.percClock);
  const clockMult = s => Decimal.pow(clockBase(s), s.clk);

  function levelReq(s) {
    if (s.lvl < 4) return { tier: 3 + s.lvl, n: s.lvl === 0 ? BAL.level1 : 20 };
    return { tier: 7, n: 20 + BAL.levelStep * (s.lvl - 4) };
  }
  const percReq = s => ({ tier: 7, n: BAL.perc0 + BAL.percStep * s.perc });
  const levelBase = s => (has(s, 'fine') ? BAL.levelFine : BAL.level);

  function globalMult(s) {
    let m = Decimal.pow(levelBase(s), s.lvl);
    m = m.mul(Decimal.pow(2, s.up.poids || 0));
    m = m.mul(Decimal.pow(1.2, s.trains)); // chaque génération du modèle : ×1,2
    m = m.mul(1 + 0.05 * s.ach.length);
    if (s.ctr.rep) m = m.mul(Decimal.pow(BAL.ctrBonus, s.ctr.rep)); // réputation des contrats
    if (has(s, 'rl')) m = m.mul(1 + Math.sqrt(s.run / 60));
    return m;
  }
  function tierMult(s, i) {
    let m = Decimal.pow(BAL.lot, Math.floor(s.t[i].b / 10)).mul(globalMult(s)).mul(clockMult(s));
    if (i === 7) m = m.mul(s.sac); // Élagage
    if (i === 0 && has(s, 'echelle')) m = m.mul((1 + s.Ptot.add(1).log10()) ** 2); // (1 + log10(1 + Ptot))², sans emballement
    return m;
  }
  const perSec = s => s.t[0].a.mul(tierMult(s, 0));
  const clickGain = s => Decimal.max(1, perSec(s).mul(has(s, 'clic') ? 0.25 : 0.05));
  function trainGain(s) {
    if (s.c.lt(TRAIN_AT)) return new Decimal(0);
    return Decimal.pow(10, (s.c.log10() - TRAIN_AT.log10()) / BAL.gainDiv).mul(BAL.gainMul).floor();
  }

  function tick(s, dt) {
    const u = unlocked(s);
    for (let i = u - 1; i >= 1; i--) s.t[i - 1].a = s.t[i - 1].a.add(s.t[i].a.mul(tierMult(s, i)).mul(dt));
    s.c = Decimal.min(WALL, s.c.add(perSec(s).mul(dt)));
    if (s.c.gt(s.best)) s.best = s.c;
    if (s.c.gt(s.rb)) s.rb = s.c;
    if (!s.sacOn && s.best.gte(Decimal.pow(10, BAL.sacAt))) s.sacOn = true;
    s.run += dt; s.play += dt;
    ctrTick(s);
    if (s.auto.on) autobuy(s);
  }

  const rule = s => (s.ctr.act ? s.ctr.act.rule : null);
  const canBuyTier = (s, i) => i < unlocked(s) && !(i >= 4 && rule(s) === 'four');
  function buyTier(s, i, max) {
    if (!canBuyTier(s, i)) return 0;
    let n = 0;
    const t = s.t[i];
    do {
      const cost = tierCost(i, t.b);
      const left = 10 - (t.b % 10);
      const k = max ? Math.min(left, Math.floor(s.c.div(cost).toNumber())) : (s.c.gte(cost) ? 1 : 0);
      if (!(k > 0)) break;
      s.c = s.c.sub(cost.mul(k)); t.a = t.a.add(k); t.b += k; n += k;
    } while (max);
    return n;
  }
  function buyClock(s, max) {
    let n = 0;
    if (rule(s) === 'noclock') return 0;
    while (s.c.gte(clockCost(s))) { s.c = s.c.sub(clockCost(s)); s.clk++; n++; if (!max) break; }
    return n;
  }
  function softReset(s) {
    s.c = new Decimal(10); s.t = freshTiers(); s.clk = 0;
  }
  const canLevel = s => { const r = levelReq(s); return rule(s) !== 'nolevel' && s.t[r.tier].b >= r.n; };
  function levelUp(s) { if (!canLevel(s)) return false; s.lvl++; softReset(s); return true; }
  const canPerc = s => rule(s) !== 'nolevel' && s.lvl >= 4 && s.t[7].b >= percReq(s).n;
  function percee(s) {
    if (!canPerc(s)) return false;
    s.perc++; s.lvl = Math.max(has(s, 'curri') ? 3 : 0, Math.floor(s.lvl * BAL.percKeep)); softReset(s);
    return true;
  }

  function train(s) {
    const g = trainGain(s);
    if (g.lte(0)) return g;
    s.P = s.P.add(g); s.Ptot = s.Ptot.add(g); s.trains++;
    if (s.bestRun === null || s.run < s.bestRun) s.bestRun = s.run;
    s.lvl = has(s, 'curri') ? 3 : 0; s.perc = 0; s.run = 0; softReset(s);
    s.rb = new Decimal(10); s.ctr.act = null; s.ctr.hist = []; s.sac = new Decimal(1);
    return g;
  }
  function buyUpg(s, id) {
    const u = UPG.find(x => x.id === id), l = s.up[id] || 0;
    if (!u || l >= u.max || s.P.lt(upgCost(u, l))) return false;
    s.P = s.P.sub(upgCost(u, l)); s.up[id] = l + 1;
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

  // ---------- Élagage ----------
  // Remet à zéro les quantités des couches 1 à 7 pour renforcer les Sphères. Le multiplicateur ne fait que monter
  // et dure jusqu'au prochain entraînement.
  const sacValue = s => {
    const l = s.t[0].a.gt(1) ? s.t[0].a.log10() : 0;
    return Decimal.max(1, Decimal.pow(l / BAL.sacDiv, BAL.sacPow));
  };
  const sacGain = s => Decimal.max(1, sacValue(s).div(s.sac)); // facteur gagné sur les Sphères
  const canSac = s => s.sacOn && s.t[7].b > 0 && sacGain(s).gt(1.0001);
  function sacrifice(s) {
    if (!canSac(s)) return false;
    s.sac = sacValue(s);
    for (let i = 0; i < 7; i++) s.t[i].a = new Decimal(0);
    return true;
  }

  // ---------- Contrats ----------
  function rnd(s) { s.ctr.seed = (s.ctr.seed * 16807) % 2147483647; return s.ctr.seed / 2147483647; }
  // Vitesse récente de progression du record de la partie, en ordres de grandeur par minute
  function ctrRate(s) {
    const h = s.ctr.hist;
    if (h.length < 2) return 0;
    const [t0, l0] = h[0], [t1, l1] = h[h.length - 1];
    return Math.max(0.2, (l1 - l0) / Math.max(1, (t1 - t0) / 60));
  }
  // Ordres de grandeur demandés par une offre, calculés au moment présent (0 : vitesse pas encore mesurée)
  const ctrReady = s => s.ctr.hist.length >= 3;
  const offerD = (s, o) => (ctrReady(s) ? Math.max(1, Math.round(ctrRate(s) * o.min * o.f)) : 0);
  function newBoard(s) {
    const c = s.ctr;
    c.board = c.rep >= BAL.ctrMax ? [] : BAL.ctrDiff.map((df, k) => ({
      k, who: CLIENTS[Math.floor(rnd(s) * CLIENTS.length)],
      rule: RULES[k === 0 ? 0 : 1 + Math.floor(rnd(s) * (RULES.length - 1))].id,
      f: df.f, min: df.min
    }));
    c.next = s.play + BAL.ctrEvery;
  }
  const ruleText = id => RULES.find(r => r.id === id).t;
  function ctrTick(s) {
    const c = s.ctr;
    if (!c.on) { if (s.best.lt(Decimal.pow(10, BAL.ctrAt))) return; c.on = true; newBoard(s); }
    const lr = s.rb.log10(), h = c.hist;
    if (!h.length || s.play - h[h.length - 1][0] >= 60) { h.push([s.play, lr]); if (h.length > 11) h.shift(); }
    if (c.act) {
      if (s.rb.gte(c.act.goal)) { // réussi : +1 réputation, l'offre quitte le tableau
        c.rep++; c.board = c.board.filter(o => o.k !== c.act.k); c.last = { ok: true, who: c.act.who }; c.act = null;
      } else if (s.play - c.act.start > c.act.min * 60) { c.last = { ok: false, who: c.act.who }; c.act = null; }
    }
    if (s.play >= c.next && !c.act) newBoard(s);
  }
  // Accepter un contrat : l'objectif part du record actuel de la partie ; la contrainte s'applique jusqu'à la fin.
  function acceptCtr(s, k) {
    const c = s.ctr, o = c.board.find(x => x.k === k);
    if (!c.on || c.act || !o || !ctrReady(s)) return false;
    const d = offerD(s, o);
    c.act = Object.assign({}, o, { d, start: s.play, goal: s.rb.mul(Decimal.pow(10, d)) });
    return true;
  }
  function quitCtr(s) { if (!s.ctr.act) return false; s.ctr.act = null; return true; }
  const ctrLeft = s => (s.ctr.act ? Math.max(0, s.ctr.act.min * 60 - (s.play - s.ctr.act.start)) : 0);
  const ctrMult = s => Decimal.pow(BAL.ctrBonus, s.ctr.rep);

  g.IdleCore = {
    Decimal, D, BAL, TIERS, LEVELS, LAYERS, UPG, ACH, TRAIN_AT, WALL, fresh, revive, upgCost, unlocked, tierCost, clockCost,
    clockBase, clockMult, levelReq, percReq, canLevel, levelUp, canPerc, percee, globalMult, tierMult, perSec, clickGain,
    trainGain, tick, canBuyTier, rule, acceptCtr, quitCtr, ctrReady, offerD, sacValue, sacGain, canSac, sacrifice, ctrLeft, ctrMult, ruleText, buyTier, buyClock, train, buyUpg, checkAch, layer, has
  };
})(typeof window !== 'undefined' ? window : globalThis);
