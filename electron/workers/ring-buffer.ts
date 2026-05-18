/**
 * Fixed-size ring buffer used by the monitor worker to keep the last N samples
 * in-memory during a session. We never store more than `capacity` items.
 */
export class RingBuffer<T> {
  private buffer: (T | undefined)[]
  private head = 0
  private count = 0

  constructor(public readonly capacity: number) {
    this.buffer = new Array(capacity)
  }

  push(item: T): void {
    this.buffer[this.head] = item
    this.head = (this.head + 1) % this.capacity
    if (this.count < this.capacity) this.count++
  }

  size(): number {
    return this.count
  }

  /** Return up to `n` most recent items in chronological order. */
  last(n: number): T[] {
    const take = Math.min(n, this.count)
    const out: T[] = []
    const start = (this.head - take + this.capacity) % this.capacity
    for (let i = 0; i < take; i++) {
      out.push(this.buffer[(start + i) % this.capacity] as T)
    }
    return out
  }

  toArray(): T[] {
    return this.last(this.count)
  }

  clear(): void {
    this.head = 0
    this.count = 0
    this.buffer = new Array(this.capacity)
  }
}
