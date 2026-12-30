export class Sirali {
  private suren = 0; private bekleyen: (() => void)[] = [];
  readonly enCok: number;
  constructor(enCok: number) { this.enCok = enCok; }
  async calistir<T>(is: () => Promise<T>): Promise<T> {
    if (this.suren >= this.enCok) await new Promise<void>(c => this.bekleyen.push(c)); else this.suren++;
    try { return await is(); } finally { const s = this.bekleyen.shift(); if (s) s(); else this.suren--; }
  }
}
