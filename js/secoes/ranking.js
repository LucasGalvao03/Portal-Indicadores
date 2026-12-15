/* ---------- Ranking (layout do Excel: pódio + tabelas por indicador, com filtro por semana) ---------- */
(() => {
  const el = PT.el, DCS = PT.DCS;
  // [nome no ranking, formato, melhor, nome em mandarim]
  const IND = [
    ['Produtividade por pessoa', 'int', 'maior', '人效'],
    ['Taxa de No Scan', 'pct2', 'menor', '漏扫率'],
    ['Taxa de Erro de Triagem', 'pct2', 'menor', '错发率'],
    ['No Tracking 4+ dias', 'int', 'menor', '4D轨迹中断'],
    ['Taxa de Consolidação', 'pct', 'maior', '集包率'],
    ['Pontualidade de Transporte', 'pct', 'menor', '准时发车'],
  ];
  // período selecionado (default = semana atual); fica em dash.params().rkP
  const periodoSel = (g) => {
    if (g.status !== 'ok') return null;
    const s = dash.params().rkP;
    if (s && g.data.some((r) => r.periodo === s)) return s;
    const sem = g.data.filter((r) => r.periodo !== 'Mensal');
    const at = sem.find((r) => r.atual);
    return at ? at.periodo : (sem.slice().sort((a, b) => b.periodo.localeCompare(a.periodo))[0] || {}).periodo;
  };
  const cur = () => periodoSel(dash.data('ranking_total'));

  // ----- seletor: semana (terça) ou mês -----
  dash.draw('ranking-filtro', (box) => {
    const g = dash.data('ranking_total');
    if (g.status !== 'ok') { box.replaceChildren(); return; }
    const sel = cur();
    const vistos = new Map();
    g.data.forEach((r) => { if (!vistos.has(r.periodo)) vistos.set(r.periodo, r); });
    const semanas = [...vistos.values()].filter((r) => r.periodo !== 'Mensal').sort((a, b) => b.periodo.localeCompare(a.periodo));
    const lab = el('label', 'rk-filtro'); lab.append(el('span', '', 'Semana (terça)'));
    const s = el('select', 'dash-select');
    semanas.forEach((r) => { const o = el('option', '', r.rotulo); o.value = r.periodo; if (r.periodo === sel) o.selected = true; s.append(o); });
    const om = el('option', '', 'Mês (parcial)'); om.value = 'Mensal'; if (sel === 'Mensal') om.selected = true; s.append(om);
    s.addEventListener('change', () => dash.setParams({rkP: s.value}));
    lab.append(s); box.replaceChildren(lab);
  });

  // ----- texto do período -----
  dash.draw('ranking-periodo', (p) => {
    const g = dash.data('ranking_total');
    if (g.status !== 'ok') { p.textContent = '—'; return; }
    const r = g.data.find((x) => x.periodo === cur());
    p.textContent = r ? r.periodo_txt.replace(/\s+·\s+/, ' · ') + '. Pontos somados pelos pesos de cada indicador.' : '—';
  });

  // ----- pódio (2º à esquerda, 1º ao centro em dourado, 3º à direita) -----
  dash.draw('ranking-podio', (box) => {
    const g = dash.data('ranking_total');
    if (g.status !== 'ok') { box.replaceChildren(el('p', 'pt-note', '—')); return; }
    const rows = g.data.filter((x) => x.periodo === cur()).sort((a, b) => a.posicao - b.posicao);
    const meta = {1: ['🏆 1º LUGAR', 'rk-1'], 2: ['🥈 2º LUGAR', 'rk-2'], 3: ['🥉 3º LUGAR', 'rk-3']};
    const ordem = {1: 2, 2: 1, 3: 3}; // 1º no centro
    box.replaceChildren(...rows.map((r) => {
      const where = 'chave=' + PT.enc(r.chave);
      const [rot, cls] = meta[r.posicao] || [r.posicao + 'º', ''];
      const c = el('div', 'rk-pod ' + cls); c.style.order = ordem[r.posicao] || r.posicao;
      c.append(el('div', 'rk-pod-bar', rot));
      const b = el('div', 'rk-pod-b');
      const dc = el('div', 'rk-pod-dc'); const i = el('i'); i.style.background = PT.cor(r.dc); dc.append(i, document.createTextNode(r.dc));
      const big = el('div', 'rk-pod-pts'); big.append(PT.mark(el('span', '', PT.fmt(r.total, 'int')), 'ranking_total', 'total', where), document.createTextNode(' pts'));
      const st = el('div', 'rk-pod-st');
      st.append(el('span', 'ok', `★ ${r.desafios} desafio`), el('span', 'ok', `✔ ${r.metas} meta`), el('span', 'bad', `✖ ${r.falhas} fora`));
      b.append(dc, big, el('div', 'rk-pod-sub', `de 130 possíveis · ${PT.fmt(r.pct, 'pct')}`), st);
      c.append(b);
      return c;
    }));
  });

  // ----- uma tabela por indicador (DCs nas linhas; Atingido · Peso · Meta · Desafio · Pontos) -----
  function miniTabela([nome, fmt, melhor, zh], rows) {
    const c = el('div', 'rk-mini');
    const h = el('div', 'rk-mini-h');
    const tit = el('div', 'rk-mini-t'); tit.append(document.createTextNode(nome)); if (zh) tit.append(el('span', 'rk-mini-zh', zh));
    h.append(tit, el('div', 'rk-mini-dir', melhor === 'maior' ? '▲ quanto MAIOR, melhor' : '▼ quanto MENOR, melhor'));
    const t = el('table', 'rk-tbl');
    t.innerHTML = '<thead><tr><th>DC</th><th class="num">Atingido</th><th class="num">Peso</th><th class="num">Meta</th><th class="num">Desafio</th><th class="num">Pontos</th></tr></thead>';
    const tb = el('tbody', '');
    DCS.forEach((dc) => {
      const r = rows.find((x) => x.dc === dc);
      const tr = document.createElement('tr');
      const tdDc = el('td', 'rk-dc'); const i = el('i'); i.style.background = PT.cor(dc); tdDc.append(i, document.createTextNode(dc));
      tr.append(tdDc);
      if (r && r.atingido != null) {
        const where = 'chave=' + PT.enc(r.chave);
        const bateu = r.pontos === 0 ? 'fora' : r.pontos > Math.round(r.peso * 100) ? 'desafio' : 'meta';
        const ic = bateu === 'desafio' ? '★' : bateu === 'meta' ? '✔' : '✖';
        tr.append(
          PT.mark(el('td', 'num rk-at ' + bateu, PT.fmt(r.atingido, fmt)), 'ranking', 'atingido', where),
          el('td', 'num muted', PT.fmt(r.peso, 'pct0')),
          el('td', 'num muted', PT.fmt(r.meta, fmt)),
          el('td', 'num muted', PT.fmt(r.desafio, fmt)),
        );
        const tdP = el('td', 'num rk-pts ' + bateu);
        tdP.append(PT.mark(el('b', '', PT.fmt(r.pontos, 'int')), 'ranking', 'pontos', where), document.createTextNode(' ' + ic));
        tr.append(tdP);
      } else {
        for (let k = 0; k < 4; k++) tr.append(el('td', 'num muted', '—'));
        tr.append(el('td', 'num rk-pts sem', '—'));
      }
      tb.append(tr);
    });
    t.append(tb); c.append(h, t);
    return c;
  }

  dash.draw('ranking-tabelas', (box) => {
    const g = dash.data('ranking');
    if (g.status !== 'ok') { box.replaceChildren(el('p', 'pt-note', 'Carregando…')); return; }
    const sel = cur();
    box.replaceChildren(...IND.map((def) => miniTabela(def, g.data.filter((x) => x.periodo === sel && x.indicador === def[0]))));
  });

  // gancho do "📣 Postar no grupo": manda o print + os dados do ranking; o texto (com @menções reais
  // dos supervisores e gerentes) é montado no servidor, que guarda os open_id do Feishu em segredo.
  const janelaSemana = () => {
    const g = dash.data('ranking_total');
    const r = g && g.status === 'ok' ? g.data.find((x) => x.periodo === cur()) : null;
    const m = (r && r.periodo_txt || '').match(/(\d{2}\/\d{2}) a (\d{2}\/\d{2})/);
    return m ? `${m[1]} a ${m[2]}` : '';
  };
  window.PORTAL_POSTAR = window.PORTAL_POSTAR || {};
  window.PORTAL_POSTAR.ranking = {
    titulo: () => { const s = janelaSemana(); return `🏆 RANKING DE INDICADORES${s ? ' – Semana ' + s : ''}`; },
    ranking: () => {
      const g = dash.data('ranking_total');
      if (!g || g.status !== 'ok') return {linhas: []};
      const linhas = g.data.filter((x) => x.periodo === cur()).sort((a, b) => a.posicao - b.posicao)
        .map((r) => ({dc: r.dc, pts: r.total, estrela: r.desafios, meta: r.metas, fora: r.falhas}));
      return {semana: janelaSemana(), linhas};
    },
  };
})();
