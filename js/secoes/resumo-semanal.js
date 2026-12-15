/* ===== Resumo semanal (substitui o Resumo_Semanal_Indicadores.xlsm) =====
 * Números: os mesmos do portal (st.resumo, calculado em resumo-ranking.js com os dados ao vivo da Portal_Dados).
 * Textos (explicação, solução, responsável) e semanas salvas: tabela resumo_semanal no Supabase, pela função portal (?acao=resumo).
 * Só o admin edita. "Salvar semana" guarda a foto dos números + textos (igual à macro SalvarSemana do Excel).
 */
(() => {
  const DCS = ['DC-PI2', 'DC-CE1', 'DC-PI3'];
  // indicador → formato do resultado, melhor, unidade da evolução, como mostrar o pior dia
  const IND = {
    'OffLoading': {fmt: 'pct2', melhor: 'maior', uni: 'pp', destaque: 'Menor taxa de consolidação', pior: (v) => PT.fmt(v, 'pct2')},
    'No Scan': {fmt: 'pct2', melhor: 'menor', uni: 'pp', destaque: 'Dia com mais pedidos sem registro', pior: (v) => PT.fmt(v, 'int') + ' sem registro'},
    'No Tracking': {fmt: 'int', melhor: 'menor', uni: 'pedidos', destaque: 'Pedidos parados há 4+ dias (posição mais recente)', pior: null},
    'Erro de Triagem': {fmt: 'pct2', melhor: 'menor', uni: 'pp', destaque: 'Dia com mais erros de triagem', pior: (v) => PT.fmt(v, 'int') + ' erros'},
    'Eficiência HC': {fmt: 'int', melhor: 'maior', uni: 'pac/pessoa', destaque: 'Dia com menor produtividade', pior: (v) => PT.fmt(v, 'int') + ' pac/pessoa', sufixo: ' pac/pessoa'},
    'Pontualidade de Transporte': {fmt: 'pct2', melhor: 'menor', uni: 'pp', destaque: 'Dia com mais rotas atrasadas', pior: (v) => PT.fmt(v, 'int') + ' rotas atrasadas', sufixo: ' de atraso'},
  };
  const ORDEM = Object.keys(IND);
  const SUPERVISOR = {'DC-PI2': 'Antonio Emerson', 'DC-CE1': 'Grayce Hellen', 'DC-PI3': 'Abimael Soares'};
  const lerFiltro = () => { try { const v = localStorage.getItem('rs_filtro_dc'); return DCS.includes(v) ? v : null; } catch (e) { return null; } };
  let filtroDc = lerFiltro(); // null = todos os DCs
  const dcsVisiveis = () => (filtroDc ? [filtroDc] : DCS);
  let filtroInd = (() => { try { const v = localStorage.getItem('rs_filtro_ind'); return ORDEM.includes(v) ? v : null; } catch (e) { return null; } })();
  const indsVisiveis = () => (filtroInd ? [filtroInd] : ORDEM);

  const el = (t, c, x) => PT.el(t, c, x);
  const D = (s) => new Date(s + 'T00:00:00Z');
  const S = (d) => d.toISOString().slice(0, 10);
  const soma = (d, n) => { const x = D(d); x.setUTCDate(x.getUTCDate() + n); return S(x); };
  const SEMANA_PT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const diaTxt = (d) => (d ? SEMANA_PT[D(String(d).slice(0, 10)).getUTCDay()] + ' ' + PT.dData(d) : '—');
  const quando = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}); };

  // ---------- estado ----------
  let banco = null, admin = false, erroBanco = null, pedindo = false;
  const rascunho = new Map(); // "semana|indicador|dc" → {explicacao, solucao, responsavel} ainda não gravados
  let desenhado = '', semanaEscolhida = null, semNaTela = null;

  async function carregar() {
    if (pedindo) return; pedindo = true;
    try { const j = await window.portalApi('resumo'); banco = j.linhas || []; admin = !!j.admin; erroBanco = null; }
    catch (e) { banco = banco || []; erroBanco = e.message; }
    pedindo = false; desenhado = ''; dash.render();
  }

  const vivo = () => { const g = dash.data('resumo'); return g.status === 'ok' ? g.data : []; };
  const doBanco = (sem, ind, dc) => (banco || []).find((r) => r.semana === sem && r.indicador === ind && r.dc === dc);
  const doVivo = (sem, ind, dc) => vivo().find((r) => r.semana === sem && r.indicador === ind && r.dc === dc);
  const semanaAtual = () => { const a = vivo().find((r) => r.atual === 1); return a ? a.semana : null; };

  function listaSemanas() {
    const s = new Set([...vivo().map((r) => r.semana), ...(banco || []).map((r) => r.semana)]);
    return [...s].filter(Boolean).sort((a, b) => b.localeCompare(a));
  }

  // uma linha do resumo: semana salva → números guardados; senão → números ao vivo
  function linha(sem, ind, dc) {
    const b = doBanco(sem, ind, dc), v = doVivo(sem, ind, dc);
    const salva = !!(b && b.salvo_em && b.resultado != null);
    const usaBanco = salva && sem !== semanaAtual() ? b : null; // semana atual sempre ao vivo
    const base = usaBanco || v || (salva ? b : null);
    if (!base) return null;
    const metaRef = v || vivo().find((r) => r.indicador === ind && r.dc === dc) || {};
    const meta = base.meta ?? metaRef.meta ?? null;
    const desafio = base.desafio ?? metaRef.desafio ?? null;
    const k = `${sem}|${ind}|${dc}`;
    const txt = rascunho.get(k) || {};
    const pega = (c) => (c in txt ? txt[c] : (b && b[c]) ?? (v && v[c]) ?? '');
    return {
      semana: sem, indicador: ind, dc, chave: k, salva, salvo_em: b && b.salvo_em, por: b && b.por,
      resultado: base.resultado, pior_valor: base.pior_valor, pior_dia: base.pior_dia,
      meta, desafio, status: base.status || (v && v.status) || null,
      explicacao: pega('explicacao'), solucao: pega('solucao'), responsavel: pega('responsavel'),
    };
  }

  function evolucao(r, ant) {
    if (!r || !ant || r.resultado == null || ant.resultado == null) return null;
    const cfg = IND[r.indicador];
    const d = cfg.uni === 'pp' ? (r.resultado - ant.resultado) * 100 : r.resultado - ant.resultado;
    const casas = cfg.uni === 'pp' ? 2 : 0;
    if (Math.abs(d) < 0.5 * Math.pow(10, -casas)) return {txt: '= Igual', cls: ''};
    const melhorou = cfg.melhor === 'maior' ? d > 0 : d < 0;
    const n = Math.abs(d).toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
    return {txt: `${melhorou ? '▲' : '▼'} ${d > 0 ? '+' : '-'}${n} ${cfg.uni === 'pp' ? 'p.p.' : cfg.uni}`, cls: melhorou ? 'rs-melhor' : 'rs-pior', melhorou};
  }

  // ---------- gravar ----------
  async function gravar(sem, foto, btn) {
    const linhas = [];
    for (const ind of ORDEM) for (const dc of DCS) {
      const r = linha(sem, ind, dc); if (!r) continue;
      if (!foto && r.status !== 'Fora da meta') continue; // só quem tem campo de comentário
      const o = {semana: sem, indicador: ind, dc, explicacao: r.explicacao, solucao: r.solucao, responsavel: r.responsavel};
      if (foto) Object.assign(o, {resultado: r.resultado, pior_valor: r.pior_valor, pior_dia: r.pior_dia, meta: r.meta, desafio: r.desafio, status: r.status});
      linhas.push(o);
    }
    if (!linhas.length) return;
    if (foto && linhas.some((l) => doBanco(sem, l.indicador, l.dc)?.salvo_em) &&
        !window.confirm(`A semana de ${PT.dData(sem)} já foi salva. Substituir pela versão atual?`)) return;
    const t0 = btn.textContent; btn.disabled = true; btn.textContent = 'Gravando…';
    try {
      await window.portalApi('resumo', {metodo: 'POST', corpo: {salvar: foto, linhas}});
      [...rascunho.keys()].filter((k) => k.startsWith(sem + '|')).forEach((k) => rascunho.delete(k));
      btn.textContent = foto ? '✅ Semana salva' : '✅ Gravado';
      await carregar();
    } catch (e) {
      btn.textContent = '⚠ ' + e.message.slice(0, 60);
    }
    setTimeout(() => { btn.textContent = t0; btn.disabled = false; }, 2600);
  }

  // ---------- desenho ----------
  function campo(r, c, rotulo, linhas) {
    const box = el('label', 'rs-campo');
    box.append(el('span', 'rs-rot', rotulo));
    if (!admin) { box.append(el('div', 'rs-txt' + (r[c] ? '' : ' rs-vazio'), r[c] || '—')); return box; }
    const t = el(linhas > 1 ? 'textarea' : 'input', 'rs-in');
    if (linhas > 1) t.rows = linhas; else t.type = 'text';
    t.value = r[c] || '';
    t.placeholder = c === 'responsavel' ? 'Quem' : c === 'explicacao' ? 'Por que aconteceu' : 'O que vai ser feito';
    const anota = () => {
      const atual = rascunho.get(r.chave) || {explicacao: r.explicacao, solucao: r.solucao, responsavel: r.responsavel};
      atual[c] = t.value; rascunho.set(r.chave, atual);
      document.querySelectorAll('#semanal .rs-pendente').forEach((p) => { p.hidden = false; });
    };
    t.addEventListener('input', anota);
    box.append(t);
    if (c !== 'responsavel') {
      // ✨ Resumir: a IA reescreve curto, em linguagem de operação logística (dá pra desfazer)
      const acoes = el('div', 'rs-acoes');
      const bt = el('button', 'rs-mini', '✨ Resumir'); bt.type = 'button';
      bt.title = 'Reescreve o texto de forma curta, em termos logísticos';
      const desfaz = el('button', 'rs-mini', '↩ Desfazer'); desfaz.type = 'button'; desfaz.hidden = true;
      let antes = '';
      bt.addEventListener('click', async (ev) => {
        ev.preventDefault();
        if (!t.value.trim()) { t.focus(); return; }
        bt.disabled = true; bt.textContent = '✨ Resumindo…';
        try {
          const j = await window.portalApi('resumir', {metodo: 'POST', corpo: {texto: t.value, campo: c, indicador: r.indicador, dc: r.dc}});
          if (j.texto) { antes = t.value; t.value = j.texto; anota(); desfaz.hidden = false; }
          bt.textContent = '✨ Resumir';
        } catch (e) { bt.textContent = '⚠ ' + e.message.slice(0, 50); setTimeout(() => { bt.textContent = '✨ Resumir'; }, 3500); }
        bt.disabled = false;
      });
      desfaz.addEventListener('click', (ev) => { ev.preventDefault(); t.value = antes; anota(); desfaz.hidden = true; });
      acoes.append(bt, desfaz); box.append(acoes);
    }
    return box;
  }

  function cardIndicador(sem, ind) {
    const cfg = IND[ind];
    const rows = dcsVisiveis().map((dc) => linha(sem, ind, dc)).filter(Boolean);
    if (!rows.length) return null;
    const card = el('div', 'pt-card rs-card');
    const cab = el('div', 'rs-cab');
    const nOk = rows.filter((r) => r.status && r.status !== 'Fora da meta').length;
    cab.append(el('h3', '', ind), el('span', 'pt-sub', cfg.destaque));
    if (nOk === rows.length) cab.append(el('span', 'rs-ok', rows.length > 1 ? '✅ todos os DCs na meta' : '✅ na meta'));
    card.append(cab);

    const wrap = el('div', 'pt-tbl-wrap');
    const tb = el('table', 'pt-tbl rs-tbl');
    const th = el('tr');
    [['DC', ''], [cfg.pior ? 'Pior dia' : 'Posição de', ''], ['Resultado da semana', 'num'], ['Meta', 'num'], ['Desafio', 'num'], ['Status', ''], ['Evolução', '']].forEach(([t, c]) => th.append(el('th', c, t)));
    const thead = el('thead'); thead.append(th); tb.append(thead);
    const body = el('tbody');
    for (const r of rows) {
      const ant = linha(soma(sem, -7), ind, r.dc);
      const tr = el('tr', r.status === 'Fora da meta' ? 'rs-fora' : '');
      const tdDc = el('td'); const s = el('span', 'pt-dc'); const i = el('i'); i.style.background = PT.cor(r.dc); s.append(i, document.createTextNode(r.dc)); tdDc.append(s);
      const pior = cfg.pior ? (r.pior_valor == null ? '—' : `${cfg.pior(r.pior_valor)} · ${diaTxt(r.pior_dia)}`) : (r.pior_dia ? PT.dData(r.pior_dia) : '—');
      const ev = evolucao(r, ant);
      const sinal = cfg.melhor === 'maior' ? '≥ ' : '≤ ';
      tr.append(tdDc, el('td', 'muted', pior), el('td', 'num rs-res', PT.fmt(r.resultado, cfg.fmt) + (r.resultado != null && cfg.sufixo ? cfg.sufixo : '')),
        el('td', 'num muted', r.meta == null ? '—' : sinal + PT.fmt(r.meta, cfg.fmt)), el('td', 'num muted', r.desafio == null ? '—' : sinal + PT.fmt(r.desafio, cfg.fmt)));
      const tdSt = el('td'); tdSt.append(PT.pill(r.status)); tr.append(tdSt);
      tr.append(el('td', 'rs-ev ' + (ev ? ev.cls : ''), ev ? ev.txt : '—'));
      body.append(tr);

      // linha do plano de ação: semana anterior × semana atual
      // comentário só para quem está fora da meta (na meta ou no desafio não precisa)
      if (r.status !== 'Fora da meta') continue;
      const temTexto = r.explicacao || r.solucao || r.responsavel;
      const antTexto = ant && (ant.explicacao || ant.solucao);
      if (!admin && !temTexto && !antTexto) continue;
      const tr2 = el('tr', 'rs-plano'); const td = el('td'); td.colSpan = 7;
      const grade = el('div', 'rs-grade');
      const antBox = el('div', 'rs-ant');
      antBox.append(el('span', 'rs-rot', `Semana anterior (${PT.dData(soma(sem, -7))})`));
      if (antTexto) {
        if (ant.explicacao) antBox.append(el('p', '', '💬 ' + ant.explicacao));
        if (ant.solucao) antBox.append(el('p', '', '🛠 ' + ant.solucao + (ant.responsavel ? ` (${ant.responsavel})` : '')));
      } else antBox.append(el('p', 'rs-vazio', 'Sem plano registrado.'));
      grade.append(antBox, campo(r, 'explicacao', 'Explicação (por que aconteceu)', 2), campo(r, 'solucao', 'Solução / Plano de ação', 2), campo(r, 'responsavel', 'Responsável', 1));
      td.append(grade); tr2.append(td); body.append(tr2);
    }
    tb.append(body); wrap.append(tb); card.append(wrap);
    return card;
  }

  dash.draw('semanal-painel', (box) => {
    if (banco === null) { if (!pedindo) carregar(); box.replaceChildren(el('p', 'pt-note', 'Carregando o resumo…')); return; }
    const semanas = listaSemanas();
    if (!semanas.length) { box.replaceChildren(el('p', 'pt-note', 'Sem dados de semanas ainda.')); return; }
    const sem = semanas.includes(semanaEscolhida) ? semanaEscolhida : (semanaAtual() || semanas[0]);
    const chave = [sem, filtroDc, filtroInd, vivo().length, (banco || []).length, admin, erroBanco].join('|');
    if (chave === desenhado && box.childElementCount) return; // não redesenha por cima do que está sendo digitado
    desenhado = chave;
    semNaTela = sem;

    const fim = soma(sem, 6);
    const todas = indsVisiveis().flatMap((ind) => dcsVisiveis().map((dc) => linha(sem, ind, dc))).filter(Boolean);
    const ok = todas.filter((r) => r.status && r.status !== 'Fora da meta').length;
    const evs = todas.map((r) => evolucao(r, linha(soma(sem, -7), r.indicador, r.dc))).filter((e) => e && e.txt !== '= Igual');
    const melhorou = evs.filter((e) => e.melhorou).length, piorou = evs.length - melhorou;
    const fotos = todas.filter((r) => r.salva);

    // barra de cima
    const barra = el('div', 'rs-barra');
    const lab = el('label', '', 'Semana ');
    const sel = el('select', 'dash-select');
    semanas.forEach((s) => sel.append(new Option(`${PT.dData(s)} a ${PT.dData(soma(s, 6))}${s === semanaAtual() ? ' (atual)' : ''}`, s)));
    sel.value = sem;
    sel.onchange = () => { semanaEscolhida = sel.value; desenhado = ''; dash.render(); };
    lab.append(sel); barra.append(lab);
    const muda = (v) => { filtroDc = DCS.includes(v) ? v : null; try { localStorage.setItem('rs_filtro_dc', filtroDc || ''); } catch (e) { /* sem armazenamento */ } desenhado = ''; dash.render(); };
    const labDc = el('label', '', 'DC ');
    const selDc = el('select', 'dash-select');
    selDc.append(new Option('Todos', ''), ...DCS.map((dc) => new Option(dc, dc)));
    selDc.value = filtroDc || ''; selDc.onchange = () => muda(selDc.value);
    labDc.append(selDc); barra.append(labDc);
    const labSup = el('label', '', 'Supervisor ');
    const selSup = el('select', 'dash-select');
    selSup.append(new Option('Todos', ''), ...DCS.map((dc) => new Option(`${SUPERVISOR[dc]} (${dc.replace('DC-', '')})`, dc)));
    selSup.value = filtroDc || ''; selSup.onchange = () => muda(selSup.value);
    labSup.append(selSup); barra.append(labSup);
    const labInd = el('label', '', 'Indicador ');
    const selInd = el('select', 'dash-select');
    selInd.append(new Option('Todos', ''), ...ORDEM.map((i) => new Option(i, i)));
    selInd.value = filtroInd || '';
    selInd.onchange = () => { filtroInd = ORDEM.includes(selInd.value) ? selInd.value : null; try { localStorage.setItem('rs_filtro_ind', filtroInd || ''); } catch (e) { /* sem armazenamento */ } desenhado = ''; dash.render(); };
    labInd.append(selInd); barra.append(labInd);
    const info = el('span', 'pt-note');
    if (fotos.length) { const f = fotos.map((r) => r.salvo_em).sort().pop(); info.textContent = `📌 Semana salva em ${quando(f)}${fotos[0].por && fotos[0].por !== 'importado do Excel' ? ' por ' + fotos[0].por : fotos[0].por ? ' (importada do Excel)' : ''}`; }
    else info.textContent = sem === semanaAtual() ? '🔄 Números ao vivo — ainda não salva' : 'Ainda não salva';
    barra.append(info);
    if (admin) {
      const pend = el('span', 'rs-pendente', 'Alterações não gravadas'); pend.hidden = ![...rascunho.keys()].some((k) => k.startsWith(sem + '|'));
      const b1 = el('button', 'rs-btn', '💾 Gravar textos'); b1.type = 'button'; b1.onclick = () => gravar(sem, false, b1);
      const b2 = el('button', 'rs-btn rs-btn-forte', '📌 Salvar semana'); b2.type = 'button'; b2.onclick = () => gravar(sem, true, b2);
      b2.title = 'Guarda os números e os textos desta semana no histórico (como a macro SalvarSemana do Excel)';
      barra.append(pend, b1, b2);
    }

    const resumo = el('p', 'rs-lede');
    resumo.append(el('b', '', `${ok} de ${todas.length}`), document.createTextNode(todas.length === 1 ? ' resultado dentro da meta ou com desafio atingido' : ' resultados dentro da meta ou com desafio atingido'));
    if (evs.length) resumo.append(document.createTextNode(` · em relação à semana anterior, `), el('b', 'rs-melhor', `${melhorou} ${melhorou === 1 ? 'melhorou' : 'melhoraram'}`), document.createTextNode(' e '), el('b', 'rs-pior', `${piorou} ${piorou === 1 ? 'piorou' : 'pioraram'}`));
    resumo.append(document.createTextNode(` · semana operacional de ${PT.dData(sem)} a ${PT.dData(fim)}`));
    if (filtroDc) resumo.append(document.createTextNode(' · '), el('b', '', `${filtroDc} (supervisor: ${SUPERVISOR[filtroDc]})`));
    resumo.append(document.createTextNode('.'));

    const filhos = [barra, resumo];
    if (erroBanco) filhos.push(el('p', 'pt-note rs-erro', 'Não consegui ler os planos de ação guardados: ' + erroBanco));
    indsVisiveis().forEach((ind) => { const c = cardIndicador(sem, ind); if (c) filhos.push(c); });
    box.replaceChildren(...filhos);
  });

  // dados para o relatório em PDF e a mensagem do grupo (resumo-relatorio.js): sempre os 3 DCs, sem filtro
  window.PORTAL_RESUMO = {
    IND, ORDEM, DCS, SUPERVISOR, soma, diaTxt,
    semana: () => semNaTela || semanaAtual(),
    pronto: () => banco !== null,
    linhas: (sem) => ORDEM.flatMap((ind) => DCS.map((dc) => {
      const r = linha(sem, ind, dc); if (!r) return null;
      const ant = linha(soma(sem, -7), ind, dc);
      return {...r, ant, ev: evolucao(r, ant)};
    })).filter(Boolean),
  };

  // avisa antes de sair com texto não gravado
  window.addEventListener('beforeunload', (e) => { if (rascunho.size) { e.preventDefault(); e.returnValue = ''; } });
})();
