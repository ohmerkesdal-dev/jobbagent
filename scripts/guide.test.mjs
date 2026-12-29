// Kjør: node --test scripts/guide.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { GUIDE_STEG, beregnPlassering, lesTilstand } from "../lib/guide.ts";

const vindu = { bredde: 1280, hoyde: 800 };
const boble = { bredde: 320, hoyde: 160 };

test("alle steg har sti og mål, og id-ene er unike", () => {
  assert.ok(GUIDE_STEG.length >= 3);
  assert.equal(new Set(GUIDE_STEG.map((s) => s.id)).size, GUIDE_STEG.length);
  for (const s of GUIDE_STEG) {
    assert.match(s.sti, /^\/[a-z]+$/);
    assert.ok(s.mal && s.tittel && s.tekst);
  }
});

test("boblen legges under målet når det er plass, og pekeren lander inni målet", () => {
  const mal = { top: 100, left: 400, width: 200, height: 40 };
  const p = beregnPlassering(mal, vindu, boble);
  assert.equal(p.boble.under, true);
  assert.equal(p.boble.y, 100 + 40 + 18);
  assert.ok(p.peker.x > mal.left && p.peker.x < mal.left + mal.width);
  assert.ok(p.peker.y > mal.top && p.peker.y < mal.top + mal.height);
});

test("boblen legges over målet nær bunnen og holdes innenfor vinduet", () => {
  const mal = { top: 720, left: 1200, width: 70, height: 40 };
  const p = beregnPlassering(mal, vindu, boble);
  assert.equal(p.boble.under, false);
  assert.equal(p.boble.y, 720 - 18 - 160);
  assert.equal(p.boble.x, 1280 - 320 - 16);
});

test("liten mobilskjerm: boblen klemmes inn med marg", () => {
  const p = beregnPlassering({ top: 10, left: 0, width: 40, height: 30 }, { bredde: 360, hoyde: 640 }, { bredde: 328, hoyde: 170 });
  assert.equal(p.boble.x, 16);
  assert.ok(p.boble.x + 328 <= 360);
});

test("uten mål sentreres boblen", () => {
  const p = beregnPlassering(null, vindu, boble);
  assert.equal(p.boble.x, (1280 - 320) / 2);
  assert.equal(p.boble.y, (800 - 160) / 2);
});

test("lagret tilstand leses trygt", () => {
  assert.deepEqual(lesTilstand(null), { aktiv: false, steg: 0 });
  assert.deepEqual(lesTilstand("ikke json"), { aktiv: false, steg: 0 });
  assert.deepEqual(lesTilstand('{"aktiv":true,"steg":2}'), { aktiv: true, steg: 2 });
  assert.deepEqual(lesTilstand('{"aktiv":true,"steg":99}'), { aktiv: true, steg: GUIDE_STEG.length - 1 });
});

test("autostart bare på feeden, bare første gang og ikke midt i en guide", async () => {
  const { skalAutostarte } = await import("../lib/guide.ts");
  assert.equal(skalAutostarte("/finn", false, false), true);
  assert.equal(skalAutostarte("/finn", true, false), false);
  assert.equal(skalAutostarte("/finn", false, true), false);
  assert.equal(skalAutostarte("/pipeline", false, false), false);
  assert.equal(skalAutostarte("/innblikk", false, false), false);
});
