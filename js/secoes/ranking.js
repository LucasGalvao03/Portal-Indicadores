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
  // responsável por cada DC (foto + nome) — mostrado no pódio
  const PESSOA = {
    'DC-PI2': {nome: 'Antonio Emerson Ribeiro da Silva', foto: 'fotos/pi2.jpg'},
    'DC-CE1': {nome: 'Grayce Hellen Moura Meireles', foto: 'fotos/ce1.jpg'},
    'DC-PI3': {nome: 'Abimael Soares Medeiros dos Santos', foto: 'fotos/pi3.jpg'},
  };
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
  // coroa de louros em SVG ao redor da foto: dois ramos (folhas em duas camadas),
  // com abertura embaixo (pro selo da posição) e no topo (pra coroa). Cor por posição.
  const LAUREL = {1: ['#f7dd82', '#c3922a'], 2: ['#eef2f7', '#9aa7bb'], 3: ['#f1c492', '#a9672f']};
  function laurelSVG(pos) {
    const cx = 80, cy = 84, folhas = [];
    const folha = (R, rx, ry) => {
      for (let a = 0; a < 360; a += 9) {
        if ((a > 80 && a < 100) || (a > 260 && a < 280)) continue; // aberturas: base (selo) e topo (coroa)
        const rad = a * Math.PI / 180, x = cx + R * Math.cos(rad), y = cy + R * Math.sin(rad);
        folhas.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(a + 90).toFixed(1)})"><ellipse rx="${rx}" ry="${ry}"/></g>`);
      }
    };
    folha(63, 11, 4.3); // camada externa
    folha(50, 8, 3.1);  // camada interna (volume)
    const [c0, c1] = LAUREL[pos] || LAUREL[1], id = 'rkLaurel' + pos;
    return `<svg class="rk-laurel" viewBox="0 0 160 168" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs><g fill="url(#${id})">${folhas.join('')}</g></svg>`;
  }

  // verso da carta: detalhamento dos indicadores daquele DC (estilo "carta")
  function versoCard(r, p) {
    const rk = dash.data('ranking');
    const det = (rk && rk.status === 'ok') ? rk.data.filter((x) => x.dc === r.dc && x.periodo === r.periodo) : [];
    const wrap = el('div', 'rk-card');
    const head = el('div', 'rk-card-h');
    head.append(el('div', 'rk-card-nome', p.nome), el('div', 'rk-card-dc', r.dc));
    wrap.append(head);
    const tot = el('div', 'rk-card-tot');
    tot.append(el('span', 'rk-card-tot-v', PT.fmt(r.total, 'int')), el('span', 'rk-card-tot-m', '/ 130'), el('span', 'rk-card-tot-p', PT.fmt(r.pct, 'pct')));
    wrap.append(tot, el('div', 'rk-card-cap', 'Pontos por indicador'));
    const lista = el('div', 'rk-card-ind');
    IND.forEach(([nome, fmt, melhor, zh]) => {
      const d = det.find((x) => x.indicador === nome);
      const maxP = d ? Math.round(d.peso * 100) + 5 : 0;
      const pts = d ? d.pontos : null;
      const bateu = (pts == null) ? 'sem' : (pts === 0 ? 'fora' : pts > Math.round(d.peso * 100) ? 'desafio' : 'meta');
      const ic = {desafio: '★', meta: '✔', fora: '✖', sem: '–'}[bateu];
      const row = el('div', 'rk-ir');
      row.append(el('span', 'rk-ir-dot ' + bateu, ''), el('span', 'rk-ir-n', nome));
      const bar = el('div', 'rk-ir-bar'); const fill = el('span', 'f-' + bateu); fill.style.width = (maxP ? Math.round(100 * (pts || 0) / maxP) : 0) + '%'; bar.append(fill);
      row.append(bar, el('span', 'rk-ir-v ' + bateu, (pts == null ? '—' : pts + '/' + maxP) + ' ' + ic));
      lista.append(row);
    });
    wrap.append(lista);
    return wrap;
  }

  dash.draw('ranking-podio', (box) => {
    const g = dash.data('ranking_total');
    if (g.status !== 'ok') { box.replaceChildren(el('p', 'pt-note', '—')); return; }
    const rows = g.data.filter((x) => x.periodo === cur()).sort((a, b) => a.posicao - b.posicao);
    const ordem = {1: 2, 2: 1, 3: 3}; // 1º no centro
    const rotLugar = {1: '1º LUGAR', 2: '2º LUGAR', 3: '3º LUGAR'};
    box.replaceChildren(...rows.map((r) => {
      const p = PESSOA[r.dc] || {nome: r.dc, foto: ''};
      const where = 'chave=' + PT.enc(r.chave);
      const c = el('div', 'rk-pod rk-' + r.posicao); c.style.order = ordem[r.posicao] || r.posicao;
      c.addEventListener('click', () => c.classList.toggle('rk-flipped')); // toque: vira a carta
      const flip = el('div', 'rk-flip');

      const front = el('div', 'rk-face rk-front');
      const medal = el('div', 'rk-medal'); medal.innerHTML = laurelSVG(r.posicao);
      if (r.posicao === 1) medal.append(el('div', 'rk-crown', '👑'));
      const img = el('img', 'rk-ph-img'); img.src = p.foto; img.alt = p.nome; img.loading = 'lazy';
      medal.append(img, el('div', 'rk-ph-rank rk-ph-' + r.posicao, r.posicao + 'º'));
      front.append(medal, el('div', 'rk-nome', p.nome));
      const dc = el('div', 'rk-dc'); const dot = el('i'); dot.style.background = PT.cor(r.dc); dc.append(dot, document.createTextNode(r.dc)); front.append(dc);
      const pts = el('div', 'rk-pts'); pts.append(PT.mark(el('span', '', PT.fmt(r.total, 'int')), 'ranking_total', 'total', where), el('span', 'rk-pts-u', ' pts')); front.append(pts);
      front.append(el('div', 'rk-hint', 'passe o mouse · toque para ver os indicadores'));

      const back = el('div', 'rk-face rk-back'); back.append(versoCard(r, p));
      flip.append(front, back); c.append(flip);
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
    alvo: (sec) => { // o print do ranking é SÓ o pódio (sem as tabelas de detalhe)
      const pod = (sec || document).querySelector('#ranking-podio');
      if (pod) pod.querySelectorAll('.rk-flipped').forEach((c) => c.classList.remove('rk-flipped')); // garante a frente (pódio), não o verso com indicadores
      return pod;
    },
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
