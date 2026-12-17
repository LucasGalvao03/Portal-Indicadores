/* ===== Textos de meta/desafio nas descrições das abas =====
   As frases de meta/desafio no topo de cada aba eram fixas no HTML. Aqui elas passam a
   ser preenchidas a partir do painel dev (window.metaDe), por DC, e recalculam no render. */
(() => {
  const nf = (v) => v == null ? '—' : Number(v).toLocaleString('pt-BR', {maximumFractionDigits: 2});
  const d = (ind, dc) => (window.metaDe ? window.metaDe(ind, dc) : [null, null]);
  const textos = {
    'meta-off': () => { const [m, x] = d('consolidacao', 'DC-PI2'); return `Meta ${nf(m)}% · desafio ${nf(x)}%`; },
    'meta-noscan': () => { const [m, x] = d('noscan', 'DC-PI2'); return `Meta até ${nf(m)}% · desafio até ${nf(x)}%`; },
    'meta-erro': () => { const [m, x] = d('erro', 'DC-PI2'); return `Meta até ${nf(m)}% · desafio até ${nf(x)}%`; },
    'meta-pont': () => { const [m, x] = d('pontualidade', 'DC-PI2'); return `Meta até ${nf(m)}% de rotas atrasadas · desafio ${nf(x)}%`; },
    'meta-nt': () => `Metas: PI2 até ${nf(d('notracking', 'DC-PI2')[0])} · CE1 até ${nf(d('notracking', 'DC-CE1')[0])} · PI3 até ${nf(d('notracking', 'DC-PI3')[0])}`,
    'meta-hc': () => {
      const p = d('hc', 'DC-PI2'), c = d('hc', 'DC-CE1'), t = d('hc', 'DC-PI3');
      return `Metas: PI2 ${nf(p[0])} · CE1 ${nf(c[0])} · PI3 ${nf(t[0])}. Desafios: PI2 ${nf(p[1])} · CE1 ${nf(c[1])} · PI3 ${nf(t[1])}`;
    },
  };
  const reg = () => {
    if (!window.dash || !window.dash.draw) { setTimeout(reg, 50); return; }
    Object.entries(textos).forEach(([id, fn]) => window.dash.draw(id, (el) => { try { el.textContent = fn(); } catch (e) { /* nada */ } }));
    if (window.dash.render) { try { window.dash.render(); } catch (e) { /* nada */ } }
  };
  reg();
})();
