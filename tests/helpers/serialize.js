// Runs INSIDE the page (passed to page.addInitScript / evaluate): turns engine results into plain JSON.
export function installSerializer() {
  const ser = v => {
    if (v === undefined) return { type: 'undefined' };
    if (v === null) return { type: 'null' };
    if (typeof v === 'number') return { type: 'number', value: Number.isNaN(v) ? 'NaN' : v === Infinity ? 'Infinity' : v === -Infinity ? '-Infinity' : v };
    if (typeof v === 'boolean') return { type: 'boolean', value: v };
    if (typeof v === 'function') return { type: 'function' };
    if (v.isTol) return { type: 'tol', nom: ser(v.nom), lo: ser(v.lo), hi: ser(v.hi) };
    if (v.isUnit) {
      const unit = v.formatUnits();
      return { type: 'unit', value: unit ? v.toNumber(unit) : v.toNumber(), unit, si: v.value, dims: v.dimensions.slice() };
    }
    if (v.isComplex) return { type: 'complex', re: v.re, im: v.im };
    if (v.isFraction) return { type: 'fraction', n: Number(v.n) * Number(v.s), d: Number(v.d) };
    if (v.isBigNumber) return { type: 'bignumber', value: v.toString() };
    if (v.isMatrix || Array.isArray(v)) {
      const arr = v.isMatrix ? v.toArray() : v;
      const deep = a => (Array.isArray(a) ? a.map(deep) : ser(a));
      return { type: 'matrix', size: v.isMatrix ? v.size() : [arr.length], value: deep(arr) };
    }
    if (typeof v === 'string') return { type: 'string', value: v };
    return { type: 'other', value: String(v) };
  };
  const out = r => (r ? {
    value: 'value' in r ? ser(r.value) : { type: 'undefined' },
    values: r.values ? r.values.map(ser) : undefined,
    error: r.error || null,
    note: r.note || null,
    kind: r.st ? r.st.kind : null,
    name: r.st ? r.st.name || null : null,
    show: r.st ? !!r.st.show : null,
    waitsFor: r.waitsFor || null,
    hasTex: !!r.tex,
  } : null);
  window.__T = {
    ser, out,
    /** Evaluate lines top to bottom in one fresh scope; returns every line's result. */
    lines(src) { const sc = new Map(); return src.map(l => out(EngCalc.Engine.evalOne(l, sc))); },
    /** Full sheet evaluation (sheet order, deferred definitions) of [{type,x,y,src}]. */
    sheet(blocks) {
      const bs = blocks.map((b, i) => ({ id: 't' + i, type: b.type || 'math', x: b.x ?? 40, y: b.y ?? 40 + i * 50, src: b.src }));
      const res = EngCalc.Engine.run(bs);
      return bs.map(b => out(res.get(b.id)));
    },
  };
}
