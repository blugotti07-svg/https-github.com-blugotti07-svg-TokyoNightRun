import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { districtRetryDelay } from '../src/district-load-retry.js';

const source = (await readFile(new URL('../src/open-world.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const start = source.indexOf('  let districtLoadCursor = 0;');
const end = source.indexOf('\n\n  let weatherRippleClock', start);
assert.ok(start >= 0 && end > start, 'district loading scheduler must remain a distinct lifecycle block');
const scheduler = source.slice(start, end);

assert.ok(scheduler.includes('let districtLoadRetryTimer = null;'), 'only one delayed retry may be pending');
assert.ok(scheduler.includes('let districtLoadRetryCount = 0;'), 'retry attempts must be counted');
assert.ok(scheduler.includes('districtLoadCursor--;'), 'failed district must remain the next district to build');
assert.ok(scheduler.includes('districtLoadRetryCount++;'), 'failed attempts must advance the backoff');
assert.ok(scheduler.includes('districtRetryDelay(districtLoadRetryCount)'),
  'scheduler must use the tested bounded retry-delay policy');
assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(districtRetryDelay),
  [500, 1000, 2000, 4000, 8000, 16000, 30000, 30000],
  'district retries must back off exponentially and cap at 30 seconds');
assert.equal(districtRetryDelay(0), 500, 'invalid attempt counts must use the first retry delay');
assert.equal(districtRetryDelay(Number.NaN), 500, 'non-finite attempt counts must be safe');
assert.ok(scheduler.includes('if (districtLoadRetryTimer === null)'), 'duplicate retry timers must be prevented');
assert.ok(scheduler.includes('districtLoadRetryTimer = null;\n            scheduleDistrictLoad();'),
  'retry timer must release its guard before rescheduling');
assert.ok(scheduler.includes('districtLoadRetryCount = 0;\n        districtLoadLastError = null;'),
  'a successful district build must reset consecutive failure state');
assert.ok(source.includes('districtLoadRetryPending:districtLoadRetryTimer!==null') &&
  source.includes('districtLoadLastError'), 'streaming diagnostics must expose retry state and last error');
assert.ok(!scheduler.includes('requestIdleCallback(scheduleDistrictLoad,{timeout:500})'),
  'failed builds must not retry immediately on an idle callback');

console.log('DISTRICT LOAD RETRY BACKOFF CONTRACT PASSED');
