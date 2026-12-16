/**
 * FIFO work queue for incremental GPU texture uploads.
 *
 * A head index avoids Array.shift(), which moves every remaining entry on each
 * dequeue. Compaction is amortized: it happens only after at least 64 consumed
 * entries and when the consumed prefix is at least half the backing array.
 */
export function createTextureWarmupQueue() {
  const entries = [];
  let head = 0;

  return Object.freeze({
    enqueue(value) {
      entries.push(value);
    },

    dequeue() {
      if (head >= entries.length) return undefined;
      const value = entries[head++];
      if (head === entries.length) {
        entries.length = 0;
        head = 0;
      } else if (head >= 64 && head * 2 >= entries.length) {
        entries.splice(0, head);
        head = 0;
      }
      return value;
    },

    clear() {
      entries.length = 0;
      head = 0;
    },

    get size() {
      return entries.length - head;
    }
  });
}
