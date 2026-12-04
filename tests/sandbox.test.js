'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('path');
const SB = require(path.join(__dirname, '..', 'docs', 'sandbox.js'));

const admin = { id: 'u1', nom: 'Awa', role: 'admin' }, reviewer = { id: 'u2', nom: 'Koffi', role: 'compliance' }, user = { id: 'u3', nom: 'Mariam', role: 'user' };
const dossier = { fullName: 'Awa Konan', birthDate: '1990-04-12', idType: 'CNI', idNumber: 'C0012345', phone: '+2250700000001' };
const ctx = { now: '2026-12-03T10:00:00.000Z' };

test('SHA-256 conforme à l’implémentation de référence', () => {
  for (const s of ['', 'abc', 'LUMINA — é', 'x'.repeat(1000)]) assert.equal(SB.sha256(s), crypto.createHash('sha256').update(s).digest('hex'));
});

test('cycle complet : dossier KYC ➔ revue par le relecteur ➔ dépôt ➔ retrait Mobile Money simulés', () => {
  const S = SB.emptyState();
  SB.ensureAccount(S, admin); SB.ensureAccount(S, reviewer);
  assert.throws(() => SB.movement(S, admin, { kind: 'deposit', amount: 5000, operator: 'Wave', phone: '+2250700000001' }, ctx), /KYC niveau 1 non approuvé/);
  SB.submitKyc(S, admin, dossier, ctx);
  assert.equal(SB.pendingQueue(S).length, 1);
  assert.throws(() => SB.review(S, admin, admin.id, 'approve', '', ctx), /Seul le relecteur/);
  assert.throws(() => SB.review(S, reviewer, 'u9', 'approve', '', ctx), /Aucun dossier/);
  SB.review(S, reviewer, admin.id, 'approve', '', ctx);
  assert.equal(S.accounts.u1.kyc.status, 'approved'); assert.equal(S.accounts.u1.kyc.level, 1); assert.equal(S.accounts.u1.kyc.review.byNom, 'Koffi');
  const d = SB.movement(S, admin, { kind: 'deposit', amount: 100000, operator: 'Orange Money', phone: '+2250700000001' }, ctx);
  assert.equal(d.status, 'success'); assert.equal(S.accounts.u1.wallet.balance, 100000); assert.ok(!d.phone.includes('0700000001'));
  const w = SB.movement(S, admin, { kind: 'withdraw', amount: 40000, operator: 'MTN MoMo', phone: '+2250500000002' }, ctx);
  assert.equal(w.fee, 400); assert.equal(S.accounts.u1.wallet.balance, 100000 - 40000 - 400);
  assert.deepEqual(SB.verifyAudit(S), { ok: true, brokenAt: 0 });
  assert.deepEqual(S.audit.map(a => a.action), ['KYC_SOUMIS', 'KYC_APPROUVE', 'DEPOT_OK', 'RETRAIT_OK']);
});

test('séparation des tâches : le relecteur ne valide pas son propre dossier ni ne possède de portefeuille', () => {
  const S = SB.emptyState();
  assert.throws(() => SB.submitKyc(S, reviewer, dossier, ctx), /ne peut pas déposer/);
  SB.ensureAccount(S, reviewer); S.accounts.u2.kyc = { level: 0, status: 'pending', dossier };
  assert.throws(() => SB.review(S, reviewer, reviewer.id, 'approve', '', ctx), /propre dossier/);
  assert.throws(() => SB.movement(S, reviewer, { kind: 'deposit', amount: 1000, operator: 'Wave', phone: '+2250700000001' }, ctx), /pas de portefeuille/);
});

test('rejet : motif obligatoire, dossier rouvrable puis resoumis', () => {
  const S = SB.emptyState(); SB.submitKyc(S, user, dossier, ctx);
  assert.throws(() => SB.review(S, reviewer, user.id, 'reject', 'non', ctx), /motif/);
  SB.review(S, reviewer, user.id, 'reject', 'Pièce illisible', ctx);
  assert.equal(S.accounts.u3.kyc.status, 'rejected');
  assert.throws(() => SB.movement(S, user, { kind: 'deposit', amount: 1000, operator: 'Wave', phone: '+2250700000001' }, ctx), /non approuvé/);
  SB.resetRejected(S, user, ctx); SB.submitKyc(S, user, dossier, ctx); assert.equal(S.accounts.u3.kyc.status, 'pending');
});

test('contrôles de dossier : majorité, téléphone, pièce, doublon de soumission', () => {
  const S = SB.emptyState();
  assert.throws(() => SB.submitKyc(S, user, { ...dossier, birthDate: '2015-01-01' }, ctx), /majeur/);
  assert.throws(() => SB.submitKyc(S, user, { ...dossier, phone: '12' }, ctx), /téléphone/);
  assert.throws(() => SB.submitKyc(S, user, { ...dossier, idType: 'Autre' }, ctx), /pièce/);
  SB.submitKyc(S, user, dossier, ctx); assert.throws(() => SB.submitKyc(S, user, dossier, ctx), /déjà en cours/);
});

test('plafonds, frais, solde insuffisant, refus opérateur simulé, opérateur inconnu', () => {
  const S = SB.emptyState(); SB.submitKyc(S, user, dossier, ctx); SB.review(S, reviewer, user.id, 'approve', '', ctx);
  const mv = (kind, amount, phone = '+2250700000001', operator = 'Wave') => SB.movement(S, user, { kind, amount, operator, phone }, ctx);
  assert.throws(() => mv('deposit', 200001), /Plafond par opération/);
  assert.throws(() => mv('deposit', 50), /minimum/);
  assert.throws(() => mv('deposit', 1000.5), /entier/);
  assert.throws(() => mv('deposit', 1000, '+2250700000001', 'Bitcoin'), /inconnu/);
  assert.throws(() => mv('withdraw', 1000), /Solde insuffisant/);
  mv('deposit', 200000); mv('deposit', 200000); mv('deposit', 100000);
  assert.throws(() => mv('deposit', 1000), /Plafond journalier/);
  const bal = S.accounts.u3.wallet.balance;
  const next = { now: '2026-12-04T09:00:00.000Z' };
  const f = SB.movement(S, user, { kind: 'deposit', amount: 1000, operator: 'Wave', phone: '+2250700000000' }, next);
  assert.equal(f.status, 'failed'); assert.equal(S.accounts.u3.wallet.balance, bal);
});

test('journal d’audit chaîné : toute altération est détectée', () => {
  const S = SB.emptyState(); SB.submitKyc(S, user, dossier, ctx); SB.review(S, reviewer, user.id, 'approve', '', ctx);
  assert.equal(SB.verifyAudit(S).ok, true);
  S.audit[0].detail = 'modifié'; assert.deepEqual(SB.verifyAudit(S), { ok: false, brokenAt: 1 });
  S.audit[0].detail = 'niveau 1'; S.audit.splice(0, 1); assert.equal(SB.verifyAudit(S).ok, false);
});
