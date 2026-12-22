/* ===== Experiência: tema claro/escuro, busca rápida (Ctrl+K), saudação, Modo TV, avisos (toasts),
   carregamento animado, confete no ranking e botão de voltar ao topo.
   Tudo só no site: não mexe em dados nem no atributo "hidden" (o motor redesenha quando ele muda). */
(() => {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const guarda = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } };
  const le = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const raiz = () => document.querySelector('.pt') || document.body;
  const semMovimento = () => (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || document.body.classList.contains('apresentacao');
  // Modo Apresentação (só o admin liga pelo botão): congela animações/enfeites p/ a transmissão de tela ficar estável
  if (le('portal_apresentacao') === '1') document.body.classList.add('apresentacao');

  // ---------- avisos (toasts) ----------
  let pilha;
  function toast({titulo = '', texto = '', icone = '🔔', acao = null, tempo = 6000} = {}) {
    if (!pilha) { pilha = el('div', 'tt-pilha'); pilha.setAttribute('aria-live', 'polite'); raiz().append(pilha); }
    const t = el('div', 'tt');
    const c = el('div', 'tt-corpo'); if (titulo) c.append(el('b', '', titulo)); if (texto) c.append(el('span', 'tt-txt', texto));
    const x = el('button', 'tt-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Fechar');
    t.append(el('span', 'tt-ico', icone), c, x);
    const fechar = () => { t.classList.add('sai'); setTimeout(() => t.remove(), 300); };
    x.addEventListener('click', (e) => { e.stopPropagation(); fechar(); });
    if (acao) { t.classList.add('clica'); t.addEventListener('click', () => { acao(); fechar(); }); }
    pilha.append(t);
    while (pilha.children.length > 3) pilha.firstChild.remove();
    setTimeout(fechar, tempo);
  }
  window.portalToast = toast;
  window.addEventListener('portal:toast', (e) => toast(e.detail || {}));

  // ---------- tema: automático · claro · escuro ----------
  // O CSS do site usa "prefers-color-scheme"; para forçar um tema, as regras de cor de cada media query são ligadas/desligadas.
  const origem = new WeakMap();
  function aplicarTema(t) {
    const anda = (regras) => {
      for (const r of regras) {
        if (r.media && r.cssRules) {
          if (!origem.has(r)) origem.set(r, r.media.mediaText);
          const o = origem.get(r);
          if (/prefers-color-scheme/.test(o)) {
            let n = o;
            if (t !== 'auto') {
              const esc = t === 'escuro';
              n = o.replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/g, esc ? '(min-width: 0px)' : '(max-width: 0px)')
                .replace(/\(\s*prefers-color-scheme\s*:\s*light\s*\)/g, esc ? '(max-width: 0px)' : '(min-width: 0px)');
            }
            if (r.media.mediaText !== n) r.media.mediaText = n;
          }
          anda(r.cssRules);
        }
      }
    };
    for (const s of document.styleSheets) { let rr; try { rr = s.cssRules; } catch (e) { continue; } anda(rr); }
    document.documentElement.style.colorScheme = t === 'auto' ? '' : t === 'escuro' ? 'dark' : 'light';
    document.documentElement.dataset.tema = t;
    document.querySelectorAll('.tm-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tema === t)));
  }
  let tema = le('portal_tema') || 'auto';
  function trocarTema(t, ev) {
    tema = t; guarda('portal_tema', t);
    if (!document.startViewTransition || semMovimento()) { aplicarTema(t); return; }
    const x = ev && ev.clientX ? ev.clientX : innerWidth - 60, y = ev && ev.clientY ? ev.clientY : 60;
    const tr = document.startViewTransition(() => aplicarTema(t));
    tr.ready.then(() => {
      const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.documentElement.animate({clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`]},
        {duration: 600, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)'});
    }).catch(() => {});
  }
  function seletorTema() {
    const box = el('div', 'tm'); box.setAttribute('data-sem-traducao', '');
    [['claro', '☀️', 'Tema claro'], ['auto', '🖥️', 'Tema automático (igual ao do aparelho)'], ['escuro', '🌙', 'Tema escuro']].forEach(([k, ic, tit]) => {
      const b = el('button', 'tm-btn', ic); b.type = 'button'; b.dataset.tema = k; b.title = tit; b.setAttribute('aria-label', tit);
      b.setAttribute('aria-pressed', String(k === tema));
      b.addEventListener('click', (e) => trocarTema(k, e));
      box.append(b);
    });
    return box;
  }

  // ---------- busca rápida (Ctrl+K) ----------
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  let paleta;
  function itens() {
    const L = [];
    document.querySelectorAll('.pt-tab').forEach((b) => L.push({ico: '📊', txt: b.textContent.trim(), sub: 'Abrir aba', fazer: () => b.click()}));
    L.push({ico: '☀️', txt: 'Tema claro', sub: 'Aparência', fazer: () => trocarTema('claro')});
    L.push({ico: '🌙', txt: 'Tema escuro', sub: 'Aparência', fazer: () => trocarTema('escuro')});
    L.push({ico: '🖥️', txt: 'Tema automático', sub: 'Aparência', fazer: () => trocarTema('auto')});
    document.querySelectorAll('.pt-side .idi-btn').forEach((b) => L.push({ico: '🌐', txt: 'Idioma: ' + b.textContent, sub: 'Idioma', fazer: () => b.click()}));
    L.push({ico: '💬', txt: 'Abrir chat da equipe', sub: 'Chat', fazer: () => { const c = document.querySelector('.chat-btn'); if (c && !c.classList.contains('ativo')) c.click(); }});
    L.push({ico: '📺', txt: 'Modo TV do Ao vivo', sub: 'Tela cheia, troca de DC sozinha', fazer: () => modoTV(true)});
    L.push({ico: '⬆️', txt: 'Voltar ao topo', sub: 'Página', fazer: () => scrollTo({top: 0, behavior: 'smooth'})});
    L.push({ico: '🔄', txt: 'Recarregar o portal', sub: 'Página', fazer: () => location.reload()});
    return L;
  }
  function abrirPaleta() {
    if (paleta) { paleta.remove(); paleta = null; return; }
    paleta = el('div', 'kp-fundo');
    const box = el('div', 'kp'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Busca rápida');
    const campo = el('input', 'kp-campo'); campo.placeholder = 'O que você procura? (aba, tema, idioma, chat…)'; campo.setAttribute('aria-label', 'Buscar');
    const lista = el('div', 'kp-lista'); lista.setAttribute('role', 'listbox');
    const dica = el('div', 'kp-dica', '↑↓ navegar · Enter abrir · Esc fechar');
    box.append(campo, lista, dica); paleta.append(box); raiz().append(paleta);
    const todos = itens(); let sel = 0, vis = [];
    const pinta = () => {
      const q = norm(campo.value.trim());
      vis = todos.filter((i) => { const t = norm(i.txt + ' ' + i.sub); let p = 0; for (const ch of q) { p = t.indexOf(ch, p); if (p < 0) return false; p++; } return true; });
      sel = Math.min(sel, Math.max(0, vis.length - 1));
      lista.replaceChildren(...(vis.length ? vis.map((i, k) => {
        const o = el('div', 'kp-item' + (k === sel ? ' sel' : '')); o.setAttribute('role', 'option');
        const t = el('div', 'kp-t'); t.append(el('b', '', i.txt), el('span', '', i.sub));
        o.append(el('span', 'kp-ico', i.ico), t);
        o.addEventListener('mouseenter', () => { sel = k; lista.querySelectorAll('.kp-item').forEach((n, j) => n.classList.toggle('sel', j === sel)); });
        o.addEventListener('click', () => escolhe(i));
        return o;
      }) : [el('div', 'kp-nada', 'Nada encontrado.')]));
    };
    const escolhe = (i) => { paleta.remove(); paleta = null; setTimeout(() => i.fazer(), 30); };
    campo.addEventListener('input', () => { sel = 0; pinta(); });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(vis.length - 1, sel + 1); pinta(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); pinta(); e.preventDefault(); }
      else if (e.key === 'Enter' && vis[sel]) escolhe(vis[sel]);
      else if (e.key === 'Escape') { paleta.remove(); paleta = null; }
      const s = lista.querySelector('.sel'); if (s) s.scrollIntoView({block: 'nearest'});
    });
    paleta.addEventListener('click', (e) => { if (e.target === paleta) { paleta.remove(); paleta = null; } });
    pinta(); setTimeout(() => campo.focus(), 20);
  }
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); abrirPaleta(); }
  });

  // ---------- saudação na Visão geral ----------
  function saudacao() {
    const sec = document.getElementById('visao');
    if (!sec || sec.querySelector('.ola')) return;
    let nome = '';
    try { nome = (JSON.parse(le('portal_sessao') || '{}').nome || '').split(' ')[0]; } catch (e) { /* nada */ }
    const h = new Date().getHours();
    const oi = h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const box = el('div', 'ola');
    const txt = el('div', 'ola-txt');
    const t1 = el('div', 'ola-oi'); t1.append(document.createTextNode(oi + (nome ? ', ' : '')), el('span', 'ola-nome', nome), el('span', 'ola-mao', ' 👋'));
    t1.querySelector('.ola-nome').setAttribute('data-sem-traducao', '');
    const data = new Date().toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'});
    txt.append(t1, el('div', 'ola-data', data.charAt(0).toUpperCase() + data.slice(1)));
    const atalhos = el('div', 'ola-atalhos');
    [['aovivo', '📥', 'Ao vivo · Recebimento'], ['expedicao', '🚚', 'Ao vivo · Expedição'], ['ranking', '🏆', 'Ranking']].forEach(([id, ic, nomeAba]) => {
      const b = el('button', 'ola-at'); b.type = 'button'; b.append(el('span', 'ola-at-i', ic), el('span', '', nomeAba));
      b.addEventListener('click', () => { const t = document.querySelector(`.pt-tab[data-tab="${id}"]`); if (t) t.click(); });
      atalhos.append(b);
    });
    const busca = el('button', 'ola-busca'); busca.type = 'button';
    busca.append(el('span', '', '🔍 Buscar no portal'), el('kbd', '', 'Ctrl K'));
    busca.addEventListener('click', abrirPaleta);
    box.append(txt, atalhos, busca);
    const cab = sec.querySelector('.pt-sec-head');
    (cab ? cab.before.bind(cab) : sec.prepend.bind(sec))(box);
  }

  // ---------- Modo TV (Ao vivo em tela cheia, trocando de DC sozinho) ----------
  let tvTimer = null, tvAviso = null, tvFalta = 0;
  const TV_SEG = 30;
  const TV_SECS = ['aovivo', 'expedicao'];
  const TV_NOME = {aovivo: 'Recebimento', expedicao: 'Expedição'};
  function secAoVivo() { return TV_SECS.map((id) => document.getElementById(id)).find((s) => s && !s.hidden); }
  function dcAtual() {
    const s = secAoVivo(); if (!s) return '';
    const b = s.querySelector('.av-filtros .pt-seg button[aria-pressed="true"]');
    return b ? b.textContent.trim() : '';
  }
  // Modo TV mostra só os DCs EM ANDAMENTO agora (recebimento e/ou expedição). Monta o rodízio de forma dinâmica.
  // mantém o topo do painel à mostra na TV (o conteúdo é mais alto que a tela por causa do zoom)
  function tvTopo() {
    try { window.scrollTo(0, 0); } catch (e) { /* nada */ }
    document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
    const m = document.querySelector('.pt-main'); if (m) m.scrollTop = 0;
  }
  function tvIr(secId, achaBtn) {
    const atual = secAoVivo();
    if (!atual || atual.id !== secId) { const t = document.querySelector(`.pt-tab[data-tab="${secId}"]`); if (t) t.click(); }
    setTimeout(() => {
      const seg = document.querySelector(`#${secId} .av-filtros .pt-seg`);
      if (seg) { const b = achaBtn(seg); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }
      tvTopo(); setTimeout(tvTopo, 300); // sobe pro topo após trocar (e de novo depois do redesenho)
    }, 80);
  }
  const tvIrPara = (secId, i) => tvIr(secId, (seg) => { const bs = [...seg.querySelectorAll('button')]; return bs[i] || bs[0]; });
  const tvIrDC = (secId, dc) => tvIr(secId, (seg) => [...seg.querySelectorAll('button')].find((x) => x.textContent.trim() === dc));
  let tvSlots = [], tvIdx = -1, tvSemOp = false;
  let tvModo = 'ambos'; // 'ambos' | 'recebimento' (só descarregamento) | 'expedicao'
  let tvComercial = null, tvSelo = null, tvComAtivo = false, tvCheck = 0;
  let tvTransicao = null, tvAtualKey = '';
  // ----- neve do clima natalino (reutilizavel: comercial e transicao) -----
  function montaNeve(alvo, n) {
    const neve = el('div', 'tv-neve'), flocos = ['❄', '❅', '•', '✦'];
    for (let i = 0; i < n; i++) {
      const f = el('span', 'floco', flocos[i % flocos.length]);
      f.style.left = (Math.random() * 100) + '%';
      f.style.fontSize = (Math.random() * 14 + 8).toFixed(0) + 'px';
      f.style.animationDuration = (Math.random() * 6 + 7).toFixed(1) + 's';
      f.style.animationDelay = (-Math.random() * 12).toFixed(1) + 's';
      f.style.opacity = (Math.random() * 0.5 + 0.4).toFixed(2);
      neve.append(f);
    }
    alvo.append(neve);
  }
  async function tvRefresh() {
    if (typeof window.aovivoAtivos !== 'function') { tvSlots = []; return; }
    try {
      const at = await window.aovivoAtivos(), s = [];
      if (tvModo !== 'expedicao') (at.aovivo || []).forEach((dc) => s.push({sec: 'aovivo', dc}));
      if (tvModo !== 'recebimento') (at.expedicao || []).forEach((dc) => s.push({sec: 'expedicao', dc}));
      tvSlots = s; tvSemOp = s.length === 0;
    } catch (e) { /* mantém a lista anterior */ }
  }
  // ----- "comercial" no intervalo: sem operação, roda o vídeo da empresa; volta pro painel quando a operação retorna -----
  function montaComercial() {
    if (tvComercial) return;
    tvComercial = el('div', 'tv-intervalo');
    const v = el('video'); v.src = 'img/intervalo.mp4'; v.muted = true; v.loop = true; v.preload = 'auto';
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    tvComercial.append(v); montaNeve(tvComercial, 46); document.body.append(tvComercial);
    tvSelo = el('div', 'tv-selo'); document.body.append(tvSelo);
  }
  function mostraSelo(txt, cls, pisca) {
    if (!tvSelo) return;
    tvSelo.className = 'tv-selo ' + cls;
    tvSelo.replaceChildren(...(pisca ? [el('span', 'pisca')] : []), el('span', '', txt));
    requestAnimationFrame(() => tvSelo.classList.add('show'));
    clearTimeout(tvSelo._t); tvSelo._t = setTimeout(() => tvSelo.classList.remove('show'), 2600);
  }
  function entraComercial() {        // painel → comercial (fade)
    if (tvComAtivo) return;
    montaComercial(); tvComAtivo = true; tvCheck = 8;
    const v = tvComercial.querySelector('video');
    try { v.currentTime = 0; } catch (e) {}
    v.play().catch(() => {});
    requestAnimationFrame(() => tvComercial.classList.add('on'));
    mostraSelo('🎄 Boas Festas · Intervalo', 'intervalo', false);
  }
  function saiComercial() {           // comercial → painel (fade), ao voltar a operação
    if (!tvComAtivo) return;
    tvComAtivo = false;
    if (tvComercial) {
      tvComercial.classList.remove('on');
      const v = tvComercial.querySelector('video');
      setTimeout(() => { try { v.pause(); } catch (e) {} }, 600);
    }
    mostraSelo('● AO VIVO', 'aovivo', true);
  }
  // ----- cartela de transição entre DCs (nome do DC + tipo de operação) -----
  const TV_ICO = {aovivo: '📥', expedicao: '🚚'};
  function montaTransicao() {
    if (tvTransicao) return;
    tvTransicao = el('div', 'tv-transicao');
    const cartao = el('div', 'tv-transicao-cartao');
    cartao.append(el('div', 'tv-transicao-ico'), el('div', 'tv-transicao-dc'), el('div', 'tv-transicao-op'));
    tvTransicao.append(cartao); montaNeve(tvTransicao, 34); document.body.append(tvTransicao);
  }
  function mostraTransicao(sec, dc, aoCobrir) {
    montaTransicao();
    tvTransicao.querySelector('.tv-transicao-ico').textContent = TV_ICO[sec] || '📺';
    tvTransicao.querySelector('.tv-transicao-dc').textContent = dc || '';
    tvTransicao.querySelector('.tv-transicao-op').textContent = TV_NOME[sec] || '';
    requestAnimationFrame(() => tvTransicao.classList.add('on'));
    clearTimeout(tvTransicao._tSwap); clearTimeout(tvTransicao._tOut);
    tvTransicao._tSwap = setTimeout(() => { try { aoCobrir(); } catch (e) {} }, 850);    // troca o painel coberto (card ja 100%)
    tvTransicao._tOut = setTimeout(() => { tvTransicao.classList.remove('on'); }, 2400);  // segura e revela o novo DC
  }
  async function proximoTV() {
    await tvRefresh();
    if (!tvSlots.length) { entraComercial(); return; }  // nada em operação → comercial da empresa
    saiComercial();                                     // operação voltou → corta o comercial
    tvIdx = (tvIdx + 1) % tvSlots.length;
    const slot = tvSlots[tvIdx], chave = slot.sec + '|' + slot.dc;
    if (chave !== tvAtualKey && !semMovimento()) mostraTransicao(slot.sec, slot.dc, () => tvIrDC(slot.sec, slot.dc));
    else tvIrDC(slot.sec, slot.dc);
    tvAtualKey = chave;
  }
  function modoTV(ligar, mo) {
    if (ligar) {
      tvModo = mo || 'ambos';
      // garante que uma aba Ao Vivo/Expedição esteja aberta (a que combina com o modo)
      const abaAlvo = tvModo === 'expedicao' ? 'expedicao' : 'aovivo';
      if (!secAoVivo()) { const t = document.querySelector(`.pt-tab[data-tab="${abaAlvo}"]`); if (t) t.click(); }
      document.body.classList.add('modo-tv');
      const alvo = document.documentElement;
      if (alvo.requestFullscreen && !document.fullscreenElement) alvo.requestFullscreen().catch(() => {});
      tvAviso = el('div', 'tv-aviso'); document.body.append(tvAviso);
      const sair = el('button', 'tv-sair', '✕ Sair do Modo TV'); sair.type = 'button'; sair.addEventListener('click', () => modoTV(false));
      tvFalta = TV_SEG; tvComAtivo = false; tvAtualKey = '';
      const atualiza = () => {
        if (tvComAtivo) {  // em intervalo: barra discreta, mantendo o botão Sair acessível
          tvAviso.replaceChildren(el('span', 'tv-live', '⏸ Intervalo'), el('span', '', 'comercial · aguardando operação'), sair);
          return;
        }
        const s = secAoVivo(), nome = s ? (TV_NOME[s.id] || '') : '';
        const titulo = '📺 ' + (nome ? nome + (dcAtual() ? ' · ' + dcAtual() : '') : 'Modo TV');
        tvAviso.replaceChildren(el('span', 'tv-live', titulo), el('span', '', `próximo em ${tvFalta}s`), sair);
      };
      tvIdx = -1; setTimeout(() => { proximoTV().then(atualiza); }, 60);
      tvTopo(); setTimeout(tvTopo, 400); // começa no topo do painel
      atualiza();
      tvTimer = setInterval(() => {
        if (tvComAtivo) { tvCheck--; if (tvCheck <= 0) { tvCheck = 8; proximoTV(); } }  // comercial: espia a operação a cada ~8s
        else { tvFalta--; if (tvFalta <= 0) { tvFalta = TV_SEG; proximoTV(); } }
        atualiza();
      }, 1000);
    } else {
      document.body.classList.remove('modo-tv');
      clearInterval(tvTimer); tvTimer = null;
      tvComAtivo = false;
      if (tvComercial) { tvComercial.remove(); tvComercial = null; }
      if (tvSelo) { tvSelo.remove(); tvSelo = null; }
      if (tvTransicao) { tvTransicao.remove(); tvTransicao = null; } tvAtualKey = '';
      if (tvAviso) { tvAviso.remove(); tvAviso = null; }
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    }
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('modo-tv')) modoTV(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('modo-tv')) modoTV(false); });
  function botoesTV() {
    ['aovivo', 'expedicao'].forEach((id) => {
      const cab = document.querySelector(`#${id} .pt-sec-head`);
      if (!cab || cab.querySelector('.tv-wrap')) return;
      const wrap = el('div', 'tv-wrap');
      const b = el('button', 'tv-btn', '📺 Modo TV ▾'); b.type = 'button'; b.title = 'Tela cheia para a TV';
      const menu = el('div', 'tv-menu');
      const opc = (txt, mo, dica) => {
        const o = el('button', 'tv-menu-item', txt); o.type = 'button'; o.title = dica || '';
        o.addEventListener('click', (e) => { e.stopPropagation(); menu.classList.remove('aberto'); modoTV(true, mo); });
        return o;
      };
      menu.append(
        opc('📺 Ambos (Recebimento + Expedição)', 'ambos', 'Passa por Recebimento e Expedição, DC a DC, a cada 30 s'),
        opc('📥 Só Recebimento', 'recebimento', 'Só descarregamento e consolidação, DC a DC'),
        opc('🚚 Só Expedição', 'expedicao', 'Só carregamento, DC a DC'));
      b.addEventListener('click', (e) => { e.stopPropagation(); menu.classList.toggle('aberto'); });
      document.addEventListener('click', () => menu.classList.remove('aberto'));
      wrap.append(b, menu);
      cab.append(wrap);
    });
  }

  // ---------- carregamento animado (no lugar do "Carregando…") ----------
  const CARREGA = /^(Carregando…|加载中…|Carregando… \/ 加载中…)$/;
  function esqueletos(n) {
    const lista = n.querySelectorAll ? n.querySelectorAll('.pt-note, p') : [];
    lista.forEach((p) => { if (CARREGA.test(p.textContent.trim())) p.classList.add('esqueleto'); else p.classList.remove('esqueleto'); });
  }

  // ---------- confete no ranking (uma vez por sessão) ----------
  function confete() {
    if (semMovimento() || sessionStorage.getItem('portal_confete')) return;
    try { sessionStorage.setItem('portal_confete', '1'); } catch (e) { /* nada */ }
    const cv = el('canvas', 'confete'); raiz().append(cv);
    const ctx = cv.getContext('2d'), W = cv.width = innerWidth, H = cv.height = innerHeight;
    const cores = ['#FFC000', '#0033A0', '#1E4FD8', '#22c55e', '#ffffff', '#F2A900'];
    const P = Array.from({length: 160}, () => ({x: W / 2 + (Math.random() - .5) * 200, y: H * .35, vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4,
      r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: cores[Math.floor(Math.random() * cores.length)]}));
    let t = 0;
    const passo = () => {
      ctx.clearRect(0, 0, W, H); t++;
      P.forEach((p) => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - t / 160); ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore(); });
      if (t < 170) requestAnimationFrame(passo); else cv.remove();
    };
    requestAnimationFrame(passo);
  }

  // ---------- voltar ao topo ----------
  function botaoTopo() {
    const b = el('button', 'topo-btn', '↑'); b.type = 'button'; b.setAttribute('aria-label', 'Voltar ao topo');
    b.addEventListener('click', () => scrollTo({top: 0, behavior: 'smooth'}));
    raiz().append(b);
    const ve = () => b.classList.toggle('ve', scrollY > 600);
    addEventListener('scroll', ve, {passive: true}); ve();
  }

  // ---------- recolher/expandir a barra de abas (mais área de visualização) ----------
  function menuRecolher() {
    if (document.querySelector('.menu-toggle')) return;
    const abre = el('button', 'menu-toggle', '☰'); abre.type = 'button'; abre.title = 'Mostrar as abas'; abre.setAttribute('aria-label', 'Mostrar as abas');
    abre.addEventListener('click', () => { document.body.classList.remove('menu-escondido'); guarda('portal_menu', '1'); });
    raiz().append(abre);
    const nav = document.querySelector('.pt-tabs');
    const rec = el('button', 'menu-recolhe', '« Recolher abas'); rec.type = 'button'; rec.title = 'Esconder as abas para ampliar a visualização'; rec.setAttribute('aria-label', 'Recolher as abas');
    rec.addEventListener('click', () => { document.body.classList.add('menu-escondido'); guarda('portal_menu', '0'); });
    if (nav) nav.before(rec); else raiz().prepend(rec);
    if (le('portal_menu') === '0') document.body.classList.add('menu-escondido');
  }

  // ---------- apresentação do site (o que é cada aba) ----------
  const GUIA = [
    ['visao', '📊 Visão geral', 'Status de todos os indicadores por DC, num quadro só.'],
    ['ranking', '🏆 Ranking', 'Pontuação e disputa entre os DCs.'],
    ['aovivo', '🔴 Ao vivo · Recebimento', 'Descarregamento e consolidação em tempo real.'],
    ['expedicao', '🔴 Ao vivo · Expedição', 'Carregamento das rotas em tempo real.'],
    ['offloading', '📦 OffLoading', 'Recebido x consolidado por DC.'],
    ['noscan', '🔎 No Scan', 'Pedidos recebidos na DS sem registro no DC.'],
    ['notracking', '📡 No Tracking', 'Pacotes sem rastreio.'],
    ['erro', '⚠️ Erro de Triagem', 'Pacotes triados para o lugar errado.'],
    ['eficiencia', '💪 Eficiência HC', 'Produtividade por pessoa.'],
    ['pontualidade', '⏱️ Pontualidade', '% no prazo e backlog em piso.'],
    ['lost', '❌ Lost', 'Pacotes extraviados.'],
    ['sacas', '🧺 Controle de Sacas', 'Sacas enviadas x devolvidas por DC/DS.'],
  ];
  function apresentacao(forcar) {
    if (!forcar && le('portal_guia') === '1') return;
    if (document.querySelector('.guia-over')) return;
    const over = el('div', 'guia-over');
    const card = el('div', 'guia-card');
    const x = el('button', 'guia-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Fechar');
    card.append(x, el('h3', 'guia-tit', 'Portal de Indicadores — Nordeste II'), el('p', 'guia-sub', 'Um tour rápido: o que você encontra em cada aba.'));
    const lista = el('div', 'guia-lista');
    const fechar = () => { over.remove(); guarda('portal_guia', '1'); };
    GUIA.forEach(([id, t, d]) => {
      const it = el('button', 'guia-item'); it.type = 'button';
      it.append(el('b', '', t), el('span', '', d));
      it.addEventListener('click', () => { fechar(); const tb = document.querySelector(`.pt-tab[data-tab="${id}"]`); if (tb) tb.click(); });
      lista.append(it);
    });
    const rod = el('div', 'guia-rod');
    const ok = el('button', 'guia-ok', 'Começar'); ok.type = 'button'; ok.addEventListener('click', fechar);
    rod.append(el('span', 'guia-dica', 'Dica: use o ☰ para recolher as abas e ampliar a tela.'), ok);
    card.append(lista, rod);
    over.append(card); raiz().append(over);
    x.addEventListener('click', fechar);
    over.addEventListener('click', (e) => { if (e.target === over) fechar(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { fechar(); document.removeEventListener('keydown', esc); } });
  }

  // ---------- liga tudo ----------
  let ultimaAba = null;
  function aoMudarAba() {
    const s = [...document.querySelectorAll('.pt-sec')].find((x) => !x.hidden);
    if (!s || s === ultimaAba) return;
    ultimaAba = s;
    if (s.id === 'ranking') setTimeout(confete, 700);
    if (!['aovivo', 'expedicao'].includes(s.id) && document.body.classList.contains('modo-tv')) modoTV(false);
  }
  // ----- tema natalino do site (sutil, so em dezembro ate 6/jan; some sozinho) -----
  function temaNatal() {
    const d = new Date(), m = d.getMonth();
    if (!(m === 11 && d.getDate() <= 26)) return;
    document.body.classList.add('natal');
    if (!document.querySelector('.natal-fita')) document.body.append(el('div', 'natal-fita'));
    const reg = document.querySelector('.pt-reg');
    if (reg && !reg.querySelector('.natal-arvore')) reg.append(el('span', 'natal-arvore', '🎄'));
    if (semMovimento() || document.querySelector('.neve-site')) return;
    const neve = el('div', 'neve-site'), flocos = ['❄', '❅', '•', '✦'];
    for (let i = 0; i < 26; i++) {
      const f = el('span', 'floco-site', flocos[i % 4]);
      f.style.left = (Math.random() * 100) + '%';
      f.style.fontSize = (Math.random() * 12 + 7).toFixed(0) + 'px';
      f.style.animationDuration = (Math.random() * 8 + 9).toFixed(1) + 's';
      f.style.animationDelay = (-Math.random() * 14).toFixed(1) + 's';
      f.style.opacity = (Math.random() * 0.35 + 0.25).toFixed(2);
      neve.append(f);
    }
    document.body.append(neve);
    montaTreno();
    setTimeout(() => { voaTreno(); setInterval(voaTreno, 30000); }, 12000);
    montaRappel(); montaEspia();
    setTimeout(() => { noelAparece(); setInterval(noelAparece, 40000); }, 10000);
  }
  function montaTreno() {
    if (document.querySelector('.treno')) return;
    const t = el('div', 'treno');
    t.innerHTML = `<svg viewBox="0 0 200 100" width="188" height="94" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M70 52 Q95 50 115 54 Q135 50 158 54" stroke="#caa14a" stroke-width="2" fill="none" opacity=".8"/><g fill="#8a5a2b" stroke-linecap="round"><ellipse cx="118" cy="58" rx="13" ry="6.5"/><path d="M110 63 v10 M126 63 v10 M114 63 v9 M122 63 v9" stroke="#6b4420" stroke-width="2.4"/><path d="M129 54 q6 -2 8 -10" stroke="#8a5a2b" stroke-width="4.5" fill="none"/><circle cx="139" cy="42" r="4.6"/><path d="M139 38 l-4 -8 M139 38 l4 -8 M136 32 l-4 -3 M142 32 l4 -3" stroke="#6b4420" stroke-width="2" fill="none"/></g><g fill="#8a5a2b" stroke-linecap="round"><ellipse cx="156" cy="58" rx="13" ry="6.5"/><path d="M148 63 v10 M164 63 v10 M152 63 v9 M160 63 v9" stroke="#6b4420" stroke-width="2.4"/><path d="M167 54 q6 -2 8 -10" stroke="#8a5a2b" stroke-width="4.5" fill="none"/><circle cx="177" cy="42" r="4.6"/><path d="M177 38 l-4 -8 M177 38 l4 -8 M174 32 l-4 -3 M180 32 l4 -3" stroke="#6b4420" stroke-width="2" fill="none"/><circle cx="180" cy="43" r="1.8" fill="#ff4d4d"/></g><path d="M18 70 q-3 6 5 6 l46 0 q12 0 16 -6" stroke="#FFC000" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M24 66 q-6 0 -6 -8 l0 -7 q0 -5 6 -5 l34 0 q11 0 15 10 l3 8 q1 5 -4 5 z" fill="#0033A0"/><rect x="24" y="44" width="36" height="5" rx="2.5" fill="#FFC000"/><text x="44" y="63.5" font-family="Arial,Helvetica,sans-serif" font-size="8.5" font-weight="800" fill="#FFC000" text-anchor="middle" letter-spacing="-.2">iMile</text><rect x="27" y="36" width="15" height="14" rx="1.5" fill="#c89b63"/><rect x="33.5" y="36" width="2.4" height="14" fill="#FFC000"/><rect x="27" y="41.5" width="15" height="2.4" fill="#FFC000"/><rect x="28.6" y="45.4" width="7.4" height="3.6" rx="0.6" fill="#fff"/><rect x="29.4" y="46.3" width="4.2" height="0.8" fill="#0033A0"/><rect x="30" y="27" width="11" height="9" rx="1.5" fill="#b8884f"/><rect x="34.5" y="27" width="2" height="9" fill="#FFC000"/><rect x="30" y="30.5" width="11" height="2" fill="#FFC000"/><circle cx="55" cy="43" r="8" fill="#c62828"/><circle cx="57" cy="34" r="4.6" fill="#ffd9b3"/><path d="M52 35 q5 7 10 0 q-2 6 -5 6 q-3 0 -5 -6z" fill="#fff"/><path d="M51 31 q6 -9 12 0 z" fill="#c62828"/><path d="M50 31 h13" stroke="#fff" stroke-width="2.5"/><circle cx="63" cy="25" r="2.3" fill="#fff"/><path d="M62 42 q8 -2 10 -10" stroke="#c62828" stroke-width="4.3" fill="none" stroke-linecap="round"/><circle cx="72" cy="30" r="2.6" fill="#fff"/><g fill="#FFE08A"><circle cx="12" cy="40" r="1.7"/><circle cx="7" cy="48" r="1.2"/><circle cx="15" cy="54" r="1"/></g></svg>`;
    document.body.append(t);
  }
  function voaTreno() {
    if (semMovimento()) return;
    const t = document.querySelector('.treno'); if (!t) return;
    const vars = ['voa-r', 'voa-l', 'voa-dd', 'voa-du', 'voa-ld', 'voa-lu'];
    const v = vars[Math.floor(Math.random() * vars.length)];
    const flip = (v === 'voa-l' || v === 'voa-ld' || v === 'voa-lu');
    const horiz = (v === 'voa-r' || v === 'voa-l');
    t.style.top = horiz ? (6 + Math.random() * 16).toFixed(0) + '%' : '0';
    t.className = 'treno' + (flip ? ' flip' : '');
    void t.offsetWidth;
    t.classList.add(v);
  }
  function montaRappel() {
    if (document.querySelector('.rappel')) return;
    const r = el('div', 'rappel');
    r.innerHTML = `<div class="corda"></div><svg class="noel-rap" viewBox="0 0 80 100" width="76" height="95" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><line x1="40" y1="0" x2="40" y2="20" stroke="#d8b96a" stroke-width="2"/><path d="M40 20 q-2 7 -8 11" stroke="#c62828" stroke-width="6" stroke-linecap="round" fill="none"/><ellipse cx="34" cy="50" rx="13" ry="16" fill="#c62828"/><rect x="21" y="52" width="26" height="5" fill="#3a3a3a"/><rect x="31" y="52" width="6" height="5" fill="#FFC000"/><circle cx="34" cy="32" r="8" fill="#ffd9b3"/><path d="M26 33 q8 12 16 0 q-3 10 -8 10 q-5 0 -8 -10z" fill="#fff"/><path d="M24 30 q10 -15 20 0 z" fill="#c62828"/><rect x="23" y="28" width="22" height="4" rx="2" fill="#fff"/><circle cx="45" cy="17" r="3.4" fill="#fff"/><path d="M28 64 q-3 12 -1 22" stroke="#c62828" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M40 64 q3 12 1 22" stroke="#c62828" stroke-width="7" stroke-linecap="round" fill="none"/><ellipse cx="26" cy="90" rx="5" ry="3" fill="#2a2a2a"/><ellipse cx="42" cy="90" rx="5" ry="3" fill="#2a2a2a"/><path d="M44 46 q10 3 11 12" stroke="#c62828" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="55" cy="59" r="2.6" fill="#fff"/></svg><div class="placa"><span class="placa-top">🎄 Feliz Natal</span><span class="placa-sub">iMile deseja a voce</span></div>`;
    document.body.append(r);
  }
  function montaEspia() {
    if (document.querySelector('.espia')) return;
    const r = document.querySelector('.rappel');
    const e = el('div', 'espia');
    if (r) e.innerHTML = r.innerHTML;   // reaproveita o mesmo Papai Noel + placa
    document.body.append(e);
  }
  let noelN = 0;
  function noelAparece() {
    if (semMovimento()) return;
    noelN++;
    if (noelN % 2 === 1) {              // ímpar: rapel descendo do topo (cantos alternados)
      const r = document.querySelector('.rappel'); if (!r) return;
      const dir = r.dataset.lado === 'e' ? 'd' : 'e';
      r.dataset.lado = dir;
      if (dir === 'e') { r.style.left = '4%'; r.style.right = 'auto'; }
      else { r.style.right = '4%'; r.style.left = 'auto'; }
      r.classList.remove('vai'); void r.offsetWidth; r.classList.add('vai');
    } else {                           // par: espiada pela lateral (lados alternados)
      const e = document.querySelector('.espia'); if (!e) return;
      const dir = e.dataset.lado === 'e' ? 'd' : 'e';
      e.dataset.lado = dir;
      e.className = 'espia ' + (dir === 'e' ? 'lado-e' : 'lado-d');
      void e.offsetWidth; e.classList.add('vai');
    }
  }
  // ----- tema Ano Novo (27/12 ate 05/01; some sozinho) -----
  function temaAnoNovo() {
    const d = new Date(), m = d.getMonth(), dia = d.getDate();
    if (!((m === 11 && dia >= 27) || (m === 0 && dia <= 5))) return;
    document.body.classList.add('anonovo');
    if (!document.querySelector('.an-fita')) document.body.append(el('div', 'an-fita'));
    const reg = document.querySelector('.pt-reg');
    if (reg && !reg.querySelector('.an-tag')) reg.append(el('span', 'an-tag', '✨ 2027'));
    if (semMovimento()) return;
    if (!document.querySelector('.an-confete')) {
      const cf = el('div', 'an-confete'), ch = ['✦', '•', '✧', '★', '·'];
      for (let i = 0; i < 28; i++) {
        const f = el('span', 'an-floco', ch[i % ch.length]);
        f.style.left = (Math.random() * 100) + '%';
        f.style.fontSize = (Math.random() * 12 + 7).toFixed(0) + 'px';
        f.style.animationDuration = (Math.random() * 8 + 9).toFixed(1) + 's';
        f.style.animationDelay = (-Math.random() * 14).toFixed(1) + 's';
        f.style.opacity = (Math.random() * 0.4 + 0.3).toFixed(2);
        cf.append(f);
      }
      document.body.append(cf);
    }
    setInterval(soltaFogo, 5500);
    if (!document.querySelector('.an-faixa')) {
      const fx = el('div', 'an-faixa');
      fx.innerHTML = `<span class="an-faixa-top">🎉 Feliz Ano Novo 2027</span><span class="an-faixa-sub">iMile · Nordeste II</span>`;
      document.body.append(fx);
    }
    setTimeout(() => { apareceFaixaAN(); setInterval(apareceFaixaAN, 40000); }, 8000);
  }
  function soltaFogo() {
    if (semMovimento()) return;
    const n = 12, cores = ['#FFD966', '#FFC000', '#ffffff', '#9ec5ff'];
    const b = el('div', 'fogo');
    b.style.left = (10 + Math.random() * 78) + '%';
    b.style.top = (8 + Math.random() * 36) + '%';
    for (let i = 0; i < n; i++) {
      const sp = el('span', 'fx'), ang = (360 / n) * i + Math.random() * 12, dist = 26 + Math.random() * 24;
      sp.style.setProperty('--dx', (Math.cos(ang * Math.PI / 180) * dist).toFixed(1) + 'px');
      sp.style.setProperty('--dy', (Math.sin(ang * Math.PI / 180) * dist).toFixed(1) + 'px');
      sp.style.background = cores[i % cores.length];
      sp.style.animationDelay = (Math.random() * 0.06).toFixed(3) + 's';
      b.append(sp);
    }
    document.body.append(b);
    setTimeout(() => b.remove(), 1300);
  }
  function apareceFaixaAN() {
    const f = document.querySelector('.an-faixa'); if (!f) return;
    f.classList.remove('vai'); void f.offsetWidth; f.classList.add('vai');
  }
  function iniciar() {
    aplicarTema(tema);
    const pe = document.querySelector('.pt-side-foot');
    if (pe) pe.before(seletorTema());
    // botão de busca no menu
    const marca = document.querySelector('.pt-brandbox');
    if (marca && !document.querySelector('.kp-abre')) {
      const b = el('button', 'kp-abre'); b.type = 'button'; b.append(el('span', '', '🔍 Buscar'), el('kbd', '', 'Ctrl K'));
      b.addEventListener('click', abrirPaleta); marca.after(b);
    }
    // botão de guia/apresentação no menu
    if (marca && !document.querySelector('.guia-abre')) {
      const g = el('button', 'guia-abre'); g.type = 'button'; g.append(el('span', '', '❔ Guia do portal'));
      g.addEventListener('click', () => apresentacao(true)); marca.after(g);
    }
    saudacao(); botoesTV(); botaoTopo(); menuRecolher(); esqueletos(document.body);
    temaNatal();
    temaAnoNovo();
    setTimeout(() => apresentacao(false), 600);
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'attributes') { aoMudarAba(); continue; }
        m.addedNodes.forEach((n) => { if (n.nodeType === 1) esqueletos(n); else if (n.nodeType === 3 && n.parentElement) esqueletos(n.parentElement.parentElement || n.parentElement); });
      }
    }).observe(document.querySelector('.pt-main') || document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden']});
    setTimeout(aoMudarAba, 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
