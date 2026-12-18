// Tests de fumée de la logique du jeu (node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../src/core.js';

const C = globalThis.IdleCore;

test('une partie neuve démarre avec 10 FLOP et 4 couches', () => {
  const s = C.fresh();
  assert.equal(s.c, 10);
  assert.equal(C.unlocked(s), 4);
});

test('acheter un neurone produit du calcul', () => {
  const s = C.fresh();
  assert.equal(C.buyTier(s, 0, false), 1);
  assert.equal(s.c, 0);
  for (let i = 0; i < 100; i++) C.tick(s, 0.1);
  assert.ok(s.c > 0);
});

test('une couche verrouillée ne s\'achète pas', () => {
  const s = C.fresh();
  s.c = 1e30;
  assert.equal(C.buyTier(s, 5, true), 0);
});

test('l\'entraînement donne des Paramètres et remet à zéro', () => {
  const s = C.fresh();
  s.c = C.TRAIN_AT * 1e20;
  const g = C.train(s);
  assert.ok(g >= 1);
  assert.equal(s.P, g);
  assert.equal(s.trains, 1);
  assert.equal(s.c, 10);
});

test('dix minutes de jeu automatique restent finies', () => {
  const s = C.fresh();
  for (let i = 0; i < 6000; i++) {
    C.tick(s, 0.1);
    C.buyClock(s, true);
    for (let k = 7; k >= 0; k--) C.buyTier(s, k, true);
    if (C.canLevel(s)) C.levelUp(s);
  }
  assert.ok(Number.isFinite(s.c));
  assert.ok(s.best > 1e6);
});
