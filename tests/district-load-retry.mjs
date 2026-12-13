import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/open-world.js', import.meta.url), 'utf8');
const start = source.indexOf('  let districtLoadCursor = 0;');
const end = source.indexOf('\n\n  let weatherRippleClock', start);
assert.ok(start >= 0 && end > start, 'district loading scheduler must remain a distinct lifecycle block');
const scheduler = source.slice(start, end);

assert.ok(scheduler.includes('let districtLoadRetryTimer = null;'), 'only one delayed retry may be pending');
assert.ok(scheduler.includes('let districtLoadRetryCount = 0;'), 'retry attempts must be counted');
assert.ok(scheduler.includes('districtLoadCursor--;'), 'failed district must remain the next district to build');
assert.ok(scheduler.includes('districtLoadRetryCount++;'), 'failed attempts must advance the backoff');
assert.ok(scheduler.includes('Math.min(30000, 500 * (2 ** Math.min(districtLoadRetryCount - 1, 6)))'),
  'retry delay must use bounded exponential backoff');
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
