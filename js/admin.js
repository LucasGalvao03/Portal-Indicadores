/* ===== Painel do Desenvolvedor (só o admin) =====
   Carrega portalApi('admin'). Se o servidor responder (só o open_id do admin recebe), monta o botão e o painel.
   Qualquer outro usuário toma 403 e não vê nada. */
(async () => {
  const SESSAO = await window.PORTAL_LOGIN;
  // open_id vem assinado no corpo do token da sessão (não dá pra forjar sem o segredo do servidor)
  const meuOpenId = (() => {
    try { const b = SESSAO.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(b)))).id || ''; } catch (e) { return ''; }
  })();
  let D;
  try { D = await window.portalApi('admin', {metodo: 'GET'}); } catch (e) { return; } // não é admin
  if (!D) return;

  // ----- Modo Apresentação (só o admin vê): congela animações/enfeites p/ a transmissão de tela ficar estável -----
  (() => {
    const foot = document.querySelector('.pt-side-foot') || document.querySelector('.pt') || document.body;
    const salva = (v) => { try { localStorage.setItem('portal_apresentacao', v); } catch (e) { /* nada */ } };
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'modo-apres';
    const dot = document.createElement('span'); dot.className = 'ma-dot';
    const txt = document.createElement('span');
    const pinta = () => {
      const on = document.body.classList.contains('apresentacao');
      txt.textContent = on ? '🎥 Apresentação: LIGADO' : '🎥 Modo Apresentação';
      b.title = on ? 'Clique para voltar ao normal (com enfeites)' : 'Congela animações e enfeites para a transmissão de tela não parecer travada';
    };
    b.append(dot, txt); pinta();
    b.addEventListener('click', () => {
      if (!document.body.classList.contains('apresentacao')) { // LIGAR: aplica na hora (sem recarregar), fica suave de imediato
        document.body.classList.add('apresentacao'); salva('1'); pinta();
      } else { // DESLIGAR: recarrega pra restaurar os enfeites limpos
        salva('0'); document.body.classList.remove('apresentacao'); location.reload();
      }
    });
    foot.append(b);
  })();

  const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };
  const p2 = (n) => String(n).padStart(2, '0');
  const dt = (iso) => { if (!iso) return '—'; const d = new Date(iso); return isNaN(d) ? '—' : `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const dia = (iso) => { const d = new Date(iso); return isNaN(d) ? null : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const prim = (nome) => (nome || '—').split(' ').slice(0, 2).join(' ');
  const NOMES = {visao: 'Visão geral', ranking: 'Ranking', semanal: 'Resumo semanal', aovivo: 'Ao vivo · Receb.', expedicao: 'Ao vivo · Exped.', offloading: 'OffLoading', noscan: 'No Scan', notracking: 'No Tracking', erro: 'Erro de Triagem', eficiencia: 'Eficiência HC', pontualidade: 'Pontualidade', lost: 'Lost', sacas: 'Controle de Sacas', inicio: 'Início'};
  const nomeAba = (a) => NOMES[a] || a;
  const REPNOME = {descarga: 'Descarregamento', consolida: 'Consolidação', carga: 'Expedição'};
  const DCORD = ['DC-PI2', 'DC-CE1', 'DC-PI3'];
  const msQ = (s) => { if (!s) return 0; const d = new Date(s); return isNaN(d) ? 0 : d.getTime(); };
  const ha = (ms) => { if (!ms) return '—'; const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'agora' : m < 60 ? 'há ' + m + ' min' : 'há ' + Math.floor(m / 60) + 'h' + p2(m % 60); };
  const erroReal = (e) => !!e && !/^(processando|ok)\|/.test(String(e));
  // versão do build a partir do ?v= do script principal (AAAAMMDDHHMM)
  const BUILD = (() => { const s = document.querySelector('script[src*="inicio.js"]'); const m = s && s.src.match(/v=(\d+)/); const v = m ? m[1] : ''; return v.length >= 12 ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)} ${v.slice(8, 10)}:${v.slice(10, 12)}` : (v || '—'); })();
  const brData = (iso) => iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—';

  function secaoRobo(D) {
    const sec = el('div', 'adm-sec');
    const marcas = D.robo || [];
    const maxQ = Math.max(0, ...marcas.map((m) => msQ(m.quando)));
    const erros = marcas.filter((m) => erroReal(m.erro));
    let cls, txt;
    if (erros.length) { cls = 'adm-r-erro'; txt = 'Com erro'; }
    else if (maxQ && Date.now() - maxQ < 15 * 60000) { cls = 'adm-r-ok'; txt = 'Ativo'; }
    else { cls = 'adm-r-parado'; txt = maxQ ? 'Parado' : 'Sem dados'; }
    const cab = el('div', 'adm-robo-cab');
    cab.append(el('h3', 'adm-h', '🤖 Robô ao vivo'), el('span', 'adm-rbadge ' + cls, txt + (maxQ ? ' · últ. ' + ha(maxQ) : '')));
    sec.append(cab);

    const tab = el('table', 'adm-tab');
    const th = el('tr'); ['Relatório', 'DC', 'Atualizou', 'Puxou até', 'Situação'].forEach((t) => th.append(el('th', '', t))); tab.append(th);
    const mapa = {}; marcas.forEach((m) => { mapa[m.tipo + '|' + m.dc] = m; });
    ['descarga', 'consolida', 'carga'].forEach((t) => DCORD.forEach((dc) => {
      const m = mapa[t + '|' + dc]; if (!m) return;
      const q = msQ(m.quando), velho = !q || Date.now() - q > 15 * 60000;
      let sit, scls;
      if (erroReal(m.erro)) { sit = m.erro.length > 42 ? m.erro.slice(0, 42) + '…' : m.erro; scls = 'adm-t-erro'; }
      else if (velho) { sit = 'parado'; scls = 'adm-t-low'; }
      else { sit = 'ok'; scls = 'adm-t-ok'; }
      const tr = el('tr');
      tr.append(el('td', '', REPNOME[t] || t), el('td', 'adm-c', dc.replace('DC-', '')), el('td', '', ha(q)), el('td', 'adm-c', m.ate ? m.ate.slice(11, 16) : '—'));
      const td5 = el('td'); td5.append(el('span', 'adm-tag ' + scls, sit)); tr.append(td5);
      tab.append(tr);
    }));
    sec.append(tab);

    if (txt !== 'Ativo') {
      const dica = el('div', 'adm-dica');
      dica.textContent = erros.length
        ? 'Há erro nas voltas (ex.: TOKEN EXPIRADO). No PC: pegue um token novo (F12 no dc.imile.com → authorization), cole no config.py e reabra os .bat.'
        : 'O robô não está atualizando. No PC: reabra iniciar_robo_ao_vivo.bat e iniciar_robo_expedicao.bat; se mostrar TOKEN EXPIRADO, atualize o token no config.py.';
      sec.append(dica);
    }
    if (D.acordar && D.acordar.em) sec.append(el('div', 'adm-robo-ac', 'Último "Acordar" pedido ' + ha(msQ(D.acordar.em))));
    return sec;
  }

  function agrega(D) {
    const agora = Date.now();
    const P = new Map();
    const get = (oid, nome) => { if (!P.has(oid)) P.set(oid, {oid, nome, logins: 0, ultimoLogin: null, aberturas: 0, dias: new Set(), ultimoEvt: null}); const o = P.get(oid); if (nome) o.nome = nome; return o; };
    (D.acessos || []).forEach((a) => { const o = get(a.open_id, a.nome); o.logins++; if (a.quando && (!o.ultimoLogin || a.quando > o.ultimoLogin)) o.ultimoLogin = a.quando; });
    const abas = new Map();
    (D.eventos || []).forEach((e) => { if (e.tipo !== 'aba') return; const o = get(e.open_id, e.nome); o.aberturas++; const d = dia(e.quando); if (d) o.dias.add(d); if (!o.ultimoEvt || e.quando > o.ultimoEvt) o.ultimoEvt = e.quando; if (e.aba) abas.set(e.aba, (abas.get(e.aba) || 0) + 1); });
    const online = (D.online || []).filter((x) => x.visto && (agora - new Date(x.visto).getTime()) < 2 * 60e3);
    const onNomes = new Set(online.map((x) => x.nome));
    // atividade por dia (últimos 14 dias) — por aberturas de aba
    const porDia = new Map();
    (D.eventos || []).forEach((e) => { if (e.tipo !== 'aba') return; const d = dia(e.quando); if (d) porDia.set(d, (porDia.get(d) || 0) + 1); });
    const dias14 = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(agora - i * 864e5); const k = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; dias14.push({k, label: `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`, n: porDia.get(k) || 0}); }
    const pessoas = [...P.values()].sort((a, b) => b.aberturas - a.aberturas || b.logins - a.logins);
    const rankAbas = [...abas.entries()].sort((a, b) => b[1] - a[1]);
    return {pessoas, rankAbas, online, onNomes, dias14, totalLogins: (D.acessos || []).length, totalAberturas: [...abas.values()].reduce((s, n) => s + n, 0)};
  }

  function card(lbl, val, sub) { const c = el('div', 'adm-card'); c.append(el('div', 'adm-num', String(val)), el('div', 'adm-lbl', lbl)); if (sub) c.append(el('div', 'adm-sub', sub)); return c; }
  function barras(itens, rotulo) { // itens: [label, valor]
    const wrap = el('div', 'adm-barras'); const max = Math.max(1, ...itens.map((x) => x[1]));
    itens.forEach(([l, v]) => { const li = el('div', 'adm-bar'); const nome = el('span', 'adm-bar-l', l); const trilho = el('span', 'adm-bar-t'); const fill = el('span', 'adm-bar-f'); fill.style.width = (v / max * 100) + '%'; trilho.append(fill); li.append(nome, trilho, el('span', 'adm-bar-v', String(v))); wrap.append(li); });
    return wrap;
  }

  // ---- metas e desafios por indicador/DC ----
  const METAS_URL = 'https://iemdlzzzynzmmbnczjwk.supabase.co/functions/v1/metas';
  const METAS_IND = [['hc', 'Produtividade HC (pac/pessoa)'], ['noscan', 'No Scan (%)'], ['erro', 'Erro de Triagem (%)'], ['notracking', 'No Tracking 4+ dias (qtd)'], ['consolidacao', 'Consolidação (%)'], ['pontualidade', 'Pontualidade — % atrasadas']];
  let METAS = [];
  async function carregarMetas() { try { METAS = ((await (await fetch(METAS_URL, {cache: 'no-store'})).json()).linhas) || []; } catch (e) { METAS = []; } }
  function secaoMetas() {
    const sec = el('div', 'adm-sec'); sec.append(el('h3', 'adm-h', '🎯 Metas e Desafios'));
    sec.append(el('div', 'adm-vazio', 'Defina a meta e o desafio de cada indicador, por DC. Use % como número (ex.: No Scan meta 1,00 = 1%).'));
    const mapa = {}; METAS.forEach((m) => (mapa[m.indicador + '|' + m.dc] = m));
    const inputs = {};
    const tab = el('table', 'adm-tab');
    const th = el('tr'); ['Indicador', 'DC', 'Meta', 'Desafio'].forEach((t) => th.append(el('th', '', t))); tab.append(th);
    const inp = (val) => { const i = el('input'); i.type = 'number'; i.step = 'any'; i.value = val == null ? '' : val; i.style.cssText = 'width:76px; padding:3px 6px; border-radius:6px; border:1px solid #2b3b52; background:#0e1726; color:#e6eefc;'; return i; };
    METAS_IND.forEach(([ind, nome]) => {
      DCORD.forEach((dc, i) => {
        const m = mapa[ind + '|' + dc] || {};
        const iM = inp(m.meta), iD = inp(m.desafio);
        inputs[ind + '|' + dc] = [iM, iD];
        const tr = el('tr');
        const tdN = el('td', '', i === 0 ? nome : ''); if (i === 0) tdN.style.fontWeight = '600';
        const tdM = el('td'); tdM.append(iM); const tdD = el('td'); tdD.append(iD);
        tr.append(tdN, el('td', 'adm-c', dc.replace('DC-', '')), tdM, tdD);
        tab.append(tr);
      });
    });
    sec.append(tab);
    const barra = el('div'); barra.style.cssText = 'display:flex; align-items:center; gap:10px; margin-top:8px;';
    const bSalvar = el('button', 'adm-rec', '💾 Salvar metas'); bSalvar.type = 'button';
    const aviso = el('span'); aviso.style.cssText = 'font-size:13px; opacity:.9;';
    bSalvar.addEventListener('click', async () => {
      const linhas = []; Object.entries(inputs).forEach(([k, par]) => { const [indicador, dc] = k.split('|'); linhas.push({indicador, dc, meta: par[0].value === '' ? null : Number(par[0].value), desafio: par[1].value === '' ? null : Number(par[1].value)}); });
      bSalvar.disabled = true; aviso.textContent = 'Salvando…';
      try {
        const s = await window.PORTAL_LOGIN;
        const r = await fetch(METAS_URL, {method: 'POST', headers: {'x-sessao': s.token, 'Content-Type': 'application/json'}, body: JSON.stringify({linhas})});
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.erro || ('erro ' + r.status));
        // aplica na hora: atualiza o cache de metas e recalcula a Visão Geral e o Ranking sem recarregar
        if (window.__METAS) { linhas.forEach((l) => { if (l.meta != null) { if (!window.__METAS[l.indicador]) window.__METAS[l.indicador] = {}; window.__METAS[l.indicador][l.dc] = [Number(l.meta), l.desafio == null ? null : Number(l.desafio)]; } }); }
        if (window.PORTAL_REFRESH) { try { window.PORTAL_REFRESH(); } catch (e) { /* nada */ } }
        aviso.textContent = '✅ Salvo (' + (j.gravadas || 0) + '). Visão Geral e Ranking já atualizados aqui. Nas outras abas abertas, Ctrl+Shift+R.';
        await carregarMetas();
      } catch (e) { aviso.textContent = '⚠ ' + e.message; } finally { bSalvar.disabled = false; }
    });
    barra.append(bSalvar, aviso); sec.append(barra); return sec;
  }

  function secaoAcesso() {
    const sec = el('div', 'adm-sec');
    sec.append(el('h3', 'adm-h', '🔒 Acesso admin'));
    const box = el('div'); box.style.cssText = 'display:flex; flex-direction:column; gap:3px;';
    box.append(el('div', '', `👤 ${SESSAO.nome || '—'} — você é o único admin`));
    const idl = el('div'); idl.style.cssText = 'font-family:ui-monospace,Consolas,monospace; font-size:12px; word-break:break-all; opacity:.85;';
    idl.append(el('span', '', 'seu open_id: '), el('b', '', meuOpenId || '—')); box.append(idl);
    const ok = el('div', '', '✅ Este painel e o botão “Postar no grupo” só abrem para este open_id. Qualquer outra pessoa recebe 403 do servidor — não vê o botão nem consegue postar.');
    ok.style.cssText = 'color:#51cf66; font-size:12px; margin-top:2px;'; box.append(ok);
    sec.append(box); return sec;
  }

  function secaoSistema() {
    const sec = el('div', 'adm-sec');
    sec.append(el('h3', 'adm-h', '🖥️ Sistema'));
    const grid = el('div', 'adm-sys-grid');

    // ---- ambiente ----
    const amb = el('div', 'adm-sys-col');
    amb.append(el('div', 'adm-sys-cap', 'Ambiente'));
    const dd = (window.dash && window.dash.data) ? window.dash.data('diario') : null;
    const diario = (dd && dd.data) || [];
    const datas = diario.map((r) => r.data).filter(Boolean).sort();
    const ultima = datas.length ? datas[datas.length - 1] : null;
    const primeira = datas.length ? datas[0] : null;
    const rr = (window.dash && window.dash.data) ? window.dash.data('resumo') : null;
    const semAtual = rr && rr.data ? (rr.data.find((x) => x.atual === 1) || {}).semana : null;
    const kv = (k, v, mono) => { const row = el('div', 'adm-kv'); row.append(el('span', 'adm-kv-k', k), el('b', mono ? 'adm-mono' : '', v)); return row; };
    amb.append(
      kv('App', 'Portal de Indicadores', false),
      kv('Build', BUILD, true),
      kv('Hospedagem', 'GitHub Pages', false),
      kv('Backend', 'Supabase · iemdlzzzynzmmbnczjwk', true),
      kv('DCs monitorados', 'DC-PI2 · DC-CE1 · DC-PI3', false),
      kv('Período na base', primeira ? `${brData(primeira)} → ${brData(ultima)}` : '—', false),
      kv('Última data na base', brData(ultima), false),
      kv('Semana operacional', brData(semAtual), false),
      kv('Registros diários', diario.length.toLocaleString('pt-BR'), false),
    );

    // ---- fontes de dados (ao vivo x snapshot de novembro) ----
    const O = window.PORTAL_ORIGEM || {};
    const fon = el('div', 'adm-sys-col');
    fon.append(el('div', 'adm-sys-cap', 'Fontes de dados'));
    const wrap = el('div', 'adm-fontes');
    const linha = (nome, viva, rotuloVivo) => { const f = el('div', 'adm-fonte ' + (viva ? 'ok' : 'snap')); f.append(el('span', 'adm-fonte-d', ''), el('span', 'adm-fonte-n', nome), el('span', 'adm-fonte-s', viva ? (rotuloVivo || 'ao vivo') : 'snapshot')); return f; };
    [['OffLoading (recebido)', 'off_rec'], ['OffLoading (consolidado)', 'off_con'], ['Eficiência HC', 'hc'], ['No Tracking', 'notracking'], ['Erro de Triagem', 'erro'], ['No Scan', 'noscan'], ['Pontualidade', 'pontualidade'], ['Controle de Sacas', 'sacas'], ['Lost', 'lost']]
      .forEach(([nome, key]) => wrap.append(linha(nome, O[key] === 'sheets')));
    wrap.append(linha('Visão geral / Ranking', O.resumo === 'calculado', 'calculado'));
    fon.append(wrap);

    grid.append(amb, fon);
    sec.append(grid);

    // ---- funções: ping de saúde ----
    const BASE = 'https://iemdlzzzynzmmbnczjwk.supabase.co/functions/v1/';
    const saude = el('div', 'adm-sys-col'); saude.style.marginTop = '16px';
    saude.append(el('div', 'adm-sys-cap', 'Funções (saúde)'));
    const sw = el('div', 'adm-fontes adm-saude');
    ['portal', 'metas', 'aovivo'].forEach((ep) => {
      const f = el('div', 'adm-fonte chk');
      const s = el('span', 'adm-fonte-s', 'verificando…');
      f.append(el('span', 'adm-fonte-d', ''), el('span', 'adm-fonte-n', ep), el('span', 'adm-fonte-ep adm-mono', '/functions/v1/' + ep), s);
      sw.append(f);
      const t0 = performance.now();
      const online = () => { f.className = 'adm-fonte ok'; s.textContent = 'online · ' + Math.round(performance.now() - t0) + 'ms'; };
      // 1ª tentativa com CORS (mede e confirma); se o CORS barrar a resposta de erro, 2ª com no-cors só testa se está no ar
      fetch(BASE + ep, {cache: 'no-store'}).then(online)
        .catch(() => fetch(BASE + ep, {mode: 'no-cors', cache: 'no-store'}).then(online)
          .catch(() => { f.className = 'adm-fonte off'; s.textContent = 'sem resposta'; }));
    });
    saude.append(sw);
    sec.append(saude);
    return sec;
  }

  function render() {
    const A = agrega(D);
    const body = painel.querySelector('.adm-body'); body.replaceChildren();

    body.append(secaoSistema()); // ambiente, build, fontes e saúde das funções
    body.append(secaoRobo(D)); // monitor do robô
    body.append(secaoMetas()); // metas e desafios por indicador/DC

    // cards de resumo
    const cards = el('div', 'adm-cards');
    cards.append(
      card('Acessos (logins)', A.totalLogins),
      card('Pessoas', A.pessoas.length),
      card('Online agora', A.online.length, A.online.map((x) => prim(x.nome)).join(', ') || '—'),
      card('Aberturas de aba', A.totalAberturas),
    );
    body.append(cards);

    // pessoas
    const sec1 = el('div', 'adm-sec'); sec1.append(el('h3', 'adm-h', '👤 Pessoas'));
    const tab = el('table', 'adm-tab');
    const thead = el('tr'); ['Pessoa', 'Logins', 'Aberturas', 'Dias ativos', 'Último acesso', 'Uso'].forEach((t) => thead.append(el('th', '', t))); tab.append(thead);
    A.pessoas.forEach((o) => {
      const tr = el('tr');
      const nm = el('td', '', prim(o.nome)); if (A.onNomes.has(o.nome)) nm.append(el('span', 'adm-dot', ''));
      const engaj = o.logins ? (o.aberturas / o.logins) : 0;
      const tag = engaj >= 4 ? ['Ativo', 'adm-t-ok'] : engaj >= 1 ? ['Usa', 'adm-t-md'] : ['Só abre', 'adm-t-low'];
      const td6 = el('td'); td6.append(el('span', 'adm-tag ' + tag[1], tag[0]));
      tr.append(nm, el('td', 'adm-c', String(o.logins)), el('td', 'adm-c', String(o.aberturas)), el('td', 'adm-c', String(o.dias.size)), el('td', '', dt(o.ultimoLogin || o.ultimoEvt)), td6);
      tab.append(tr);
    });
    sec1.append(tab); body.append(sec1);

    // ranking de abas
    const sec2 = el('div', 'adm-sec'); sec2.append(el('h3', 'adm-h', '📑 Abas mais visitadas'));
    sec2.append(A.rankAbas.length ? barras(A.rankAbas.map(([a, v]) => [nomeAba(a), v])) : el('div', 'adm-vazio', 'Ainda sem dados de navegação — aparece conforme as pessoas usam.'));
    body.append(sec2);

    // atividade 14 dias
    const sec3 = el('div', 'adm-sec'); sec3.append(el('h3', 'adm-h', '📈 Atividade (14 dias)'));
    const g = el('div', 'adm-dias'); const maxD = Math.max(1, ...A.dias14.map((d) => d.n));
    A.dias14.forEach((d) => { const col = el('div', 'adm-dia'); const b = el('div', 'adm-dia-b'); b.style.height = (d.n / maxD * 100) + '%'; b.title = `${d.label}: ${d.n}`; col.append(b, el('div', 'adm-dia-l', d.label.slice(0, 2))); g.append(col); });
    sec3.append(g); body.append(sec3);

    body.append(secaoAcesso()); // confirmação de admin no rodapé
  }

  // ---- botão + painel ----
  const btn = el('button', 'adm-abre'); btn.type = 'button'; btn.append(el('span', '', '🔧 Painel dev'));
  const raiz = document.querySelector('.pt-side') || document.body;
  (document.querySelector('.pt-side-foot') || raiz).append(btn);

  const painel = el('div', 'adm-over'); painel.style.display = 'none';
  const cab = el('div', 'adm-cab');
  const tcol = el('div', 'adm-tcol');
  const tit = el('div', 'adm-tit'); tit.append(el('span', 'adm-live', ''), el('h2', '', '🔧 Painel do Desenvolvedor'), el('span', 'adm-env', 'produção'));
  tcol.append(tit, el('div', 'adm-cab-sub adm-mono', `nordeste-ii · supabase:iemdlzzz… · build ${BUILD}`));
  const acoes = el('div', 'adm-acoes');
  const rec = el('button', 'adm-rec', '↻ Atualizar'); rec.type = 'button';
  const fechar = el('button', 'adm-x', '✕'); fechar.type = 'button';
  acoes.append(rec, fechar); cab.append(tcol, acoes);
  painel.append(cab, el('div', 'adm-body'));
  document.body.append(painel);

  const abrir = async () => { painel.style.display = 'flex'; render(); await carregarMetas(); render(); };
  btn.addEventListener('click', abrir);
  fechar.addEventListener('click', () => { painel.style.display = 'none'; });
  rec.addEventListener('click', async () => { rec.disabled = true; rec.textContent = '↻ …'; try { D = await window.portalApi('admin', {metodo: 'GET'}); await carregarMetas(); render(); } catch (e) { /* nada */ } finally { rec.disabled = false; rec.textContent = '↻ Atualizar'; } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && painel.style.display !== 'none') painel.style.display = 'none'; });
})();
