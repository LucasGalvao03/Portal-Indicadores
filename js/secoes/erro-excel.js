/* ---------- Erro de Triagem no layout do Excel (painel de acompanhamento dos erros de triagem) ---------- */
(() => {
  const DCS = ['DC-PI2', 'DC-CE1', 'DC-PI3'];
  const COR = {'DC-PI2': '#0f7b6c', 'DC-CE1': '#d84315', 'DC-PI3': '#5e35b1'};
  const el = (t, c, x) => PT.el(t, c, x);
  const ISO = (d) => d.toISOString().slice(0, 10);
  const soma = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return ISO(t); };
  const terca = (d) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 5) % 7)); return ISO(t); };
  let diaEscolhido = null, periodo = 'dia', vista = 'erros';
  const perSt = PERIODO.estado();

  const somaErros = (E, dentro, dc) => E.reduce((s, r) => s + (dentro(r.data) && (!dc || r.dc === dc) ? r.n : 0), 0);
  const somaReceb = (R, dentro, dc) => R.reduce((s, r) => s + (dentro(r.data) && (!dc || r.dc === dc) ? r.n : 0), 0);

  function baixar(E, cobre, de, ate) {
    const P = window.PORTAL_ERRO.pacotes;
    let cab, linhas;
    if (P && P.length) { // um pacote por linha, com o waybill
      cab = ['Data', 'DC', 'Waybill', 'DS que recebeu', 'DS correta', 'Cliente'];
      linhas = P.filter((r) => cobre(r.data)).map((r) => [PT.dDataAno(r.data), r.dc, r.waybill || '', r.ds_recebeu, r.ds_destino, r.cliente]);
    } else { // enquanto a lista não existir: o resumo por DS
      cab = ['Data', 'DC', 'DS que recebeu', 'DS correta', 'Erros'];
      linhas = E.filter((r) => cobre(r.data)).map((r) => [PT.dDataAno(r.data), r.dc, r.ds_recebeu, r.ds_destino, r.n]);
    }
    const q = (v) => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const csv = '﻿' + [cab, ...linhas].map((l) => l.map(q).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    a.download = `erro_triagem_${de}${de === ate ? '' : '_a_' + ate}.csv`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // tabela de um DC: DS que recebeu (agrupada) × DS correta × erros
  function painelDC(E, R, dc, cobre, totalErros) {
    const n = somaErros(E, cobre, dc), rec = somaReceb(R, cobre, dc);
    const p = el('div', 'er-dc'); p.style.setProperty('--cor', COR[dc]);
    const h = el('div', 'er-dc-h');
    const l1 = el('div', 'er-dc-l1'); l1.append(el('b', '', dc), el('b', 'er-dc-n', PT.fmt(n, 'int')));
    h.append(l1, el('div', 'er-dc-l2', `Rate ${PT.fmt(rec ? n / rec : 0, 'pct2')}   ·   ${PT.fmt(totalErros ? n / totalErros : 0, 'pct')} dos erros`));
    p.append(h);
    const m = new Map();
    E.filter((r) => r.dc === dc && cobre(r.data)).forEach((r) => { const k = r.ds_recebeu + '|' + r.ds_destino; m.set(k, (m.get(k) || 0) + r.n); });
    const grupos = new Map();
    [...m].forEach(([k, v]) => { const [a, b] = k.split('|'); if (!grupos.has(a)) grupos.set(a, []); grupos.get(a).push([b, v]); });
    const ordem = [...grupos].sort((a, b) => d3.sum(b[1], (x) => x[1]) - d3.sum(a[1], (x) => x[1]));
    const t = el('table', 'er-tbl');
    t.innerHTML = '<thead><tr><th>Station Received</th><th>DS Delivery Station</th><th class="num">Total Erros</th></tr></thead>';
    const tb = el('tbody', '');
    ordem.forEach(([a, lista]) => {
      lista.sort((x, y) => y[1] - x[1]).forEach(([b, v], i) => {
        const tr = el('tr', i === 0 ? 'er-g' : '');
        if (i === 0) { const td = el('td', 'er-rec', a); td.rowSpan = lista.length; tr.append(td); }
        tr.append(el('td', '', b || '—'), el('td', 'num', PT.fmt(v, 'int')));
        tb.append(tr);
      });
    });
    const tf = el('tr', 'er-total'); const td = el('td', '', 'Total Geral'); td.colSpan = 2; tf.append(td, el('td', 'num', PT.fmt(n, 'int'))); tb.append(tf);
    t.append(tb);
    p.append(t);
    return p;
  }

  // histórico de um DC: linha = erros/dia (com rótulo) + barras = acumulado da semana (ter→seg), na cor do DC
  function grafDC(box, E, dc) {
    box.replaceChildren();
    const cor = COR[dc];
    const m = new Map();
    E.filter((r) => r.dc === dc).forEach((r) => m.set(r.data, (m.get(r.data) || 0) + r.n));
    const datas = [...new Set(E.map((r) => r.data))].sort();
    if (!datas.length) { box.append(el('p', 'pt-note', 'Sem histórico ainda.')); return; }
    let sem = null, acc = 0;
    const pts = datas.map((d) => { const v = m.get(d) || 0; const t = terca(d); if (t !== sem) { sem = t; acc = 0; } acc += v; return {d, v, ac: acc}; });
    const W = Math.max(240, box.clientWidth || 360), H = 210, ml = 12, mr = 12, mt = 24, mb = 30;
    const xb = d3.scaleBand().domain(datas).range([ml, W - mr]).padding(0.38);
    const cx = (d) => xb(d) + xb.bandwidth() / 2;
    const ymax = (d3.max(pts, (p) => Math.max(p.v, p.ac)) || 1) * 1.25;
    const y = d3.scaleLinear().domain([0, ymax]).range([H - mb, mt]);
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('height', H).attr('role', 'img').attr('aria-label', `Histórico ${dc}`);
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - ml - mr)).tickFormat(''));
    const nT = Math.max(2, Math.floor((W - ml - mr) / 46)), step = Math.max(1, Math.ceil(datas.length / nT));
    svg.append('g').attr('class', 'axis ns-eixo').attr('transform', `translate(0,${H - mb})`)
      .call(d3.axisBottom(xb).tickValues(datas.filter((_, i) => i % step === 0)).tickFormat(PT.dData).tickSizeOuter(0));
    // barras: acumulado da semana (reseta na terça)
    svg.append('g').selectAll('rect').data(pts).join('rect')
      .attr('x', (p) => xb(p.d)).attr('width', xb.bandwidth()).attr('y', (p) => y(p.ac)).attr('height', (p) => y(0) - y(p.ac))
      .attr('rx', 2).style('fill', cor).attr('opacity', 0.16);
    // linha: erros/dia
    svg.append('path').datum(pts).attr('fill', 'none').style('stroke', cor).attr('stroke-width', 2.2).attr('d', d3.line().x((p) => cx(p.d)).y((p) => y(p.v)));
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (p) => cx(p.d)).attr('cy', (p) => y(p.v)).attr('r', 3.2).style('fill', cor);
    // rótulos de dados (valor do dia)
    svg.append('g').selectAll('text').data(pts).join('text').attr('class', 'off-rot').attr('x', (p) => cx(p.d)).attr('y', (p) => y(p.v) - 8)
      .attr('text-anchor', 'middle').style('fill', cor).text((p) => PT.fmt(p.v, 'int'));
  }

  dash.draw('erro-painel', (box) => {
    const D = window.PORTAL_ERRO;
    if (!D) { box.replaceChildren(el('p', 'pt-note', dash.data('diario').status === 'ok' ? 'Sem dados do Erro de Triagem.' : 'Carregando…')); return; }
    const E = D.erros.filter((r) => DCS.includes(r.dc)), R = D.receb.filter((r) => DCS.includes(r.dc));
    const datas = [...new Set([...E.map((r) => r.data), ...R.map((r) => r.data)])].sort();
    if (!datas.length) { box.replaceChildren(el('p', 'pt-note', 'Sem dados.')); return; }
    const dia = datas.includes(diaEscolhido) ? diaEscolhido : datas[datas.length - 1];
    let de, ate;
    if (periodo === 'intervalo' || periodo === 'datas') { const r = PERIODO.deAte(periodo, datas, perSt); de = r.de; ate = r.ate; }
    else { de = periodo === 'semana' ? terca(dia) : dia; ate = dia; }
    const cobre = PERIODO.cobre(periodo, perSt, de, ate);

    // filtros
    const ctl = el('div', 'pt-controls');
    const lab = el('label', '', 'Dia ');
    const sel = el('select', 'dash-select');
    [...datas].reverse().forEach((d) => { const o = el('option', '', PT.dDataAno(d)); o.value = d; if (d === dia) o.selected = true; sel.append(o); });
    sel.addEventListener('change', () => { diaEscolhido = sel.value; dash.render(); });
    lab.append(sel);
    const seg = el('div', 'pt-seg');
    [['dia', 'Só o dia'], ['semana', 'Semana até o dia']].forEach(([v, t]) => {
      const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(periodo === v));
      b.addEventListener('click', () => { periodo = v; dash.render(); });
      seg.append(b);
    });
    PERIODO.segExtra(periodo, (v) => { periodo = v; dash.render(); }).forEach((b) => seg.append(b));
    const total = somaErros(E, cobre);
    const bt = el('button', 'nt-baixar', `⬇ Baixar base (${PT.fmt(total, 'int')} erros)`);
    bt.type = 'button';
    bt.addEventListener('click', () => baixar(E, cobre, de, ate));
    const pnl = PERIODO.painel(periodo, datas, perSt, () => dash.render());
    const segV = el('div', 'pt-seg');
    [['erros', 'Erros do dia'], ['tendencia', 'Tendência']].forEach(([v, t]) => {
      const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(vista === v));
      b.addEventListener('click', () => { vista = v; dash.render(); });
      segV.append(b);
    });
    const bMulti = PERIODO.botaoMulti(periodo, dia, perSt, (v) => { periodo = v; dash.render(); });
    ctl.append(lab, seg, bMulti, segV, bt);
    if (pnl) ctl.append(pnl);

    // visão Tendência: um card por DC (estilo No Tracking) — linha erros/dia com rótulo + barras do acumulado da semana
    if (vista === 'tendencia') {
      const l3 = el('div', 'nt-l3');
      const alvos = DCS.map((dc) => {
        const c = el('div', 'pt-card'), gx = el('div', 'pt-chart');
        c.append(el('h3', '', `${dc} · Histórico diário`), el('p', 'pt-sub', 'Linha: erros/dia · Barras: acumulado da semana (ter→seg)'), gx);
        l3.append(c); return [gx, dc];
      });
      box.replaceChildren(ctl, l3); // no DOM antes de desenhar (largura correta)
      requestAnimationFrame(() => alvos.forEach(([gx, dc]) => grafDC(gx, E, dc)));
      return;
    }

    // indicadores (coluna da esquerda, como no Excel)
    const n = de === ate ? 1 : Math.round((Date.parse(ate) - Date.parse(de)) / 864e5) + 1;
    const antDe = soma(de, -n), antAte = soma(ate, -n);
    const cobreAnt = (d) => d >= antDe && d <= antAte;
    const totalAnt = somaErros(E, cobreAnt), rec = somaReceb(R, cobre);
    const evol = total - totalAnt;
    const ind = el('div', 'er-ind');
    const kpi = (tit, v, cor, cls) => { const k = el('div', 'er-kpi'); k.style.setProperty('--cor', cor); k.append(el('div', 'er-kpi-h', tit), el('div', 'er-kpi-v ' + (cls || ''), v)); return k; };
    ind.append(
      el('div', 'er-ind-t', 'Indicadores'),
      kpi('Total erros', PT.fmt(total, 'int'), '#2d9cdb'),
      kpi(de === ate ? 'Total D-1' : 'Período anterior', PT.fmt(totalAnt, 'int'), '#9aa5b1'),
      kpi('Evolução', (evol > 0 ? '+' : '') + PT.fmt(evol, 'int'), '#eb5757', evol > 0 ? 'pt-bad' : evol < 0 ? 'pt-good' : ''),
      kpi('Taxa de erro (rate)', PT.fmt(rec ? total / rec : 0, 'pct2'), '#f2c94c', 'er-amarelo'),
    );

    const dcs = el('div', 'er-dcs');
    DCS.forEach((dc) => dcs.append(painelDC(E, R, dc, cobre, total)));
    const corpo = el('div', 'er-corpo');
    corpo.append(ind, dcs);
    box.replaceChildren(ctl, corpo);
  });

  // ---- Postar: Relatório de Erros de Triagem (bilíngue ZH-PT) ABAIXO dos prints + PDF Mini + Base ----
  const RESP = {'DC-PI2': 'Antonio Emerson', 'DC-CE1': 'Grayce Hellen', 'DC-PI3': 'Abimael Soares'};
  function janelaErro(E, R) {
    const datas = [...new Set([...E.map((r) => r.data), ...R.map((r) => r.data)])].sort();
    const selDom = document.querySelector('#erro select.dash-select');
    const dia = (selDom && /^\d{4}-\d{2}-\d{2}$/.test(selDom.value)) ? selDom.value : (datas.length ? datas[datas.length - 1] : null);
    if (!dia) return null;
    const chips = [...document.querySelectorAll('#erro .per-chip input[type=checkbox]:checked')]
      .map((c) => { const p = c.closest('.per-chip'), s = p && p.querySelector('span'); return (s ? s.textContent : '').trim(); })
      .filter((t) => /^\d{2}\/\d{2}\/\d{4}$/.test(t)).map((t) => { const [d, m, y] = t.split('/'); return `${y}-${m}-${d}`; }).sort();
    if (chips.length) return {de: chips[0], ate: chips[chips.length - 1]};
    const press = [...document.querySelectorAll('#erro .pt-seg button[aria-pressed="true"]')].map((b) => b.textContent.trim());
    const ds = [...document.querySelectorAll('#erro input[type=date]')].map((i) => i.value).filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)).sort();
    if (press.some((t) => /intervalo/i.test(t)) && ds.length >= 2) return {de: ds[0], ate: ds[ds.length - 1]};
    if (press.some((t) => /semana/i.test(t))) return {de: terca(dia), ate: dia};
    return {de: dia, ate: dia};
  }
  function calcErro() {
    const D = window.PORTAL_ERRO; if (!D) return null;
    const E = D.erros.filter((r) => DCS.includes(r.dc)), R = D.receb.filter((r) => DCS.includes(r.dc));
    const w = janelaErro(E, R); if (!w) return null;
    const {de, ate} = w;
    const cobre = (d) => d >= de && d <= ate;
    const n = de === ate ? 1 : Math.round((Date.parse(ate) - Date.parse(de)) / 864e5) + 1;
    const antDe = soma(de, -n), antAte = soma(ate, -n);
    const cobreAnt = (d) => d >= antDe && d <= antAte;
    const total = somaErros(E, cobre), totalAnt = somaErros(E, cobreAnt), evol = total - totalAnt;
    const rec = somaReceb(R, cobre), rate = rec ? total / rec : 0;
    const porDc = DCS.map((dc) => { const er = somaErros(E, cobre, dc), rc = somaReceb(R, cobre, dc); return {dc, erros: er, rate: rc ? er / rc : 0}; });
    const dataRot = de === ate ? PT.dData(ate) : `${PT.dData(de)} a ${PT.dData(ate)}`;
    return {de, ate, dataRot, total, totalAnt, evol, rate, porDc};
  }
  window.PORTAL_POSTAR = window.PORTAL_POSTAR || {};
  window.PORTAL_POSTAR.erro = {
    textoDepois: true,
    comBase: true, // Erro de Triagem anexa a base JUNTO com o PDF Mini
    titulo: () => { const c = calcErro(); return `Erro de Triagem${c ? ' · ' + c.dataRot : ''}`; },
    resumo: () => {
      const c = calcErro(); if (!c) return ['Sem dados do Erro de Triagem.'];
      const seta = c.evol > 0 ? '▲' : c.evol < 0 ? '▼' : '=', sinal = c.evol > 0 ? '+' : c.evol < 0 ? '-' : '';
      const rateLinha = c.porDc.map((d) => `${d.dc}: ${PT.fmt(d.rate, 'pct2')}`).join('   |   ');
      const errosLinha = c.porDc.map((d) => `${d.dc}: ${PT.fmt(d.erros, 'int')} erros`).join('   |   ');
      const comErro = c.porDc.filter((d) => d.erros > 0).map((d) => `{{at:${d.dc}}}`);
      const linhas = [
        '分拣错误报告 - RELATÓRIO DE ERROS DE TRIAGEM',
        '',
        `日期 - Data: ${c.dataRot}`,
        '',
        `1. 分拣错误总数 - Total de erros de triagem: ${PT.fmt(c.total, 'int')}`,
        '',
        `2. 前一天分拣错误总数 - Total de erros de triagem dia anterior: ${PT.fmt(c.totalAnt, 'int')}`,
        '',
        `3. 分拣错误趋势 - Evolução de erros de triagem: ${seta} ${sinal}${PT.fmt(Math.abs(c.evol), 'int')}`,
        '',
        `4. 分拣错误率 - Taxa de erros de triagem (Rate): ${PT.fmt(c.rate, 'pct2')}`,
        '',
        rateLinha,
        errosLinha,
      ];
      if (comErro.length) linhas.push('', comErro.join(' '));
      linhas.push('', '{{atger:Jesse}} {{atger:Jansen}} {{atger:Sara}}');
      return linhas;
    },
    anexos: async (imagens) => {
      const c = calcErro(); if (!c) return [];
      const seta = c.evol > 0 ? '▲' : c.evol < 0 ? '▼' : '=', sinal = c.evol > 0 ? '+' : c.evol < 0 ? '-' : '';
      const dcs = [
        {dc: 'Nordeste II', resp: null, linhas: [
          {rot: 'Total de erros', val: PT.fmt(c.total, 'int')},
          {rot: 'Dia anterior', val: PT.fmt(c.totalAnt, 'int')},
          {rot: 'Evolução', val: `${seta} ${sinal}${PT.fmt(Math.abs(c.evol), 'int')}`},
          {rot: 'Taxa de erro', val: PT.fmt(c.rate, 'pct2')},
        ]},
        ...c.porDc.map((d) => ({dc: d.dc, resp: RESP[d.dc], linhas: [
          {rot: 'Erros', val: PT.fmt(d.erros, 'int')},
          {rot: 'Taxa de erro', val: PT.fmt(d.rate, 'pct2')},
        ]})),
      ];
      const pdf = await window.PORTAL_MINIPDF({
        titulo: 'Erro de Triagem',
        descricao: 'Erros de triagem por DC',
        periodo: c.dataRot,
        dcs, extras: [],
        gerentes: ['Jesse', 'Jansen', 'Sara'],
        imagens: imagens || [],
        nomeArquivo: `Erro_Triagem_${String(c.ate).replace(/-/g, '')}.pdf`,
      });
      return [pdf];
    },
  };
})();
