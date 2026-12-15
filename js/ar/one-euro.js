// One-Euro-Filter (Casiez, Roussel, Vogel 2012): glättet Zittern bei langsamer Bewegung,
// folgt schnellen Bewegungen aber ohne spürbare Verzögerung.
// Variante für Vektoren: die Grenzfrequenz richtet sich nach der Geschwindigkeit des
// ganzen Vektors (nicht je Komponente), damit sich die Achsen nicht gegeneinander verziehen.

const alpha = (dt, cutoff) => {
  const r = 2 * Math.PI * cutoff * dt;
  return r / (r + 1);
};

export class OneEuroVec {
  /**
   * @param {{minCutoff:number, beta:number, dCutoff?:number}} p  minCutoff/dCutoff in Hz
   */
  constructor({ minCutoff, beta, dCutoff = 1.0 }) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  reset() {
    this.x = null;
    this.dx = null;
    this.t = 0;
  }

  /** Zustand von außen setzen (z. B. auf eine hochgerechnete Lage, solange nichts gemessen wird) */
  setze(x, dx, t) {
    this.x = x.slice();
    this.dx = dx.slice();
    this.t = t;
  }

  /**
   * @param {number[]} x  Messwert
   * @param {number} t    Zeit in Sekunden
   * @returns {number[]}  geglätteter Wert (neues Array)
   */
  filter(x, t) {
    if (!this.x) {
      this.x = x.slice();
      this.dx = x.map(() => 0);
      this.t = t;
      return this.x.slice();
    }
    const dt = Math.min(0.5, Math.max(1e-3, t - this.t));
    this.t = t;
    const ad = alpha(dt, this.dCutoff);
    let speed2 = 0;
    for (let i = 0; i < x.length; i++) {
      const d = (x[i] - this.x[i]) / dt;
      this.dx[i] = ad * d + (1 - ad) * this.dx[i];
      speed2 += this.dx[i] * this.dx[i];
    }
    const cutoff = this.minCutoff + this.beta * Math.sqrt(speed2);
    const a = alpha(dt, cutoff);
    for (let i = 0; i < x.length; i++) this.x[i] = a * x[i] + (1 - a) * this.x[i];
    return this.x.slice();
  }
}
