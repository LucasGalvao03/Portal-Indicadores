/* ---------- Ao vivo: descarregamento e consolidação por DC, em qualquer intervalo de ontem e hoje ---------- */
(() => {
  const DCS = ['DC-PI2', 'DC-CE1', 'DC-PI3'];
  const el = (t, c, x) => PT.el(t, c, x);
  const int = (n) => PT.fmt(n || 0, 'int');
  const p2 = (n) => String(n).padStart(2, '0');
  const fmtL = (d) => `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
  const agoraL = () => fmtL(new Date(Date.now() - 3 * 3600e3)); // hora de Fortaleza, 'aaaa-mm-dd hh:mm'
  const ms = (s) => Date.parse(s.slice(0, 16).replace(' ', 'T') + ':00Z');
  const soma = (s, min) => fmtL(new Date(ms(s) + min * 60e3));
  const hhmm = (min) => { min = Math.max(0, Math.round(min)); return `${Math.floor(min / 60)}h${p2(min % 60)}`; };
  const dm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  const quando = (s) => (s ? `${s.slice(0, 10) === agoraL().slice(0, 10) ? '' : dm(s) + ' '}${s.slice(11, 16)}` : '—');

  // faixa de produtividade: < lo = vermelho · lo até hi = amarelo · > hi = verde
  const nivel = (v, lo, hi) => (v == null ? '' : v < lo ? 'vermelho' : v <= hi ? 'amarelo' : 'verde');
  // pacotes ÷ hora, com piso de 1 hora: enquanto não fecha 1h, mostra o acumulado (não projeta)
  const porHora = (n, min) => n > 0 ? Math.round(n / Math.max(1, (min || 0) / 60)) : null;
  // metas de ritmo por DC [amarelo a partir de, verde a partir de]; DCs não listados usam o padrão
  const META_PADRAO = {descarga: [3000, 3500], consolida: [1000, 1500]};
  const METAS = {
    'DC-PI3': {descarga: [500, 1000], consolida: [1000, 1500]}, // PI3 é menor: descarga 500/1000
  };
  const metaDe = (dc, t) => ((METAS[dc] || META_PADRAO)[t] || META_PADRAO[t]);
  const palavraRitmo = {verde: 'Produtividade Alta', amarelo: 'Produtividade Média', vermelho: 'Produtividade Baixa'};
  const emojiRitmo = {verde: '🟢', amarelo: '🟡', vermelho: '🔴'};
  // bip de alerta (som) quando a produtividade cai pro vermelho ao vivo
  let somAC = null;
  const alertaAnterior = {};
  function bip() {
    try {
      somAC = somAC || new (window.AudioContext || window.webkitAudioContext)();
      if (somAC.state === 'suspended') somAC.resume();
      const t0 = somAC.currentTime;
      [0, 0.34].forEach((off) => {
        const o = somAC.createOscillator(), g = somAC.createGain();
        o.type = 'square'; o.frequency.value = 880;
        o.connect(g); g.connect(somAC.destination);
        g.gain.setValueAtTime(0.0001, t0 + off);
        g.gain.exponentialRampToValueAtTime(0.16, t0 + off + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + 0.3);
        o.start(t0 + off); o.stop(t0 + off + 0.32);
      });
    } catch (e) { /* navegador pode bloquear áudio até o 1º clique na página */ }
  }

  // cada DC guarda o seu próprio intervalo (fim = null → até agora, ao vivo)
  // duas abas usam este painel: Ao vivo (receb = descarga e consolidação) e Expedição ao vivo (exped = carregamento);
  // cada aba guarda o seu DC e, em cada DC, o seu intervalo
  let dcSel = 'DC-PI2', modo = 'receb', recebGeral = false, recebSub = 'operacao';
  const dcPor = {receb: 'DC-PI2', exped: 'DC-PI2'};
  const filtro = Object.fromEntries(DCS.map((d) => [d, {preset: 'hoje', ini: null, fim: null}]));
  const dados = {}, erros = {}, viagens = {}, recebendo = {};
  let atualizando = false;
  const aba = (dc) => 'AoVivo_' + dc.replace('DC-', '');
  const abaViagens = (dc) => 'Viagens_' + dc.replace('DC-', '');
  const abaReceb = (dc) => 'Recebimento_' + dc.replace('DC-', '');
  async function carregar(dc) {
    atualizando = true;
    try { dados[dc] = JSON.parse(await window.portalLer(aba(dc))); erros[dc] = null; } catch (e) { erros[dc] = e.message; if (!dados[dc]) dados[dc] = null; }
    try { viagens[dc] = JSON.parse(await window.portalLer(abaViagens(dc))); } catch (e) { /* viagens do LM são opcionais: sem elas o painel cai no modo antigo */ }
    try { recebendo[dc] = JSON.parse(await window.portalLer(abaReceb(dc))); } catch (e) { /* carros chegando (Monitor) são opcionais */ }
    atualizando = false;
    dash.render();
  }
  // ---- usado pelo Modo TV: quais DCs estão EM ANDAMENTO agora, por seção ----
  function sitClasse(A, t, agora) {
    if (!A) return null;
    const m = (A.marcas || []).find((x) => x.tipo === t) || {};
    const L = (A.minutos && A.minutos[t]) || [], ult = L.length ? L[L.length - 1][0] : null;
    const atras = m.ate ? (ms(agora) - ms(m.ate)) / 60000 : null;
    const semBipe = ult ? (ms(m.ate || agora) - ms(ult)) / 60000 : null;
    if (m.erro && !/^(processando|ok)\|/.test(String(m.erro))) return 'erro';
    if (atras == null || atras > 15) return 'cinza';
    if (semBipe == null || semBipe > 10) return 'vermelho';
    return 'verde';
  }
  window.aovivoAtivos = async function () {
    await Promise.all(DCS.map(async (d) => {
      try { dados[d] = JSON.parse(await window.portalLer(aba(d))); } catch (e) { /* mantém o que já tem */ }
      try { viagens[d] = JSON.parse(await window.portalLer(abaViagens(d))); } catch (e) { /* opcional */ }
    }));
    const agora = agoraL(), ativo = {aovivo: [], expedicao: []};
    const janIni = agora.slice(0, 10) + ' 00:00', janFim = soma(janIni, 1800); // hoje 00:00 → amanhã 06:00
    // DC com carro aguardando carregamento (Waiting Departure no LM, nascido no DC) também é "ativo" na expedição → entra no Modo TV
    const temAguardando = (d) => Array.isArray(viagens[d]) && viagens[d].some((v) => v.estado_cod === 5 && !v.saiu
      && (!v.origem || v.origem === d) && v.plan_saida && v.plan_saida.slice(0, 16) >= janIni && v.plan_saida.slice(0, 16) <= janFim);
    DCS.forEach((d) => {
      const A = dados[d];
      if (sitClasse(A, 'descarga', agora) === 'verde' || sitClasse(A, 'consolida', agora) === 'verde') ativo.aovivo.push(d);
      if (sitClasse(A, 'carga', agora) === 'verde' || temAguardando(d)) ativo.expedicao.push(d);
    });
    return ativo;
  };
  (async () => {
    await window.PORTAL_LOGIN;
    carregar(dcSel);
    setInterval(() => { if (!document.hidden && (!document.getElementById('aovivo').hidden || !document.getElementById('expedicao').hidden)) carregar(dcSel); }, 60000);
  })();

  const presets = () => {
    const a = agoraL(), hoje = a.slice(0, 10), ontem = soma(hoje + ' 00:00', -1440).slice(0, 10);
    return {
      hoje: ['Hoje', hoje + ' 00:00', null],
      virada: ['Ontem 18h → agora', ontem + ' 18:00', null],
      ult3: ['Últimas 3 h', soma(a, -180), null],
      ontem: ['Ontem', ontem + ' 00:00', ontem + ' 23:59'],
    };
  };

  // números do intervalo a partir dos bipes por minuto
  function calcula(lista, de, ate, paradoMin) {
    const L = (lista || []).filter(([m]) => m >= de && m <= ate);
    const n = d3.sum(L, (x) => x[1]);
    if (!L.length) return {n: 0, L, ini: null, fim: null, total: 0, parado: 0, ult30: 0};
    let parado = 0;
    for (let i = 1; i < L.length; i++) { const g = (ms(L[i][0]) - ms(L[i - 1][0])) / 60000; if (g > paradoMin) parado += g; }
    const ref = ate < agoraL() ? ate : agoraL();
    const ult30 = d3.sum(L.filter(([m]) => m > soma(ref, -30)), (x) => x[1]);
    return {n, L, ini: L[0][0], fim: L[L.length - 1][0], total: (ms(L[L.length - 1][0]) - ms(L[0][0])) / 60000, parado, ult30};
  }

  // gráfico de LINHA estiloso (linha suave + área com degradê + pontos); mesma assinatura de antes
  function grafico(box, des, con, de, ate, um) {
    box.replaceChildren();
    const span = (ms(ate) - ms(de)) / 60000, passo = span <= 240 ? 15 : 60;
    const balde = (m) => { const t = ms(m), b = passo * 60e3; return fmtL(new Date(Math.floor(t / b) * b)); };
    const mp = new Map();
    const add = (L, k) => L.forEach(([m, n]) => { const b = balde(m); const r = mp.get(b) || {b, d: 0, c: 0}; r[k] += n; mp.set(b, r); });
    add(des.L, 'd'); add(con.L, 'c');
    if (!mp.size) { box.append(el('p', 'pt-note', 'Sem bipes neste intervalo.')); return; }
    const ks = [...mp.keys()].sort(), pts = [];
    for (let b = ks[0]; b <= ks[ks.length - 1]; b = soma(b, passo)) pts.push(mp.get(b) || {b, d: 0, c: 0});
    const W = Math.max(320, box.clientWidth || 700), H = um ? 160 : 208, ml = 16, mr = 16, mt = 26, mb = 30;
    const x = d3.scalePoint().domain(pts.map((p) => p.b)).range([ml, W - mr]).padding(0.5);
    const y = d3.scaleLinear().domain([0, (d3.max(pts, (p) => Math.max(p.d, p.c)) || 1) * 1.2]).range([H - mb, mt]);
    const svg = d3.select(box).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('width', '100%').attr('role', 'img').attr('aria-label', 'Pacotes por período');
    const uid = 'av' + Math.random().toString(36).slice(2, 8), defs = svg.append('defs');
    const k = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + 'k' : String(n));
    const xx = (p) => x(p.b);
    // virada do dia
    pts.forEach((p, i) => { if (i && p.b.slice(0, 10) !== pts[i - 1].b.slice(0, 10)) {
      const vx = (x(p.b) + x(pts[i - 1].b)) / 2;
      svg.append('line').attr('x1', vx).attr('x2', vx).attr('y1', mt - 12).attr('y2', H - mb).style('stroke', 'var(--color-fg-muted)').attr('stroke-dasharray', '3 4');
      svg.append('text').attr('x', vx + 4).attr('y', mt - 4).style('fill', 'var(--color-fg-muted)').style('font-size', '10px').text(dm(p.b));
    } });
    const area = (key) => d3.area().x(xx).y0(y(0)).y1((p) => y(p[key])).curve(d3.curveMonotoneX);
    const linha = (key) => d3.line().x(xx).y((p) => y(p[key])).curve(d3.curveMonotoneX);
    const serie = (key, cor, nome) => {
      const gid = uid + key, g = defs.append('linearGradient').attr('id', gid).attr('x1', 0).attr('x2', 0).attr('y1', 0).attr('y2', 1);
      g.append('stop').attr('offset', '0%').attr('stop-color', cor).attr('stop-opacity', 0.33);
      g.append('stop').attr('offset', '100%').attr('stop-color', cor).attr('stop-opacity', 0);
      svg.append('path').datum(pts).attr('d', area(key)).attr('fill', `url(#${gid})`);
      svg.append('path').datum(pts).attr('d', linha(key)).attr('fill', 'none').attr('stroke', cor).attr('stroke-width', 2.4).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round');
      const pontos = svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', xx).attr('cy', (p) => y(p[key])).attr('r', 2.9).attr('fill', 'var(--color-panel)').attr('stroke', cor).attr('stroke-width', 1.8);
      pontos.append('title').text((p) => um ? `${dm(p.b)} ${p.b.slice(11, 16)} · carregados ${int(p.d)}` : `${dm(p.b)} ${p.b.slice(11, 16)} · descarregados ${int(p.d)} · consolidados ${int(p.c)}`);
    };
    if (!um) serie('c', 'var(--pt-c2)');
    serie('d', 'var(--pt-c1)');
    // rótulos de valor da série principal, quando há espaço
    const passoPx = pts.length > 1 ? (x(pts[1].b) - x(pts[0].b)) : (W - ml - mr);
    const rotulos = (key, cor) => svg.append('g').selectAll('text').data(pts.filter((p) => p[key])).join('text')
      .attr('x', xx).attr('y', (p) => y(p[key]) - 9).attr('text-anchor', 'middle').attr('class', 'off-rot').style('fill', cor || 'var(--color-fg)').style('font-size', '10px').text((p) => k(p[key]));
    if (passoPx >= 34) { if (!um) rotulos('c', 'var(--pt-c2)'); rotulos('d', um ? null : 'var(--pt-c1)'); }
    // eixo x
    const cada = Math.max(1, Math.ceil(pts.length / Math.floor((W - ml - mr) / 40)));
    svg.append('g').selectAll('text').data(pts.filter((p, i) => i % cada === 0)).join('text')
      .attr('x', xx).attr('y', H - 10).attr('text-anchor', 'middle').style('fill', 'var(--color-fg-muted)').style('font-size', '10px')
      .text((p) => (passo === 60 ? p.b.slice(11, 13) + 'h' : p.b.slice(11, 16)));
  }

  function ranking(titulo, linhas, total) {
    const c = el('div', 'pt-card av-rank');
    c.append(el('h3', '', titulo));
    if (!linhas.length) { c.append(el('p', 'pt-note', 'Sem dados neste intervalo.')); return c; }
    const max = linhas[0][1], ol = el('ol', 'av-lista');
    linhas.forEach(([nome, n], i) => {
      const li = el('li'), b = el('span', 'av-barra'); b.style.width = (n / max * 100).toFixed(1) + '%';
      li.append(el('span', 'av-pos', String(i + 1)), el('span', 'av-nome', nome), el('span', 'av-n', int(n) + (total ? ` · ${PT.fmt(n / total, 'pct0')}` : '')), b);
      ol.append(li);
    });
    c.append(ol);
    return c;
  }
  const rank = (lista, de, ate) => {
    const b0 = fmtL(new Date(Math.floor(ms(de) / 9e5) * 9e5)), m = new Map();
    (lista || []).forEach(([b, nome, n]) => { if (b >= b0 && b <= ate) m.set(nome, (m.get(nome) || 0) + n); });
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 12);
  };
  // como rank, mas também conta os blocos de 15 min em que o operador bipou (para estimar o ritmo/hora)
  const rankRitmo = (lista, de, ate) => {
    const b0 = fmtL(new Date(Math.floor(ms(de) / 9e5) * 9e5)), m = new Map();
    (lista || []).forEach(([b, nome, n]) => { if (b >= b0 && b <= ate) { const r = m.get(nome) || {n: 0, blocos: new Set()}; r.n += n; r.blocos.add(b); m.set(nome, r); } });
    return [...m].map(([nome, r]) => [nome, r.n, r.blocos.size]).sort((a, b) => b[1] - a[1]).slice(0, 12);
  };
  // ranking por operador com ritmo/hora, cor da faixa e marca de meta (consolidação: meta 400/h)
  function rankingOp(titulo, linhas, meta) {
    const c = el('div', 'pt-card av-rank');
    c.append(el('h3', '', titulo));
    if (!linhas.length) { c.append(el('p', 'pt-note', 'Sem dados neste intervalo.')); return c; }
    const max = linhas[0][1], ol = el('ol', 'av-lista');
    linhas.forEach(([nome, n, blocos], i) => {
      const ritmo = porHora(n, blocos * 15) || 0; // pacotes ÷ tempo ativo (blocos de 15 min), com mínimo de 1 h: antes de fechar a hora, mantém a quantidade bipada
      const nv = ritmo >= meta ? 'verde' : ritmo >= meta * 0.75 ? 'amarelo' : 'vermelho';
      const li = el('li', 'tem-ritmo'), b = el('span', 'av-barra'); b.style.width = (n / max * 100).toFixed(1) + '%';
      const dir = el('span', 'av-n');
      dir.append(el('span', 'av-dot ' + nv), document.createTextNode(`${int(n)} · ${int(ritmo)}/h`));
      if (ritmo >= meta) dir.append(el('span', 'av-meta', '✓'));
      li.append(el('span', 'av-pos', String(i + 1)), el('span', 'av-nome', nome), dir, b);
      li.title = `${nome} · ${int(ritmo)} pacotes/hora · meta ${meta}/h · ${ritmo >= meta ? 'na meta ✓' : 'abaixo da meta'}`;
      ol.append(li);
    });
    c.append(ol);
    c.append(el('p', 'pt-note', `Ritmo = pacotes ÷ tempo ativo (blocos de 15 min); até fechar 1 h, vale a quantidade bipada. Meta ${meta}/h por operador.`));
    return c;
  }

  // ---------- expedição (carregamento) ----------
  function expedicao(A, de, ate, fim, agora, sit) {
    const out = [], pm = A.parado_min || 10;
    if (!(A.marcas || []).some((m) => m.tipo === 'carga')) {
      out.push(el('div', 'av-aviso', 'A expedição ainda não está ligada no robô. Assim que ele começar a puxar o LoadingScan, os dados aparecem aqui.'));
      return out;
    }
    const car = calcula(A.minutos && A.minutos.carga, de, ate, pm);
    const liquido = Math.max(0, car.total - car.parado);
    // pacotes de cada rota no intervalo (blocos de 15 min) + dados da rota
    const b0 = fmtL(new Date(Math.floor(ms(de) / 9e5) * 9e5)), porRota = new Map();
    (A.rotas_15 || []).forEach(([b, rota, n]) => { if (b >= b0 && b <= ate) porRota.set(rota, (porRota.get(rota) || 0) + n); });
    const info = new Map((A.rotas || []).map((r) => [r.rota, r]));
    const rotas = [...porRota].map(([rota, n]) => ({...(info.get(rota) || {rota}), nInt: n})).sort((a, b) => String(b.fim).localeCompare(String(a.fim)));
    const placas = new Set(rotas.flatMap((r) => String(r.placas || '').split(', ').filter(Boolean)));
    const sacas = d3.sum(rotas, (r) => r.sacas || 0);
    // viagens do Relatório LM do DC (estado real do carro) — cruza com a rota do LoadingScan pelo routeName + horário de partida
    const VS = (!fim && Array.isArray(viagens[dcSel])) ? viagens[dcSel] : [];
    const hora4 = (s) => (s ? s.slice(11, 13) + s.slice(14, 16) : ''); // 'HH:MM' do horário -> 'HHMM' (pra casar com o Train No)
    const mmdd = (s) => (s ? s.slice(5, 7) + s.slice(8, 10) : ''); // '2026-12-04' -> '1204' (data embutida no Train No)
    const casaViagem = (r) => {
      if (!VS.length) return null;
      const rota = String(r.rota || ''), placasR = String(r.placas || '').split(', ').filter(Boolean);
      // o Train No começa com a routeName — às vezes com "-", às vezes colado a números (ex. PI3: 2-GU-PI3-2-CE1-A120157)
      let cand = VS.filter((v) => v.rota && rota.startsWith(v.rota) && !/[a-z]/i.test(rota.charAt(v.rota.length)));
      if (cand.length > 1) { const d = cand.filter((v) => v.plan_saida && rota.includes(mmdd(v.plan_saida)) && rota.includes('-' + hora4(v.plan_saida) + '-')); if (d.length) cand = d; } // desempata por DATA + horário (embutidos no Train No)
      if (cand.length > 1) { const h = cand.filter((v) => v.plan_saida && rota.includes('-' + hora4(v.plan_saida) + '-')); if (h.length) cand = h; } // só horário
      if (cand.length > 1 && placasR.length) { const p = cand.filter((v) => placasR.includes(v.placa)); if (p.length) cand = p; }
      if (cand.length > 1) { const p = cand.filter((v) => v.saiu || v.estado_cod === 2); if (p.length) cand = p; } // ainda empatado: prefere a que já partiu/concluiu
      if (!cand.length && placasR.length) cand = VS.filter((v) => placasR.includes(v.placa)); // sem prefixo: cai na placa
      return cand[0] || null;
    };
    const quandoD = (s) => (s ? `${dm(s)} ${s.slice(11, 16)}` : '—'); // sempre com data: DD/MM HH:MM
    // DS própria do DC (transferência interna): não passa por MDF-e nem "expede" — só carrega
    const ehDSpropria = (r) => /\b(CERI|PIAI|PICI)\b/.test(String(r.ds || '').toUpperCase());
    const vMatch = new Map(rotas.map((r) => [r, fim ? null : casaViagem(r)]));
    // estado do carro: Carregando (bipando) → Aguardando MDF-e (bipe parou) → Expedido (partida no Relatório LM, com data)
    const est = new Map(rotas.map((r) => {
      if (fim) return [r, {cls: 'fim', txt: 'no período'}];
      const v = vMatch.get(r);
      const gap = (ms(agora) - ms(r.fim)) / 60000; // minutos desde o último bipe de carregamento
      // terminou de carregar: COM viagem → SÓ pela conclusão real do LM (loadingCompletedDate); enquanto esse
      // campo estiver vazio, segue Carregando (uma pausa no bipe não marca como terminado).
      // SEM viagem casada (ex.: DS interna fora do LM) → cai no bipe (gap > 10 min).
      const concluiu = (x) => { const s = String(x || '').trim(); return !!s && s !== '-'; };
      const terminou = v ? concluiu(v.carregou) : (gap > 10);
      if (ehDSpropria(r)) return [r, terminou ? {cls: 'fim', txt: 'Carregado'} : {cls: 'agora', txt: 'Carregando'}]; // interna: sem MDF-e/Expedido
      if (v && (v.saiu || v.estado_cod === 2)) return [r, {cls: 'transito', txt: `Expedido ${v.saiu ? quandoD(v.saiu) : ''}`.trim()}]; // partiu/concluído no LM
      if (!terminou) return [r, {cls: 'agora', txt: 'Carregando'}];
      return [r, {cls: 'pausa', txt: 'Aguardando MDF-e'}];
    }));
    const estado = (r) => est.get(r) || {cls: 'fim', txt: ''};
    const motoristaDe = (r) => r.motoristas || (vMatch.get(r) || {}).motorista || '';
    const uuidDe = (r) => (vMatch.get(r) || {}).uuid || '';
    const uuidTag = (u) => { // UUID clicável (copia pro clipboard) pra consultar no sistema
      if (!u) return null;
      const s = el('span', 'av-uuid', u); s.title = 'Clique para copiar o UUID';
      s.addEventListener('click', () => { try { navigator.clipboard.writeText(u); } catch (e) {} s.classList.add('ok'); setTimeout(() => s.classList.remove('ok'), 1000); });
      return s;
    };
    // viagens que já chegaram no DC (motorista fez check-in = "Waiting Departure") mas ainda não têm bipe de carregamento
    const casadas = new Set([...vMatch.values()].filter(Boolean).map((v) => v.uuid));
    const janIni = agoraL().slice(0, 10) + ' 00:00', janFim = soma(janIni, 1800); // hoje 00:00 → amanhã 06:00 (operação de hoje + madrugada)
    // 5 = Waiting Departure (motorista fez check-in no DC); só a operação de hoje/madrugada, não viagens de amanhã de dia
    // só as que NASCEM neste DC (origem = o DC); as de passagem (origem em outro hub) não entram aqui — elas só casam no carregamento
    const chegaram = fim ? [] : VS.filter((v) => v.estado_cod === 5 && !v.saiu && !casadas.has(v.uuid)
      && (!v.origem || v.origem === dcSel)
      && v.plan_saida && v.plan_saida.slice(0, 16) >= janIni && v.plan_saida.slice(0, 16) <= janFim);
    const c = el('div', 'av-dc av-exp');
    const h = el('div', 'av-dc-h');
    h.append(el('span', '', `🚚 ${dcSel} · Expedição · ${dm(de)} ${de.slice(11, 16)} → ${fim ? `${dm(ate)} ${ate.slice(11, 16)}` : 'agora'}`), el('span', 'av-ult ' + (fim ? '' : sit.cls), fim ? (car.fim ? `último bipe ${quando(car.fim)}` : 'sem bipes no intervalo') : sit.txt));
    const kpi = (t, v, sub, cls) => { const x = el('div', 'av-kpi ' + (cls || '')); x.append(el('div', 'av-kpi-h', t), el('div', 'av-kpi-v', v)); if (sub) x.append(el('div', 'av-kpi-s', sub)); return x; };
    const k = el('div', 'av-kpis');
    k.append(
      kpi('Pacotes carregados', int(car.n), car.ini ? `${quando(car.ini)} → ${quando(car.fim)}` : '', 'des'),
      kpi('Sacas', int(sacas), 'das rotas do período', 'con'),
      kpi('Rotas', int(rotas.length), fim ? '' : `${rotas.filter((r) => estado(r).cls === 'agora').length} carregando agora`),
      kpi('Tempo total', hhmm(car.total), '1º ao último bipe'),
      kpi('Tempo parado', hhmm(car.parado), `pausas > ${pm} min`),
      kpi('Pacotes/hora', liquido > 0 ? int(car.n / (liquido / 60)) : '—', 'no tempo líquido'),
    );
    c.append(h, k);
    // chegaram no DC (check-in feito) mas ainda sem bipe de carregamento — a rota vai carregar
    if (chegaram.length) {
      c.append(el('div', 'av-sub', `Chegaram no DC — aguardando carregamento (${chegaram.length})`));
      const gc = el('div', 'av-patio');
      chegaram.forEach((v) => {
        const x = el('div', 'av-rota pausa');
        const topo = el('div', 'av-rota-h'); const nr = el('b', '', v.rota || v.uuid); nr.title = v.uuid; topo.append(nr, el('span', 'av-rota-st', 'aguardando carregamento'));
        const pl = el('div', 'av-rota-pl'); pl.append(el('span', 'av-placa', v.placa || 'sem placa'), document.createTextNode(v.motorista ? ` · ${v.motorista}` : ''));
        x.append(topo, pl, el('div', 'av-rota-ds', '→ ' + (v.ds || '—')));
        if (v.chegada_dc) x.append(el('div', 'av-rota-ck', '🕒 check-in no DC: ' + quandoD(v.chegada_dc)));
        const ut = uuidTag(v.uuid); if (ut) { const uw = el('div', 'av-rota-uuid'); uw.append('UUID: ', ut); x.append(uw); }
        gc.append(x);
      });
      c.append(gc);
    }
    // rotas carregando agora
    const agoraR = fim ? [] : rotas.filter((r) => ['agora', 'pausa'].includes(estado(r).cls));
    if (!fim) {
      c.append(el('div', 'av-sub', 'Rotas no pátio agora'));
      if (!agoraR.length) c.append(el('p', 'pt-note av-patio-vazio', sit.cls === 'cinza'
        ? 'O robô ainda está alcançando o horário atual — as rotas em carregamento aparecem aqui assim que ele chegar em agora.'
        : 'Nenhuma rota no pátio agora (Carregando ou Aguardando MDF-e).'));
    }
    if (agoraR.length) {
      const g = el('div', 'av-patio');
      agoraR.forEach((r) => {
        const e = estado(r), x = el('div', 'av-rota ' + e.cls);
        const topo = el('div', 'av-rota-h'); const nr = el('b', '', r.rota); nr.title = r.rota; topo.append(nr, el('span', 'av-rota-st', e.txt));
        const mot = motoristaDe(r);
        const pl = el('div', 'av-rota-pl'); pl.append(el('span', 'av-placa', r.placas || 'sem placa'), document.createTextNode(mot ? ` · ${mot}` : ''));
        const nums = el('div', 'av-rota-n');
        nums.append(el('span', '', `📦 ${int(r.nInt)}`), el('span', '', `🎒 ${int(r.sacas || 0)} sacas`), el('span', '', `⏱ ${hhmm((ms(r.fim) - ms(r.ini)) / 60000)}`));
        x.append(topo, pl, el('div', 'av-rota-ds', '→ ' + (r.ds || '—')), nums, el('div', 'av-rota-op', '👷 ' + (r.operadores || '—')));
        const ut = uuidTag(uuidDe(r)); if (ut) { const uw = el('div', 'av-rota-uuid'); uw.append('UUID: ', ut); x.append(uw); }
        g.append(x);
      });
      c.append(g);
    }
    // veículos já finalizados passando na tela (faixa deslizante)
    const fins = fim ? rotas : rotas.filter((r) => ['transito', 'fim'].includes(estado(r).cls));
    if (fins.length) {
      c.append(el('div', 'av-sub', fim ? `Veículos finalizados (${fins.length})` : `Expedidos (${fins.length})`));
      const fx = el('div', 'av-marquee'), trilho = el('div', 'av-marq-trilho');
      const fchip = (r) => { const z = el('div', 'av-fchip'); const e = estado(r);
        z.append(el('span', 'av-fplaca', r.placas || 'sem placa'), el('span', 'av-frota', r.rota), el('span', 'av-fn', `📦 ${int(r.nInt)}`));
        if (e.cls === 'transito' || e.cls === 'fim') z.append(el('span', 'av-tag ' + e.cls, e.txt));
        z.title = `${r.rota} · ${r.placas || 'sem placa'} · ${int(r.nInt)} pacotes · ${int(r.sacas || 0)} sacas · ${e.txt}`;
        return z; };
      [...fins, ...fins].forEach((r) => trilho.append(fchip(r))); // dobrado = rolagem contínua
      fx.append(trilho); c.append(fx);
    }
    const gr = el('div', 'pt-chart av-graf');
    const leg = el('div', 'av-leg'); leg.append(el('span', 'l1', 'Pacotes carregados'));
    c.append(el('div', 'av-sub', (ms(ate) - ms(de)) / 60000 <= 240 ? 'Pacotes a cada 15 min' : 'Pacotes por hora'), gr, leg);
    out.push(c);
    requestAnimationFrame(() => grafico(gr, car, {L: []}, de, ate, true));
    // tabela de rotas
    const t = el('div', 'pt-card av-tab');
    t.append(el('h3', '', `Rotas do período (${rotas.length})`));
    if (!rotas.length) t.append(el('p', 'pt-note', 'Sem rotas neste intervalo.'));
    else {
      const w = el('div', 'pt-tbl-wrap'), tb = el('table', 'av-tbl'), th = el('tr');
      ['Rota', 'Placa', 'Motorista', 'Destino', 'Pacotes', 'Sacas', 'Início', 'Último bipe', 'Duração', 'UUID', 'Situação'].forEach((x) => th.append(el('th', '', x)));
      const thead = el('thead'); thead.append(th); tb.append(thead);
      const tbody = el('tbody');
      rotas.forEach((r) => {
        const e = estado(r), tr = el('tr');
        [r.rota, r.placas || '—', motoristaDe(r) || '—', r.ds || '—', int(r.nInt), int(r.sacas || 0), quando(r.ini), quando(r.fim), hhmm((ms(r.fim) - ms(r.ini)) / 60000)].forEach((v, i) => tr.append(el('td', i >= 4 && i <= 5 ? 'n' : '', v)));
        const uc = el('td', 'av-uuid-td'); const ut = uuidTag(uuidDe(r)); if (ut) uc.append(ut); else uc.textContent = '—'; tr.append(uc);
        const s = el('td'); s.append(el('span', 'av-tag ' + e.cls, e.txt)); tr.append(s);
        tbody.append(tr);
      });
      tb.append(tbody); w.append(tb); t.append(w);
    }
    out.push(t);
    const rk = el('div', 'av-ranks dois');
    rk.append(ranking('Carregamento por operador', rank(A.operadores && A.operadores.carga, de, ate), car.n),
      ranking('Carregamento por destino', rank(A.destinos && A.destinos.carga, de, ate), car.n));
    out.push(rk, el('p', 'pt-note', 'Rotas, pacotes e rankings somam blocos de 15 minutos; sacas são o total de cada rota. Carregando = bipe de carregamento; o fim (Aguardando MDF-e) vem da conclusão do Relatório LM — ramal e tronco — então uma pausa curta no bipe não marca como terminado. Expedido, com data = partida no LM. A chegada na DS é omitida por não ser confiável.'));
    return out;
  }

  const desenhar = (m) => (box) => {
    modo = m; dcSel = dcPor[m];
    const A = dados[dcSel], agora = agoraL();
    const dormindo = !A || !A.gerado || (ms(agora) - ms(A.gerado)) / 60000 > 10;  // robô parado/em soneca → mostra "Acordar"
    // topo: DC e intervalo
    const seg = el('div', 'pt-seg');
    DCS.forEach((d) => { const b = el('button', '', d); b.type = 'button'; b.setAttribute('aria-pressed', String(d === dcSel)); b.addEventListener('click', () => { dcPor[m] = dcSel = d; if (!dados[d]) carregar(d); dash.render(); }); seg.append(b); });
    const F = filtro[m + dcSel] || (filtro[m + dcSel] = {preset: 'hoje', ini: null, fim: null});
    const P = presets();
    if (F.preset && P[F.preset]) { F.ini = P[F.preset][1]; F.fim = P[F.preset][2]; }
    const {ini, fim, preset} = F;
    const de = ini || P.hoje[1], ate = fim || agora;
    const pseg = el('div', 'pt-seg');
    Object.entries(P).forEach(([k, [t]]) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(preset === k)); b.addEventListener('click', () => { F.preset = k; dash.render(); }); pseg.append(b); });
    const minimo = (A && A.desde) || P.ontem[1];
    const campo = (rot, v, set) => {
      const l = el('label', 'hc-data'), i = el('input', 'dash-select'); i.type = 'datetime-local'; i.step = 60;
      i.value = v ? v.replace(' ', 'T') : ''; i.min = minimo.replace(' ', 'T'); i.max = agora.replace(' ', 'T');
      i.addEventListener('change', () => { F.preset = null; set(i.value ? i.value.replace('T', ' ').slice(0, 16) : null); dash.render(); });
      l.append(el('span', '', rot), i); return l;
    };
    const filtros = el('div', 'av-filtros');
    filtros.append(seg, pseg, campo('De', de, (v) => { F.ini = v; }), campo('Até', fim, (v) => { F.fim = v; }));
    if (!fim) filtros.append(el('span', 'av-agora', 'até agora (ao vivo)'));
    const rf = el('button', 'av-refresh', atualizando ? '⟳ Atualizando…' : '⟳ Atualizar');
    rf.type = 'button'; rf.disabled = atualizando;
    rf.addEventListener('click', () => { carregar(dcSel); dash.render(); });
    filtros.append(rf);
    if (dormindo) {
      const ac = el('button', 'av-acordar', '⏰ Acordar robô');
      ac.type = 'button';
      ac.title = 'O robô parece parado (soneca) — avisa ele para voltar a puxar na hora';
      ac.addEventListener('click', async () => {
        const txt = ac.textContent; ac.disabled = true; ac.textContent = '⏰ Acordando…';
        try {
          await window.portalApi('acordar', {metodo: 'POST'});
          window.portalToast && window.portalToast({icone: '⏰', titulo: 'Robô avisado', texto: 'Se estava em soneca, volta a puxar em até ~15s.'});
        } catch (e) {
          window.portalToast && window.portalToast({icone: '⚠️', titulo: 'Não consegui avisar o robô', texto: String((e && e.message) || e).slice(0, 120)});
        } finally {
          setTimeout(() => { ac.disabled = false; ac.textContent = txt; }, 3000);
        }
      });
      filtros.append(ac);
    }
    const out = [filtros];

    if (!A) {
      out.push(el('p', 'pt-note', erros[dcSel] ? (/404/.test(erros[dcSel]) ? `O robô do ${dcSel} ainda não gravou dados.` : 'Não foi possível ler o painel ao vivo agora.') : 'Carregando…'));
      box.replaceChildren(...out); return;
    }
    const velho = A.gerado ? (ms(agora) - ms(A.gerado)) / 60000 : 999;
    const st = el('div', 'av-status');
    const viv = el('div', 'av-vivo ' + (velho <= 10 ? '' : 'off'));
    viv.append(el('i'), el('b', '', velho <= 10 ? 'AO VIVO' : 'PARADO'));
    st.append(viv, el('span', 'av-quando', `${dcSel} · robô atualizou às ${quando(A.gerado)}${velho > 10 ? ` (há ${hhmm(velho)})` : ''} · a tela atualiza sozinha a cada minuto`));
    // situação de cada relatório: verde = operação em andamento · cinza = robô ainda alcançando o horário atual
    // vermelho = robô em dia, mas as últimas puxadas vieram sem bipe (operação encerrada)
    const situacao = (t) => {
      const m = (A.marcas || []).find((x) => x.tipo === t) || {};
      const L = (A.minutos && A.minutos[t]) || [], ult = L.length ? L[L.length - 1][0] : null;
      const atras = m.ate ? (ms(agora) - ms(m.ate)) / 60000 : null;
      const semBipe = ult ? (ms(m.ate || agora) - ms(ult)) / 60000 : null;
      if (m.erro && !/^(processando|ok)\|/.test(String(m.erro))) return {cls: 'erro', txt: 'robô com erro, tentando de novo', ult, m};
      if (atras == null || atras > 15) return {cls: 'cinza', txt: m.ate ? `atualizando · puxou até ${quando(m.ate)}` : 'atualizando', ult, m};
      if (semBipe == null || semBipe > 10) return {cls: 'vermelho', txt: ult ? `operação encerrada · último bipe ${quando(ult)}` : 'sem operação hoje', ult, m};
      return {cls: 'verde', txt: `em andamento · último bipe ${quando(ult)}`, ult, m};
    };
    const sit = {descarga: situacao('descarga'), consolida: situacao('consolida'), carga: situacao('carga')};
    const pm = A.parado_min || 10;
    // ritmo (devagar / mais ou menos / a todo vapor) de cada operação, pela meta do DC
    const ritmoDe = (t) => {
      const [lo, hi] = metaDe(dcSel, t);
      const d = calcula(A.minutos && A.minutos[t], de, ate, pm);
      return nivel(porHora(d.n, Math.max(0, d.total - d.parado)), lo, hi);
    };
    const lido = el('div', 'av-lido');
    (modo === 'exped' ? [['carga', 'Expedição']] : [['descarga', 'Descarregamento'], ['consolida', 'Consolidação']]).forEach(([t, nome]) => {
      const x = sit[t], chip = el('span', 'av-chip ' + x.cls);
      chip.title = x.m.ate ? `Puxou até ${quando(x.m.ate)} · última rodada ${quando(x.m.quando)}` : '';
      chip.append(el('b', '', nome + ': '), document.createTextNode(x.txt));
      lido.append(chip);
    });
    // ritmo em chips próprios, encostados à direita (mesma linha do status, pra economizar espaço)
    if (modo !== 'exped') {
      const ritmos = el('div', 'av-ritmos');
      [['descarga', 'Descarga'], ['consolida', 'Consolidação']].forEach(([t, nome]) => {
        const fx = ritmoDe(t); if (!fx) return; // aparece sempre que houver dados (em andamento ou encerrada)
        const badge = el('div', 'av-ritmo-badge ' + fx);
        badge.append(el('span', 'av-ritmo-ic', emojiRitmo[fx]), el('span', 'av-ritmo-nome', nome + ': '), el('b', '', palavraRitmo[fx].toUpperCase()));
        ritmos.append(badge);
      });
      if (ritmos.childNodes.length) lido.append(ritmos);
    }
    out.push(st, lido);
    const errs = (A.marcas || []).filter((m) => m.erro && !/^(processando|ok)\|/.test(String(m.erro)));
    if (errs.some((m) => m.erro === 'TOKEN EXPIRADO')) out.push(el('div', 'av-aviso', 'O token do sistema iMile expirou: o robô parou de puxar dados. Atualize o TOKEN no config.py do robô e reinicie.'));
    else if (errs.length) out.push(el('div', 'av-aviso', 'O robô teve erro em: ' + errs.map((m) => ({descarga: 'descarregamento', consolida: 'consolidação', carga: 'expedição'})[m.tipo] || m.tipo).join(', ') + '. Ele tenta de novo a cada 3 min.'));
    // (o atraso do robô aparece em cinza nos quadros de situação)
    if (modo === 'exped') { out.push(...expedicao(A, de, ate, fim, agora, sit.carga)); box.replaceChildren(...out); return; }

    // sub-abas do Recebimento (só ao vivo e quando há carros chegando): Operação (padrão) x Chegando (detalhe)
    // SUSPENSO a pedido (quantidade a revisar) — reativar trocando o `false &&` abaixo por só a condição.
    const temCheg = false && !fim && Array.isArray(recebendo[dcSel]) && recebendo[dcSel].length;
    if (temCheg) {
      const ss = el('div', 'pt-seg av-subseg');
      [['operacao', 'Operação'], ['chegando', '🚚 Chegando']].forEach(([k, nome]) => {
        const b = el('button', '', nome); b.type = 'button'; b.setAttribute('aria-pressed', String(recebSub === k));
        b.addEventListener('click', () => { recebSub = k; dash.render(); });
        ss.append(b);
      });
      out.push(ss);
      if (recebSub === 'chegando') { const ch = chegando(agora); if (ch) out.push(ch); box.replaceChildren(...out); return; }
      const rc = resumoChegando(agora); if (rc) out.push(rc); // card resumo acima da operação
    }

    const des = calcula(A.minutos && A.minutos.descarga, de, ate, pm), con = calcula(A.minutos && A.minutos.consolida, de, ate, pm);
    const liquido = Math.max(0, des.total - des.parado);
    const liquidoCon = Math.max(0, con.total - con.parado);
    const phDes = porHora(des.n, liquido);
    const phCon = porHora(con.n, liquidoCon);
    const [desLo, desHi] = metaDe(dcSel, 'descarga'), [conLo, conHi] = metaDe(dcSel, 'consolida');
    const fxDes = nivel(phDes, desLo, desHi), fxCon = nivel(phCon, conLo, conHi);
    // bip quando o descarregamento está vermelho AO VIVO (só quando entra no vermelho, não repete a cada atualização)
    if (!fim && fxDes === 'vermelho' && alertaAnterior[dcSel] !== 'vermelho') bip();
    alertaAnterior[dcSel] = fim ? null : fxDes;
    const selo = (fx, emoji) => (fx === 'verde' ? ' ' + emoji : '');
    const c = el('div', 'av-dc');
    const h = el('div', 'av-dc-h');
    const ultimo = [des.fim, con.fim].filter(Boolean).sort().pop(), minSem = ultimo ? (ms(agora) - ms(ultimo)) / 60000 : null;
    h.append(el('span', '', `${dcSel} · ${dm(de)} ${de.slice(11, 16)} → ${fim ? `${dm(ate)} ${ate.slice(11, 16)}` : 'agora'}`),
      (() => {
        const cs = [sit.descarga.cls, sit.consolida.cls];
        const cls = fim ? '' : cs.includes('verde') ? 'verde' : cs.includes('cinza') ? 'cinza' : cs.every((c) => c === 'vermelho') ? 'vermelho' : '';
        const txt = minSem == null ? 'sem bipes no intervalo' : fim ? `último bipe ${quando(ultimo)}` : cls === 'verde' ? (minSem <= 2 ? 'em andamento · bipando agora' : `em andamento · último bipe ${quando(ultimo)}`) : cls === 'cinza' ? 'atualizando…' : `operação encerrada · último bipe ${quando(ultimo)}`;
        return el('span', 'av-ult ' + cls, txt);
      })());
    const kpi = (t, v, sub, cls) => { const x = el('div', 'av-kpi ' + (cls || '')); x.append(el('div', 'av-kpi-h', t), el('div', 'av-kpi-v', v)); if (sub) x.append(el('div', 'av-kpi-s', sub)); return x; };
    const taxa = des.n ? con.n / des.n : null;
    const k = el('div', 'av-kpis');
    k.append(
      kpi('Descarregados', int(des.n), des.ini ? `${quando(des.ini)} → ${quando(des.fim)}` : '', 'des'),
      kpi('Consolidados', int(con.n), con.ini ? `${quando(con.ini)} → ${quando(con.fim)}` : '', 'con'),
      kpi('Consolidado x Descarregado', taxa == null ? '—' : PT.fmt(taxa, 'pct0'), '', taxa == null ? '' : taxa >= 0.9 ? 'bom' : taxa >= 0.8 ? 'meio' : 'ruim'),
      kpi('Tempo total', hhmm(des.total), 'descarga · 1º ao último bipe'),
      kpi('Tempo parado', hhmm(des.parado), `pausas > ${pm} min`),
      kpi('Tempo líquido', hhmm(liquido), ''),
      kpi('Descarga/hora', phDes == null ? '—' : int(phDes) + selo(fxDes, '🚀'), `pacotes ÷ hora · meta ≥ ${desHi}/h`, fxDes ? 'alerta-' + fxDes : ''),
      kpi('Consolidação/hora', phCon == null ? '—' : int(phCon) + selo(fxCon, '🎉'), `pacotes ÷ hora · meta ≥ ${conHi}/h`, fxCon ? 'alerta-' + fxCon : ''),
    );
    const span = (ms(ate) - ms(de)) / 60000;
    const gr = el('div', 'pt-chart av-graf');
    const leg = el('div', 'av-leg'); leg.append(el('span', 'l1', 'Descarregados'), el('span', 'l2', 'Consolidados'));
    c.append(h, k, el('div', 'av-sub', span <= 240 ? 'Pacotes a cada 15 min' : 'Pacotes por hora'), gr, leg);
    out.push(c);
    requestAnimationFrame(() => grafico(gr, des, con, de, ate));

    const rk = el('div', 'av-ranks');
    rk.append(
      ranking('Descarregamento por operador', rank(A.operadores && A.operadores.descarga, de, ate), des.n),
      rankingOp('Consolidação por operador', rankRitmo(A.operadores && A.operadores.consolida, de, ate), 400),
      ranking('Consolidação por destino', rank(A.destinos && A.destinos.consolida, de, ate), con.n));
    out.push(rk, el('p', 'pt-note', 'Os rankings somam blocos de 15 minutos; os totais e tempos são minuto a minuto. O painel guarda ontem e hoje.'));
    box.replaceChildren(...out);
  };
  // ----- card resumido dos carros chegando (fica na aba Operação, acima) -----
  function resumoChegando(agora) {
    const R = Array.isArray(recebendo[dcSel]) ? recebendo[dcSel] : [];
    const hoje = agora.slice(0, 10);
    const hojeArr = R.filter((v) => v.estado_cod === 1 && v.plan_chegada && v.plan_chegada.slice(0, 10) === hoje);
    const totPct = hojeArr.reduce((s, v) => s + (+v.a_receber || 0), 0);
    const desc = hojeArr.filter((v) => v.desc_n && v.desc_ultimo && (ms(agora) - ms(v.desc_ultimo)) / 60000 <= 15).length;
    const card = el('div', 'av-resumo');
    const esq = el('div', 'av-resumo-esq');
    const txt = el('div', 'av-resumo-txt');
    const l1 = el('div', 'av-resumo-1'); l1.append(el('b', '', int(hojeArr.length)), el('span', '', ' carros chegando hoje'));
    txt.append(l1, el('div', 'av-resumo-2', `${int(totPct)} pacotes a receber`));
    esq.append(el('span', 'av-resumo-ic', '🚚'), txt);
    if (desc) esq.append(el('span', 'av-resumo-desc', `🔽 ${int(desc)} descarregando agora`));
    const b = el('button', 'av-resumo-b', 'Ver chegando ▸'); b.type = 'button';
    b.addEventListener('click', () => { recebSub = 'chegando'; dash.render(); });
    card.append(esq, b);
    return card;
  }

  // ----- carros chegando ao DC (Monitor de Transporte, via robô) -----
  function chegando(agora) {
    const R = Array.isArray(recebendo[dcSel]) ? recebendo[dcSel] : [];
    if (!R.length) return null;
    const hoje = agora.slice(0, 10);
    // painel principal: só os EM TRÂNSITO previstos pra chegar HOJE (o resto fica no "Ver todos")
    const hojeArr = R.filter((v) => v.estado_cod === 1 && v.plan_chegada && v.plan_chegada.slice(0, 10) === hoje);
    const lista = recebGeral ? R : hojeArr;
    const qd = (s) => (s ? `${dm(s)} ${s.slice(11, 16)}` : '—');
    const copia = (u) => { const s = el('span', 'av-uuid', u); if (!u) { s.textContent = '—'; return s; } s.title = 'Clique para copiar o UUID'; s.addEventListener('click', () => { navigator.clipboard && navigator.clipboard.writeText(u); s.classList.add('ok'); setTimeout(() => s.classList.remove('ok'), 1500); }); return s; };
    const ord = [...lista].sort((a, b) => String(a.plan_chegada || '').localeCompare(String(b.plan_chegada || '')));
    const totPct = ord.reduce((s, v) => s + (+v.a_receber || 0), 0);
    const sec = el('div', 'av-chega');
    const h = el('div', 'av-chega-h');
    h.append(el('span', '', `🚚 Carros chegando ao ${dcSel}`), el('span', 'av-chega-n', `${ord.length} carro(s) · ${int(totPct)} pacotes a receber`));
    const tg = el('button', 'av-chega-tg', recebGeral ? '◂ Só de hoje' : `Ver todos (${R.length})`);
    tg.type = 'button'; tg.addEventListener('click', () => { recebGeral = !recebGeral; dash.render(); });
    h.append(tg); sec.append(h);
    if (!ord.length) { sec.append(el('p', 'pt-note', 'Nenhum carro em trânsito previsto pra chegar hoje.')); return sec; }
    const grid = el('div', 'av-chega-grid');
    ord.forEach((v) => {
      const card = el('div', 'av-chega-c');
      const top = el('div', 'av-chega-top');
      const estCls = v.estado_cod === 1 ? 'transito' : v.estado_cod === 0 ? 'aguard' : '';
      top.append(el('b', 'av-chega-placa', v.placa || '—'), el('span', 'av-tag ' + estCls, v.estado || '—'));
      const rota = [v.origem, v.intermediarias, v.destino].filter(Boolean).join(' → ');
      const rec = el('div', 'av-chega-rec');
      rec.append(el('span', 'av-chega-rt', 'A receber'), el('b', 'av-chega-rv', int(v.a_receber) + ' pacotes'));
      const inf = el('div', 'av-chega-inf');
      inf.append(el('span', '', `check-in ${v.checkin || '—'}`), el('span', 'sep', '·'), el('span', '', `chega ${qd(v.plan_chegada)}`));
      card.append(top, el('div', 'av-chega-rota', rota), rec, inf);
      if (v.desc_n) { // cruzamento com o bipe do descarregamento (mesma placa)
        const min = v.desc_ultimo ? (ms(agora) - ms(v.desc_ultimo)) / 60000 : null;
        const ativo = min != null && min <= 15;
        if (ativo) card.classList.add('descarregando');
        const d = el('div', 'av-chega-desc' + (ativo ? ' ativo' : ''));
        d.append(el('span', '', `${ativo ? '🔽 descarregando agora' : '🔽 descarregou'} · ${int(v.desc_n)} pacotes`));
        if (v.desc_ultimo) d.append(el('span', 'av-chega-descu', `último bipe ${v.desc_ultimo.slice(11, 16)}`));
        card.append(d);
      }
      const pe = el('div', 'av-chega-pe');
      if (v.motorista) pe.append(el('span', 'av-chega-mot', v.motorista));
      const uw = el('div', 'av-chega-uuid'); uw.append('ID: ', copia(v.uuid));
      card.append(pe, uw);
      grid.append(card);
    });
    sec.append(grid);
    return sec;
  }
  dash.draw('aovivo-painel', desenhar('receb'));
  dash.draw('expedicao-painel', desenhar('exped'));
})();
