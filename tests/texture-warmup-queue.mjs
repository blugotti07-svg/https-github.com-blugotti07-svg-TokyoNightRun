import assert from 'node:assert/strict';
import { createTextureWarmupQueue } from '../src/texture-warmup-queue.js';

const queue = createTextureWarmupQueue();
assert.equal(queue.size, 0);
assert.equal(queue.dequeue(), undefined, 'empty dequeue must be safe');

queue.enqueue('first');
queue.enqueue('second');
queue.enqueue('third');
assert.equal(queue.size, 3);
assert.equal(queue.dequeue(), 'first');
assert.equal(queue.dequeue(), 'second');
assert.equal(queue.size, 1);
assert.equal(queue.dequeue(), 'third');
assert.equal(queue.size, 0, 'draining must release consumed references');
assert.equal(queue.dequeue(), undefined);

for (let i = 0; i < 10000; i++) queue.enqueue(i);
for (let i = 0; i < 10000; i++) {
  assert.equal(queue.dequeue(), i, 'queue must preserve FIFO order across compaction');
  assert.equal(queue.size, 9999 - i);
}
assert.equal(queue.size, 0);

queue.enqueue('discard-me');
queue.clear();
assert.equal(queue.size, 0);
assert.equal(queue.dequeue(), undefined, 'clear must reset both storage and head index');

console.log('TEXTURE WARMUP FIFO QUEUE AND AMORTIZED DEQUEUE TESTS PASSED');
