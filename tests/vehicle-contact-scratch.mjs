import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getOrientedSideRubContact } from '../src/vehicle-contact.js';

const player = new THREE.Group();
const other = new THREE.Group();
player.position.set(0, 0, 0);
other.position.set(1.9, 0, 0);
player.updateMatrixWorld(true);
other.updateMatrixWorld(true);

const first = getOrientedSideRubContact(THREE, player, other);
assert.ok(first, 'overlapping parallel vehicles should produce a side-rub contact');
assert.ok(first.overlap > 0 && first.overlap <= .42, 'side-rub overlap should stay within the configured contact threshold');
assert.ok(Number.isFinite(first.playerPoint.x) && Number.isFinite(first.otherPoint.x), 'contact points should be finite');
const firstOverlap = first.overlap;
const resultReference = first;
const playerPointReference = first.playerPoint;
const otherPointReference = first.otherPoint;

other.position.x = 1.85;
other.updateMatrixWorld(true);
const second = getOrientedSideRubContact(THREE, player, other);
assert.equal(second, resultReference, 'contact result object should be reused between sequential checks');
assert.equal(second.playerPoint, playerPointReference, 'player contact vector should be reused');
assert.equal(second.otherPoint, otherPointReference, 'traffic contact vector should be reused');
assert.ok(Math.abs(second.overlap - firstOverlap) > 1e-6, 'reused result should be refreshed with the latest contact data');

other.position.x = 3;
other.updateMatrixWorld(true);
assert.equal(getOrientedSideRubContact(THREE, player, other), null, 'separated vehicles should not produce a contact');

console.log('VEHICLE CONTACT SCRATCH-REUSE TEST PASSED');
