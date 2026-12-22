/* ---------- OffLoading no layout do Excel (OffLoading/ConsolidateBag Monitoramento) ---------- */
(() => {
  const DCS = ['DC-PI2', 'DC-CE1', 'DC-PI3'];
  const el = (t, c, x) => PT.el(t, c, x);
  const ISO = (d) => d.toISOString().slice(0, 10);
  const soma = (d, dias) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + dias); return ISO(t); };
  const terca = (d) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 5) % 7)); return ISO(t); };
  let diaEscolhido = null; // null = último dia com dados
  let modo = 'dia';             // 'dia' = visão diária · 'hora' = pacotes por hora (como a aba "Por Hora" do Excel)
  let periodoOff = null;        // null = diária/hora · 'intervalo'/'datas' = visão somada do período
  let multiDia = false;         // dentro da Visão diária: somar vários dias marcados
  const diasSel = new Set();    // dias marcados no modo "vários dias"
  const perSt = PERIODO.estado();
  const ORDEM_H = [...Array(24)].map((_, i) => (i + 6) % 24); // o dia operacional vai das 06h às 05h
  const hh = (h) => String(h).padStart(2, '0') + 'h';

  // barras de uma série por hora (06h → 05h), com o valor em cima de cada barra
  function barrasHora(box, vals, cor, titulo) {
    box.replaceChildren();
    const W = Math.max(280, box.clientWidth || 400), H = 230, ml = 8, mr = 8, mt = 22, mb = 34;
    const max = d3.max(vals) || 1;
    const x = d3.scaleBand().domain(ORDEM_H.map(hh)).range([ml, W - mr]).padding(0.18);
    const y = d3.scaleLinear().domain([0, max * 1.15]).range([H - mb, mt]);
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('height', H).attr('role', 'img').attr('aria-label', titulo);
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - ml - mr)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mb})`).call(d3.axisBottom(x).tickSizeOuter(0))
      .selectAll('text').attr('transform', 'rotate(-90)').attr('text-anchor', 'end').attr('dx', '-0.6em').attr('dy', '-0.4em');
    const dados = ORDEM_H.map((h, i) => ({h, v: vals[i]})).filter((d) => d.v > 0);
    svg.append('g').selectAll('rect').data(dados).join('rect').attr('x', (d) => x(hh(d.h))).attr('width', x.bandwidth())
      .attr('y', (d) => y(d.v)).attr('height', (d) => y(0) - y(d.v)).attr('rx', 2).style('fill', cor)
      .append('title').text((d) => `${hh(d.h)}: ${PT.fmt(d.v, 'int')}`);
    svg.append('g').selectAll('text').data(dados).join('text').attr('class', 'off-rot')
      .attr('transform', (d) => `translate(${x(hh(d.h)) + x.bandwidth() / 2 + 4},${y(d.v) - 4}) rotate(-90)`)
      .style('fill', 'var(--color-fg)').text((d) => PT.fmt(d.v, 'int'));
  }

  // um DC no layout do Excel: 4 quadros + descarregamento por hora + consolidação por hora
  function painelHora(horas, dc, dia, rotulo) {
    const ph = porHora(horas, dia, dc), m = new Map(ph.map((x) => [x.hora, x]));
    const rec = ORDEM_H.map((h) => (m.get(h) || {}).rec || 0), con = ORDEM_H.map((h) => (m.get(h) || {}).con || 0);
    const tRec = d3.sum(rec), tCon = d3.sum(con), horasMov = ORDEM_H.filter((_, i) => rec[i] > 0 || con[i] > 0).length;
    const picoDe = (v) => { const i = v.indexOf(d3.max(v)); return d3.max(v) > 0 ? `Pico ${hh(ORDEM_H[i])} · ${PT.fmt(v[i], 'int')}` : 'Pico - · 0'; };
    const p = el('div', 'off-dc');
    const h = el('div', 'off-dc-h');
    const nome = el('b', '', dc); nome.style.setProperty('--cor', PT.cor(dc));
    h.append(nome, el('span', 'sep', '|'), el('span', '', 'Descarregamento x Consolidação por hora'), el('span', 'sep', '|'), el('span', '', rotulo || PT.dData(dia)));
    const corpo = el('div', 'off-hora-b');
    const kpis = el('div', 'off-kpis');
    const kpi = (rot, valor, sub) => { const k = el('div', 'off-kpi'); k.append(el('div', 'off-kpi-h', rot), el('div', 'off-kpi-v', valor), el('div', 'off-sub', sub)); return k; };
    kpis.append(
      kpi('Descarregado', PT.fmt(tRec, 'int'), picoDe(rec)),
      kpi('Consolidado', PT.fmt(tCon, 'int'), picoDe(con)),
      kpi('% Consolidado', tRec ? PT.fmt(tCon / tRec, 'pct') : '0,0%', `Horas com movimento: ${horasMov} h`),
      kpi('Média por hora', horasMov ? `${PT.fmt(tRec / horasMov, 'int')} / ${PT.fmt(tCon / horasMov, 'int')}` : '0', 'descarreg. / consol. por hora'),
    );
    kpis.lastChild.querySelector('.off-kpi-v').classList.add('menor');
    const g1 = el('div', 'off-hora-g'), g2 = el('div', 'off-hora-g');
    const c1 = el('div', 'pt-chart'), c2 = el('div', 'pt-chart');
    g1.append(el('div', 'off-hora-t', 'Descarregamento por hora'), c1);
    g2.append(el('div', 'off-hora-t con', 'Consolidação por hora'), c2);
    corpo.append(kpis, g1, g2);
    p.append(h, corpo);
    requestAnimationFrame(() => { barrasHora(c1, rec, 'var(--pt-c1)', `Descarregamento por hora · ${dc}`); barrasHora(c2, con, 'var(--off-teal)', `Consolidação por hora · ${dc}`); });
    return p;
  }
  // linhas por hora de um dia (todos os DCs somados ou um DC)
  // dia pode ser uma string (um dia) ou um Set de dias (modo "vários dias")
  const emDia = (dia, d) => (dia instanceof Set ? dia.has(d) : d === dia);
  const porHora = (horas, dia, dc) => {
    const m = new Map();
    for (const r of horas) if (emDia(dia, r.data) && (dc === 'Nordeste II' || r.dc === dc)) {
      const x = m.get(r.hora) || {hora: r.hora, rec: 0, con: 0}; x.rec += r.recebido; x.con += r.consolidado; m.set(r.hora, x);
    }
    return [...m.values()].sort((a, b) => a.hora - b.hora);
  };
  const pico = (linhas, campo) => { let m = null; for (const x of linhas) if (x[campo] > 0 && (!m || x[campo] > m[campo])) m = x; return m ? String(m.hora).padStart(2, '0') + 'h' : '—'; };
  // 1º e último bipe (hora com descarregamento) do dia operacional; a data acompanha a virada (horas 0–5 caem no dia seguinte)
  const dmBip = (dia, h) => { const d = h >= 6 ? dia : soma(dia, 1); return `${d.slice(8, 10)}/${d.slice(5, 7)} ${hh(h)}`; };
  const bipes = (ph) => { const hs = ORDEM_H.filter((h) => { const x = ph.find((e) => e.hora === h); return x && x.rec > 0; }); return hs.length ? {ini: hs[0], fim: hs[hs.length - 1]} : null; };

  // soma recebido/consolidado de um conjunto de linhas entre duas datas (inclusive)
  const total = (rows, de, ate, dc) => {
    let rec = 0, con = 0;
    for (const r of rows) if (r.data >= de && r.data <= ate && (!dc || r.dc === dc)) { rec += r.recebido_off || 0; con += r.consolidado || 0; }
    return {rec, con, taxa: rec ? con / rec : null};
  };
  // variação: ▲/▼ com cor (para cima é bom)
  const variacao = (atual, ant, pp) => {
    if (atual == null || ant == null || (!pp && !ant)) return null;
    const d = pp ? (atual - ant) * 100 : (atual - ant) / ant;
    const txt = pp ? PT.fmt(Math.abs(d), 'dec1') + ' pp' : PT.fmt(Math.abs(d), 'pct');
    return {seta: d > 0 ? '▲' : d < 0 ? '▼' : '=', cls: d > 0 ? 'pt-good' : d < 0 ? 'pt-bad' : '', txt};
  };
  const linhaVar = (rotulo, valorAnt, v) => {
    const p = el('div', 'off-sub');
    if (valorAnt == null) { p.textContent = rotulo + ' sem dados'; return p; }
    p.append(document.createTextNode(`${rotulo} ${valorAnt} `));
    if (v) p.append(el('span', v.cls, `${v.seta} ${v.txt}`));
    return p;
  };

  // ----- cartões do topo (Nordeste II) -----
  const cartao = (titulo, valor, faixa) => {
    const c = el('div', 'off-top');
    c.append(el('div', 'off-top-h', titulo), el('div', 'off-top-v', valor), faixa);
    return c;
  };
  const faixa = (ant, v, mes) => {
    const f = el('div', 'off-top-f');
    f.append(el('span', 'muted', 'Dia anterior '), el('b', '', ant), document.createTextNode(' '));
    if (v) f.append(el('span', v.cls, `${v.seta} ${v.txt}`));
    f.append(el('span', 'sep', '|'), el('span', 'muted', 'Mês '), el('b', '', mes));
    return f;
  };
  // destaque "bateu a meta" de consolidação (80% = meta · 90% = desafio) — helper genérico
  const marcaMeta = (alvo, taxa, cabecalho, dc) => { const g = window.metaDe ? window.metaDe('consolidacao', dc || 'DC-PI2') : [80, 90]; return PT.marcaMeta(alvo, {valor: taxa, meta: (g[0] != null ? g[0] : 80) / 100, desafio: (g[1] != null ? g[1] : 90) / 100, cabecalho}); }; // metas do painel dev (consolidação em %)

  // ----- gráfico dos últimos 7 dias: recebido e consolidado (eixo esquerdo) + % (eixo direito) -----
  function grafico(box, dias, dc) {
    box.replaceChildren();
    const W = Math.max(300, box.clientWidth || 600), H = 230, ml = 46, mr = 46, mt = 22, mb = 24;
    box.append(PT.legend([{name: 'Consolidado', color: 'var(--pt-c2)'}, {name: '% Consolidado', color: 'var(--color-fg-muted)'}]));
    const svg = d3.select(box).append('svg').attr('width', '100%').attr('height', H).attr('role', 'img').attr('aria-label', 'Consolidado e taxa dos últimos 7 dias');
    const x = d3.scalePoint().domain(dias.map((d) => d.data)).range([ml, W - mr]).padding(0.4);
    const y = d3.scaleLinear().domain([0, (d3.max(dias, (d) => d.con) || 1) * 1.18]).nice(4).range([H - mb, mt]);
    const tx = dias.filter((d) => d.taxa != null).map((d) => d.taxa);
    const y2 = d3.scaleLinear().domain([0, Math.max(1.2, (d3.max(tx) || 1) * 1.1)]).range([H - mb, mt]);
    svg.append('g').attr('class', 'grid').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - ml - mr)).tickFormat(''));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${ml},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => PT.fmt(v, 'int')).tickSize(0)).call((g) => g.select('.domain').remove());
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${W - mr},0)`).call(d3.axisRight(y2).ticks(4).tickFormat((v) => PT.fmt(v * 100, 'int') + '%').tickSize(0)).call((g) => g.select('.domain').remove());
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mb})`).call(d3.axisBottom(x).tickFormat(PT.dData).tickSizeOuter(0));
    const ref = svg.append('g').attr('class', 'ref');
    const gMeta = window.metaDe ? window.metaDe('consolidacao', dc || 'DC-PI2') : [80]; const mPct = gMeta[0] != null ? gMeta[0] : 80, yMeta = mPct / 100;
    ref.append('line').attr('x1', ml).attr('x2', W - mr).attr('y1', y2(yMeta)).attr('y2', y2(yMeta));
    ref.append('text').attr('x', W - mr - 4).attr('y', y2(yMeta) + 13).attr('text-anchor', 'end').text('Meta ' + mPct + '%');
    const serie = (campo, cor, escala, tracejado, rotulo) => {
      const pts = dias.filter((d) => d[campo] != null);
      svg.append('path').datum(pts).attr('fill', 'none').style('stroke', cor).attr('stroke-width', 2.2).attr('stroke-dasharray', tracejado ? '5 4' : null)
        .attr('d', d3.line().x((d) => x(d.data)).y((d) => escala(d[campo])));
      svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (d) => x(d.data)).attr('cy', (d) => escala(d[campo])).attr('r', 3.5).style('fill', cor);
      if (rotulo) svg.append('g').selectAll('text').data(pts).join('text').attr('class', 'off-rot').attr('x', (d) => x(d.data)).attr('y', (d) => escala(d[campo]) - 8)
        .attr('text-anchor', 'middle').style('fill', cor).text((d) => rotulo(d[campo]));
    };
    serie('con', 'var(--pt-c2)', y, false);
    serie('taxa', 'var(--color-fg-muted)', y2, true, (v) => PT.fmt(v, 'pct'));
    const tip = (() => { const t = el('div', 'pt-tip'); t.hidden = true; box.append(t); return t; })();
    svg.append('g').selectAll('rect').data(dias).join('rect').attr('x', (d) => x(d.data) - x.step() / 2).attr('width', x.step()).attr('y', mt).attr('height', H - mt - mb).attr('fill', 'transparent')
      .on('pointermove', (ev, d) => {
        tip.replaceChildren(el('div', 't', PT.dDataAno(d.data)), el('div', '', 'Recebido: ' + PT.fmt(d.rec, 'int')), el('div', '', 'Consolidado: ' + PT.fmt(d.con, 'int')), el('div', '', '% Consolidado: ' + PT.fmt(d.taxa, 'pct')));
        tip.hidden = false;
        const [bx, by] = d3.pointer(ev, box);
        tip.style.left = Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, bx + 12)) + 'px'; tip.style.top = Math.max(0, by - 10) + 'px';
      })
      .on('pointerleave', () => { tip.hidden = true; });
  }

  // ----- painel de um DC -----
  function painel(rows, dc, dia, mesIni, horas) {
    const p = el('div', 'off-dc');
    const d0 = total(rows, dia, dia, dc), da = total(rows, soma(dia, -1), soma(dia, -1), dc);
    const semIni = terca(dia), sem = total(rows, semIni, dia, dc), semAnt = total(rows, soma(semIni, -7), soma(semIni, -1), dc);
    const mes = total(rows, mesIni, dia, dc);
    const mesAntIni = window.PORTAL_MES.ini(soma(mesIni, -1)), mesAnt = total(rows, mesAntIni, soma(mesIni, -1), dc);
    const temDia = (t) => t.rec > 0 || t.con > 0;

    const h = el('div', 'off-dc-h');
    const nome = el('b', '', dc); nome.style.setProperty('--cor', PT.cor(dc));
    h.append(nome, el('span', 'sep', '|'), el('span', '', `Recebido x Consolidado · últimos 7 dias até ${PT.dData(dia)}`));
    const ph = porHora(horas, dia, dc);
    if (ph.length) h.append(el('span', 'off-pico', `Pico receb. ${pico(ph, 'rec')} · Pico consol. ${pico(ph, 'con')}`));
    const bp = bipes(ph);
    if (bp) h.append(el('span', 'off-bipe', `🟢 1º bipe: ${dmBip(dia, bp.ini)}  ·  🔴 último bipe: ${dmBip(dia, bp.fim)}`));
    const corpo = el('div', 'off-dc-b');
    const kpis = el('div', 'off-kpis');
    const kpi = (rot, valor, sub, seta) => {
      const k = el('div', 'off-kpi');
      const v = el('div', 'off-kpi-v', valor);
      if (seta) v.append(el('span', 'off-seta ' + seta.cls, seta.seta));
      k.append(el('div', 'off-kpi-h', rot), v, sub);
      return k;
    };
    const vSem = sem.taxa != null && semAnt.taxa != null ? variacao(sem.taxa, semAnt.taxa, true) : null;
    const vMes = mes.taxa != null && mesAnt.taxa != null ? variacao(mes.taxa, mesAnt.taxa, true) : null;
    kpis.append(
      kpi('Recebido (dia)', PT.fmt(d0.rec, 'int'), linhaVar('Dia ant.', temDia(da) ? PT.fmt(da.rec, 'int') : null, variacao(d0.rec, da.rec))),
      kpi('Consolid. (dia)', PT.fmt(d0.con, 'int'), linhaVar('Dia ant.', temDia(da) ? PT.fmt(da.con, 'int') : null, variacao(d0.con, da.con))),
      kpi('% Semana', PT.fmt(sem.taxa, 'pct'), linhaVar('Sem. ant.', semAnt.taxa != null ? PT.fmt(semAnt.taxa, 'pct') : null, vSem), vSem && vSem.seta !== '=' ? vSem : null),
      kpi('% Mês', PT.fmt(mes.taxa, 'pct'), linhaVar('Mês ant.', mesAnt.taxa != null ? PT.fmt(mesAnt.taxa, 'pct') : null, vMes), vMes && vMes.seta !== '=' ? vMes : null),
    );
    const dias = [];
    for (let i = 6; i >= 0; i--) { const d = soma(dia, -i), t = total(rows, d, d, dc); dias.push({data: d, rec: t.rec, con: t.con, taxa: t.taxa}); }
    const g = el('div', 'pt-chart off-graf');
    corpo.append(kpis, g);
    p.append(h, corpo);
    marcaMeta(p, sem.taxa, h, dc); // destaca o DC quando a % da semana bate a meta
    requestAnimationFrame(() => grafico(g, dias, dc)); // precisa estar na página para medir a largura
    return p;
  }

  // ----- painel de um DC no modo "vários dias": mesma estrutura do painel diário
  //       (4 cards + gráfico), só que os números são a soma dos dias marcados -----
  function painelAcum(rows, dc, diasArr, diaRef) {
    let rec = 0, con = 0, nd = 0;
    diasArr.forEach((d) => { const t = total(rows, d, d, dc); if (t.rec > 0 || t.con > 0) nd++; rec += t.rec; con += t.con; });
    // % Semana e % Mês continuam sendo a semana/mês atual (referência = último dia), como no painel diário
    const semIni = terca(diaRef), sem = total(rows, semIni, diaRef, dc), semAnt = total(rows, soma(semIni, -7), soma(semIni, -1), dc);
    const mesIni = window.PORTAL_MES.ini(diaRef), mes = total(rows, mesIni, diaRef, dc);
    const mesAntIni = window.PORTAL_MES.ini(soma(mesIni, -1)), mesAnt = total(rows, mesAntIni, soma(mesIni, -1), dc);
    const vSem = sem.taxa != null && semAnt.taxa != null ? variacao(sem.taxa, semAnt.taxa, true) : null;
    const vMes = mes.taxa != null && mesAnt.taxa != null ? variacao(mes.taxa, mesAnt.taxa, true) : null;
    const p = el('div', 'off-dc');
    const h = el('div', 'off-dc-h');
    const nome = el('b', '', dc); nome.style.setProperty('--cor', PT.cor(dc));
    h.append(nome, el('span', 'sep', '|'), el('span', '', `Recebido x Consolidado · ${diasArr.length} dia(s) marcado(s)`));
    const corpo = el('div', 'off-dc-b');
    const kpis = el('div', 'off-kpis');
    const kpi = (rot, valor, sub, seta) => {
      const k = el('div', 'off-kpi');
      const v = el('div', 'off-kpi-v', valor);
      if (seta) v.append(el('span', 'off-seta ' + seta.cls, seta.seta));
      k.append(el('div', 'off-kpi-h', rot), v, sub);
      return k;
    };
    kpis.append(
      kpi('Recebido (período)', PT.fmt(rec, 'int'), el('div', 'off-sub', `${diasArr.length} dia(s) somados`)),
      kpi('Consolid. (período)', PT.fmt(con, 'int'), el('div', 'off-sub', `dias com dados: ${nd}`)),
      kpi('% Semana', PT.fmt(sem.taxa, 'pct'), linhaVar('Sem. ant.', semAnt.taxa != null ? PT.fmt(semAnt.taxa, 'pct') : null, vSem), vSem && vSem.seta !== '=' ? vSem : null),
      kpi('% Mês', PT.fmt(mes.taxa, 'pct'), linhaVar('Mês ant.', mesAnt.taxa != null ? PT.fmt(mesAnt.taxa, 'pct') : null, vMes), vMes && vMes.seta !== '=' ? vMes : null),
    );
    const dias = []; // gráfico fixo: últimos 7 dias (semana atual), independe dos dias marcados
    for (let i = 6; i >= 0; i--) { const d = soma(diaRef, -i), t = total(rows, d, d, dc); dias.push({data: d, rec: t.rec, con: t.con, taxa: t.taxa}); }
    const g = el('div', 'pt-chart off-graf');
    corpo.append(kpis, g);
    p.append(h, corpo);
    marcaMeta(p, sem.taxa, h, dc); // destaca o DC quando a % da semana bate a meta
    requestAnimationFrame(() => grafico(g, dias, dc)); // precisa estar na página para medir a largura
    return p;
  }

  dash.draw('off-painel', (box) => {
    const g = dash.data('off_todos');
    if (g.status !== 'ok') { box.replaceChildren(el('p', 'pt-note', g.status === 'error' ? 'Falha ao carregar.' : 'Carregando…')); return; }
    const rows = g.data;
    const datas = [...new Set(rows.filter((r) => r.recebido_off > 0 || r.consolidado > 0).map((r) => r.data))].sort();
    if (!datas.length) { box.replaceChildren(el('p', 'pt-note', 'Sem dados.')); return; }
    const dia = datas.includes(diaEscolhido) ? diaEscolhido : datas[datas.length - 1];
    const mesIni = window.PORTAL_MES.ini(dia);

    // seletor do dia (como a linha do tempo do Excel)
    const ctl = el('div', 'pt-controls');
    const lab = el('label', '', 'Dia ');
    const sel = el('select', 'dash-select');
    [...datas].reverse().forEach((d) => { const o = el('option', '', PT.dDataAno(d)); o.value = d; if (d === dia) o.selected = true; sel.append(o); });
    sel.addEventListener('change', () => { diaEscolhido = sel.value; dash.render(); });
    lab.append(sel); ctl.append(lab);
    // troca entre a visão diária e a de pacotes por hora
    const seg = el('div', 'pt-seg');
    [['dia', 'Visão diária'], ['hora', 'Pacotes por hora']].forEach(([v, t]) => {
      const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(!periodoOff && modo === v));
      b.addEventListener('click', () => { modo = v; periodoOff = null; dash.render(); });
      seg.append(b);
    });
    PERIODO.segExtra(periodoOff || '', (v) => { periodoOff = v; dash.render(); }).forEach((b) => seg.append(b));
    ctl.append(seg);
    // somar vários dias marcados (vale na Visão diária e no Pacotes por hora)
    if ((modo === 'dia' || modo === 'hora') && !periodoOff) {
      const bMulti = el('button', 'off-multi-b' + (multiDia ? ' on' : ''), multiDia ? '✓ Vários dias' : '+ Somar vários dias');
      bMulti.type = 'button'; bMulti.setAttribute('aria-pressed', String(multiDia));
      bMulti.addEventListener('click', () => { multiDia = !multiDia; if (multiDia && !diasSel.size) diasSel.add(dia); dash.render(); });
      ctl.append(bMulti);
      if (multiDia) {
        const wrap = el('div', 'per-datas');
        const acoes = el('div', 'per-acoes');
        const bTudo = el('button', '', 'Marcar todas'); bTudo.type = 'button';
        const bLim = el('button', '', 'Limpar'); bLim.type = 'button';
        bTudo.addEventListener('click', () => { datas.forEach((d) => diasSel.add(d)); dash.render(); });
        bLim.addEventListener('click', () => { diasSel.clear(); dash.render(); });
        acoes.append(el('span', 'per-tit', 'Escolha os dias:'), bTudo, bLim,
          el('span', 'per-conta', diasSel.size ? `${diasSel.size} selecionada(s)` : 'nenhuma selecionada'));
        const grid = el('div', 'per-grid');
        [...datas].reverse().forEach((d) => {
          const lb = el('label', 'per-chip' + (diasSel.has(d) ? ' on' : '')); const c = el('input'); c.type = 'checkbox'; c.checked = diasSel.has(d);
          c.addEventListener('change', () => { c.checked ? diasSel.add(d) : diasSel.delete(d); dash.render(); });
          lb.append(c, el('span', '', PT.dDataAno(d))); grid.append(lb);
        });
        wrap.append(acoes, grid); ctl.append(wrap);
      }
    }
    if (periodoOff) { // visão somada do período (Intervalo / Datas)
      const rr = PERIODO.deAte(periodoOff, datas, perSt), de = rr.de, ate = rr.ate;
      const cobre = PERIODO.cobre(periodoOff, perSt, de, ate);
      const totSet = (dc) => { let rec = 0, con = 0; for (const x of rows) if (cobre(x.data) && (!dc || x.dc === dc)) { rec += x.recebido_off || 0; con += x.consolidado || 0; } return {rec, con, taxa: rec ? con / rec : null}; };
      const pnl = PERIODO.painel(periodoOff, datas, perSt, () => dash.render()); if (pnl) ctl.append(pnl);
      const T = totSet();
      const rot = periodoOff === 'datas' ? `${perSt.dias.size} dia(s) escolhido(s)` : `${PT.dDataAno(de)} a ${PT.dDataAno(ate)}`;
      const top = el('div', 'off-tops');
      const cartaoS = (titulo, valor) => { const c = el('div', 'off-top'); c.append(el('div', 'off-top-h', titulo), el('div', 'off-top-v', valor)); return c; };
      top.append(cartaoS('Total Recebido', PT.fmt(T.rec, 'int')), cartaoS('Total Consolidado', PT.fmt(T.con, 'int')), cartaoS('Consolidado x Recebido %', PT.fmt(T.taxa ?? 0, 'pct')));
      const tc = el('div', 'pt-card');
      tc.append(el('h3', '', `Resumo por DC · ${rot}`));
      const tb = el('table', 'hc-tbl'); tb.innerHTML = '<thead><tr><th>DC</th><th class="num">Recebido</th><th class="num">Consolidado</th><th class="num">% Consolidado</th></tr></thead>';
      const body = el('tbody', '');
      DCS.forEach((dc) => { const t = totSet(dc); const tr = el('tr', ''); tr.append(el('td', '', dc), el('td', 'num', PT.fmt(t.rec, 'int')), el('td', 'num', PT.fmt(t.con, 'int')), el('td', 'num', PT.fmt(t.taxa ?? 0, 'pct'))); body.append(tr); });
      tb.append(body); const w = el('div', 'pt-tbl-wrap'); w.append(tb); tc.append(w);
      box.replaceChildren(ctl, top, tc);
      return;
    }
    const gh = dash.data('off_hora'), horas = gh.status === 'ok' ? gh.data : [];
    if (modo === 'hora') {
      const selH = multiDia ? new Set([...diasSel].filter((d) => datas.includes(d))) : null;
      const usarSet = selH && selH.size > 0;
      const alvo = usarSet ? selH : dia;
      const rot = usarSet ? `${selH.size} dia(s) marcado(s)` : PT.dDataAno(dia);
      const temHora = usarSet ? horas.some((r) => selH.has(r.data)) : horas.some((r) => r.data === dia);
      box.replaceChildren(ctl, el('h3', 'off-hora-titulo', `OffLoading/ConsolidateBag — Pacotes por hora (Nordeste II) · ${rot}`),
        ...(temHora ? DCS.map((dc) => painelHora(horas, dc, alvo, rot)) : [el('p', 'pt-note', 'Sem dados por hora para o período.')]));
      return;
    }

    // modo "vários dias": soma dos dias marcados (cards grandes + painéis por DC)
    if (multiDia) {
      const sel = [...diasSel].filter((d) => datas.includes(d)).sort();
      if (!sel.length) { box.replaceChildren(ctl, el('p', 'pt-note', 'Marque pelo menos um dia para ver o acumulado.')); return; }
      const totSet = (dc) => { let rec = 0, con = 0; for (const x of rows) if (diasSel.has(x.data) && (!dc || x.dc === dc)) { rec += x.recebido_off || 0; con += x.consolidado || 0; } return {rec, con, taxa: rec ? con / rec : null}; };
      const T = totSet();
      const fMedia = (val) => { const f = el('div', 'off-top-f'); f.append(el('span', 'muted', `${sel.length} dia(s) · média/dia `), el('b', '', val)); return f; };
      const fRange = () => { const f = el('div', 'off-top-f'); f.append(el('span', 'muted', sel.length > 1 ? `${PT.dData(sel[0])} a ${PT.dData(sel[sel.length - 1])}` : PT.dDataAno(sel[0])), el('span', 'sep', '|'), el('span', 'muted', `${sel.length} dia(s)`)); return f; };
      const top = el('div', 'off-tops');
      top.append(
        cartao('Total Recebido', PT.fmt(T.rec, 'int'), fMedia(PT.fmt(T.rec / sel.length, 'int'))),
        cartao('Total Consolidado', PT.fmt(T.con, 'int'), fMedia(PT.fmt(T.con / sel.length, 'int'))),
        cartao('Consolidado x Recebido %', PT.fmt(T.taxa ?? 0, 'pct'), fRange()),
      );
      const ultimo = datas[datas.length - 1]; // fim da semana mostrada no gráfico
      marcaMeta(top.children[2], T.taxa, top.children[2].querySelector('.off-top-h'));
      box.replaceChildren(ctl, top, ...DCS.map((dc) => painelAcum(rows, dc, sel, ultimo)));
      return;
    }

    // cartões do topo
    const d0 = total(rows, dia, dia), da = total(rows, soma(dia, -1), soma(dia, -1)), mes = total(rows, mesIni, dia);
    const top = el('div', 'off-tops');
    top.append(
      cartao('Total Recebido', PT.fmt(d0.rec, 'int'), faixa(PT.fmt(da.rec, 'int'), variacao(d0.rec, da.rec), PT.fmt(mes.rec, 'int'))),
      cartao('Total Consolidado', PT.fmt(d0.con, 'int'), faixa(PT.fmt(da.con, 'int'), variacao(d0.con, da.con), PT.fmt(mes.con, 'int'))),
      cartao('Consolidado x Recebido %', PT.fmt(d0.taxa, 'pct'), faixa(PT.fmt(da.taxa, 'pct'), d0.taxa != null && da.taxa != null ? variacao(d0.taxa, da.taxa, true) : null, PT.fmt(mes.taxa, 'pct'))),
    );
    marcaMeta(top.children[2], d0.taxa, top.children[2].querySelector('.off-top-h'));
    box.replaceChildren(ctl, top, ...DCS.map((dc) => painel(rows, dc, dia, mesIni, horas)));
  });

  // ---- Postar: título "Taxa de Consolidação" + resumo por DC ABAIXO dos prints (com @menção do responsável) ----
  const datasOff = () => { const g = dash.data('off_todos'); return (g && g.status === 'ok') ? [...new Set(g.data.filter((r) => r.recebido_off > 0 || r.consolidado > 0).map((r) => r.data))].sort() : []; };
  const diasPostar = (datas) => {
    const chips = [...document.querySelectorAll('#offloading .per-chip input[type=checkbox]:checked')]
      .map((c) => { const p = c.closest('.per-chip'), s = p && p.querySelector('span'); return (s ? s.textContent : '').trim(); })
      .filter((t) => /^\d{2}\/\d{2}\/\d{4}$/.test(t)).map((t) => { const [d, m, y] = t.split('/'); return `${y}-${m}-${d}`; });
    if (chips.length) return [...new Set(chips)].sort();
    const selDom = document.querySelector('#offloading select.dash-select');
    if (selDom && /^\d{4}-\d{2}-\d{2}$/.test(selDom.value)) return [selDom.value];
    return datas.length ? [datas[datas.length - 1]] : [];
  };
  const somaSet = (rows, set, dc) => { let rec = 0, con = 0; for (const r of rows) if (set.has(r.data) && r.dc === dc) { rec += r.recebido_off || 0; con += r.consolidado || 0; } return {rec, con, taxa: rec ? con / rec : null}; };
  function blocoDC(rows, dc, dias) {
    const atual = somaSet(rows, new Set(dias), dc);
    if (atual.rec <= 0 && atual.con <= 0) return null; // DC sem dados no período: não entra
    const de = dias[0], len = dias.length;
    // período anterior: os `len` dias COM dados imediatamente antes (pula dias vazios do DC)
    const diasDC = [...new Set(rows.filter((r) => r.dc === dc && (r.recebido_off > 0 || r.consolidado > 0)).map((r) => r.data))].sort();
    const ant = somaSet(rows, new Set(diasDC.filter((d) => d < de).slice(-len)), dc);
    let varTxt = '';
    if (atual.taxa != null && ant.taxa != null) {
      const dpp = (atual.taxa - ant.taxa) * 100;
      const seta = dpp > 0 ? '▲' : dpp < 0 ? '▼' : '=';
      const sinal = dpp > 0 ? '+' : dpp < 0 ? '-' : '';
      varTxt = `   ${seta} ${sinal}${PT.fmt(Math.abs(dpp), 'dec1')} pp`;
    }
    return [
      `**${dc}**`,
      `• Total recebido: **${PT.fmt(atual.rec, 'int')}**`,
      `• Consolidado: **${PT.fmt(atual.con, 'int')}**`,
      `• Consolidado x Recebido: **${atual.taxa != null ? PT.fmt(atual.taxa, 'pct2') : '—'}**`,
      ant.taxa != null ? `🔁 Período anterior: **${PT.fmt(ant.taxa, 'pct2')}**${varTxt}` : '🔁 Período anterior: sem dados',
      `{{at:${dc}}}`,
    ];
  }
  const RESP = {'DC-PI2': 'Antonio Emerson', 'DC-CE1': 'Grayce Hellen', 'DC-PI3': 'Abimael Soares'};
  function dcsPdf(rows, dias) {
    return DCS.map((dc) => {
      const atual = somaSet(rows, new Set(dias), dc);
      if (atual.rec <= 0 && atual.con <= 0) return null;
      const de = dias[0], len = dias.length;
      const diasDC = [...new Set(rows.filter((r) => r.dc === dc && (r.recebido_off > 0 || r.consolidado > 0)).map((r) => r.data))].sort();
      const ant = somaSet(rows, new Set(diasDC.filter((d) => d < de).slice(-len)), dc);
      const linhas = [
        {rot: 'Total recebido', val: PT.fmt(atual.rec, 'int')},
        {rot: 'Consolidado', val: PT.fmt(atual.con, 'int')},
        {rot: 'Consolidado x Recebido', val: atual.taxa != null ? PT.fmt(atual.taxa, 'pct2') : '—'},
      ];
      if (ant.taxa != null) { const dpp = (atual.taxa - ant.taxa) * 100; const st = dpp > 0 ? '▲' : dpp < 0 ? '▼' : '='; const sn = dpp > 0 ? '+' : dpp < 0 ? '-' : ''; linhas.push({rot: 'Período anterior', val: `${PT.fmt(ant.taxa, 'pct2')}  ${st} ${sn}${PT.fmt(Math.abs(dpp), 'dec1')} pp`}); }
      return {dc, resp: RESP[dc], linhas};
    }).filter(Boolean);
  }
  window.PORTAL_POSTAR = window.PORTAL_POSTAR || {};
  window.PORTAL_POSTAR.offloading = {
    textoDepois: true,
    titulo: () => {
      const dias = diasPostar(datasOff());
      const rot = dias.length > 1 ? `${PT.dData(dias[0])} a ${PT.dData(dias[dias.length - 1])}` : (dias[0] ? PT.dDataAno(dias[0]) : '');
      return `Taxa de Consolidação${rot ? ' · ' + rot : ''}`;
    },
    resumo: () => {
      const g = dash.data('off_todos');
      if (!g || g.status !== 'ok') return ['Sem dados de consolidação.'];
      const rows = g.data, dias = diasPostar(datasOff());
      if (!dias.length) return ['Sem dados de consolidação.'];
      const blocos = DCS.map((dc) => blocoDC(rows, dc, dias)).filter(Boolean);
      if (!blocos.length) return ['Sem dados de consolidação para o período.'];
      const linhas = [];
      blocos.forEach((b, i) => { if (i) linhas.push(''); linhas.push(...b); });
      linhas.push('', 'Qualquer dúvida, estou à disposição!', '', '{{atger:Jesse}}', '{{atger:Jansen}}', '{{atger:Sara}}');
      return linhas;
    },
    anexos: async (imagens) => { // PDF Mini bilíngue (PT + ZH) com o resumo por DC + os prints
      const g = dash.data('off_todos'); if (!g || g.status !== 'ok') return [];
      const dias = diasPostar(datasOff()); if (!dias.length) return [];
      const dcs = dcsPdf(g.data, dias); if (!dcs.length) return [];
      const rot = dias.length > 1 ? `${PT.dData(dias[0])} a ${PT.dData(dias[dias.length - 1])}` : (dias[0] ? PT.dDataAno(dias[0]) : '');
      const pdf = await window.PORTAL_MINIPDF({
        titulo: 'Taxa de Consolidação',
        descricao: 'OffLoading / ConsolidateBag — Recebido x Consolidado por DC',
        periodo: rot, dcs,
        extras: ['Qualquer dúvida, estou à disposição!'],
        gerentes: ['Jesse', 'Jansen', 'Sara'],
        imagens: imagens || [],
        nomeArquivo: `Taxa_Consolidacao_${(dias[dias.length - 1] || '').replace(/-/g, '')}.pdf`,
      });
      return [pdf];
    },
  };
})();
