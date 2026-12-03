export class SeededRandom {
  private state: number;

  public constructor(seed: number) {
    this.state = seed >>> 0;
  }

  public next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  public poisson(mean: number): number {
    if (mean <= 0) return 0;
    const threshold = Math.exp(-mean);
    let product = 1;
    let count = 0;
    do {
      count += 1;
      product *= this.next();
    } while (product > threshold);
    return count - 1;
  }

  public weighted<T>(weights: Array<[T, number]>): T {
    const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
    if (total <= 0) throw new Error("Cannot sample from empty weights.");
    let cursor = this.next() * total;
    for (const [value, weight] of weights) {
      cursor -= weight;
      if (cursor <= 0) return value;
    }
    return weights[weights.length - 1][0];
  }
}
