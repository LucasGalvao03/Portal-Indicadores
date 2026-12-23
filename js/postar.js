/* Postar no grupo do Lark: botão (só admin) em cada aba → tira o print e envia pela função portal.
   Depende de html2canvas (carregado no index antes deste arquivo) e de window.portalApi. */
(() => {
  const el = (t, c, x) => PT.el(t, c, x);
  const SITE = 'https://lucasgalvao03.github.io/Portal-Indicadores/';
  const NOME = {
    visao: 'Visão Geral — Indicadores',
    ranking: 'Ranking dos DCs',
    semanal: 'Resumo Semanal de Indicadores',
    aovivo: 'Ao vivo — Recebimento',
    expedicao: 'Ao vivo — Expedição',
    offloading: 'Taxa de Consolidação',
    noscan: 'No Scan',
    notracking: 'No Tracking',
    erro: 'Erro de Triagem',
    eficiencia: 'Eficiência HC',
    pontualidade: 'Pontualidade de Transferência',
    lost: 'Lost / Extravio',
    sacas: 'Controle de Sacas',
  };
  const hoje = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
  const brData = (iso) => iso.split('-').reverse().join('/');
  // data do RELATÓRIO (não a de hoje): dias marcados no "vários dias"/Datas,
  // senão o seletor "Dia" (valor ISO), senão a maior data das abas De/Até.
  function dataRelatorio(sec) {
    const chips = [...sec.querySelectorAll('.per-chip input[type=checkbox]:checked')]
      .map((c) => (c.closest('.per-chip')?.querySelector('span')?.textContent || '').trim())
      .filter((t) => /^\d{2}\/\d{2}\/\d{4}$/.test(t));
    if (chips.length) {
      const ord = chips.map((t) => { const [d, m, y] = t.split('/'); return {t, k: y + m + d}; }).sort((a, b) => (a.k < b.k ? -1 : 1));
      if (chips.length === 1) return ord[0].t;
      const curto = (s) => s.split('/').slice(0, 2).join('/'); // DD/MM, sem o ano
      return `${curto(ord[0].t)} a ${curto(ord[ord.length - 1].t)} (${chips.length} dias)`;
    }
    for (const s of sec.querySelectorAll('select')) if (/^\d{4}-\d{2}-\d{2}$/.test(s.value)) return brData(s.value);
    const ds = [...sec.querySelectorAll('input[type=date]')].map((i) => i.value).filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)).sort();
    return ds.length ? brData(ds[ds.length - 1]) : hoje();
  }
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  // abas que postam MAIS DE UM print (o bot troca a visão sozinho antes de cada captura, pelo texto do botão)
  const VISTAS = {
    offloading: ['Visão diária', 'Pacotes por hora'],
    pontualidade: ['Por DC', 'Rotas e DS'],
    erro: ['Erros do dia', 'Tendência'],
  };
  // ajustes extras depois de trocar a visão, antes do print (ex.: pôr o filtro de DC em "Todos")
  async function prepararVista(aba, s, sec) {
    if (aba === 'pontualidade' && s === 'Rotas e DS') {
      const sel = [...sec.querySelectorAll('select.dash-select')].find((x) => [...x.options].some((o) => o.value === 'Todos'));
      if (sel && sel.value !== 'Todos') { sel.value = 'Todos'; sel.dispatchEvent(new Event('change', {bubbles: true})); await espera(700); }
    }
  }

  // ---- destino: grupos do Lark onde o bot está (lista + modal de escolha) — reaproveitado pelo Aviso ----
  let _grupos = null;
  async function carregarGrupos() {
    if (_grupos) return _grupos;
    try { const r = await window.portalApi('grupos', {metodo: 'GET'}); _grupos = (r && r.grupos) || []; } catch (e) { _grupos = []; }
    return _grupos;
  }
  const leDestino = () => { try { return JSON.parse(localStorage.getItem('portal_destino') || '[]'); } catch (e) { return []; } };
  const gravaDestino = (ids) => { try { localStorage.setItem('portal_destino', JSON.stringify(ids)); } catch (e) { /* nada */ } };
  // modal de escolha de grupos; resolve com [chat_id,...] escolhidos, ou null se cancelar
  function escolherGrupos(titulo, rotuloOk) {
    return new Promise((resolve) => {
      carregarGrupos().then((grupos) => {
        if (!grupos.length) { resolve([]); return; } // bot sem grupos: deixa o servidor usar o padrão
        const over = el('div', 'grp-over'), box = el('div', 'grp-box');
        box.append(el('h3', 'grp-h', titulo || 'Enviar para quais grupos?'));
        const lista = el('div', 'grp-lista');
        const salvos = leDestino(), pre = salvos.length ? salvos : [grupos[0].chat_id];
        grupos.forEach((g) => {
          const lab = el('label', 'grp-item'), cb = el('input');
          cb.type = 'checkbox'; cb.value = g.chat_id; cb.checked = pre.includes(g.chat_id);
          lab.append(cb, el('span', '', g.nome || g.chat_id)); lista.append(lab);
        });
        box.append(lista);
        const acoes = el('div', 'grp-acoes');
        const bC = el('button', 'grp-bt', 'Cancelar'); bC.type = 'button';
        const bOk = el('button', 'grp-bt grp-ok', rotuloOk || 'Enviar'); bOk.type = 'button';
        acoes.append(bC, bOk); box.append(acoes);
        const fecha = (v) => { over.remove(); resolve(v); };
        bC.addEventListener('click', () => fecha(null));
        over.addEventListener('click', (e) => { if (e.target === over) fecha(null); });
        bOk.addEventListener('click', () => {
          const ids = [...lista.querySelectorAll('input:checked')].map((c) => c.value);
          if (!ids.length) { bOk.textContent = 'Escolha ao menos 1'; return; }
          gravaDestino(ids); fecha(ids);
        });
        over.append(box); document.body.append(over);
      });
    });
  }
  window.PORTAL_DESTINO = {grupos: carregarGrupos, escolher: escolherGrupos, leSalvos: leDestino};

  async function capturar(sec) {
    const fundo = getComputedStyle(document.body).backgroundColor || '#0b1020';
    // não entram no print: botões/chat do site e TODOS os enfeites sazonais (natal, ano novo, neve, etc.)
    const ignorar = ['postar-btn', 'rs-pdf-btn', 'tv-btn', 'tv-wrap', 'chat-btn', 'chat-painel', 'tt-pilha',
      'natal-fita', 'natal-arvore', 'neve-site', 'treno', 'rappel', 'espia',
      'an-fita', 'an-tag', 'an-confete', 'an-floco', 'confete', 'fogo', 'an-faixa'];
    const fora = (n) => !(n.classList && ignorar.some((c) => n.classList.contains(c)));
    const rp = Math.min(1.8, (window.devicePixelRatio || 1) + 0.3);
    // margem temporária só pra não cortar a borda dos cards; sem forçar largura (pra não mudar o que está na tela)
    sec.classList.add('pt-capturando');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      return await htmlToImage.toJpeg(sec, {quality: 0.95, backgroundColor: fundo, pixelRatio: rp, filter: fora, cacheBust: true});
    } finally {
      sec.classList.remove('pt-capturando');
    }
  }

  // base AO VIVO: aciona o botão "Baixar base" da aba e captura o arquivo (sem baixar de verdade) — sempre o dado atual
  async function baseViva(sec) {
    const bt = [...sec.querySelectorAll('button')].find((b) => /baixar base/i.test(b.textContent || ''));
    if (!bt || bt.disabled) return null;
    let cap = null;
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download) cap = {href: this.href, nome: this.download}; else orig.call(this); };
    try { bt.click(); } finally { HTMLAnchorElement.prototype.click = orig; }
    if (!cap) return null;
    try {
      const blob = await (await fetch(cap.href)).blob();
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
      return {nome: cap.nome, b64};
    } catch (e) { console.warn('base viva:', e); return null; }
  }

  async function postar(aba, btn) {
    const sec = document.getElementById(aba); if (!sec) return;
    const grupos = await escolherGrupos(`Postar "${NOME[aba] || aba}" em:`, '📣 Postar');
    if (grupos === null) return; // cancelou a escolha de grupos
    const txt0 = btn.textContent; btn.disabled = true;
    try {
      const nome = NOME[aba] || aba;
      const data = dataRelatorio(sec); // data do relatório
      const gancho = (window.PORTAL_POSTAR || {})[aba]; // abas com gancho próprio (ex.: ranking → captura só o pódio)
      const segs = VISTAS[aba] || [null]; // uma ou mais visões
      // guarda a vista ativa pra voltar depois (quando há mais de uma .pt-seg, mira só o botão da lista de vistas)
      const vistaAtual = segs[0]
        ? [...sec.querySelectorAll('.pt-seg button')].find((x) => segs.includes(x.textContent.trim()) && x.getAttribute('aria-pressed') === 'true')
        : sec.querySelector('.pt-seg button[aria-pressed="true"]');
      const imagens = [];
      for (let i = 0; i < segs.length; i++) {
        btn.textContent = segs.length > 1 ? `📸 Print ${i + 1}/${segs.length}…` : '📸 Capturando…';
        const s = segs[i];
        if (s) {
          const b2 = [...sec.querySelectorAll('.pt-seg button')].find((x) => x.textContent.trim() === s);
          if (b2 && b2.getAttribute('aria-pressed') !== 'true') { b2.click(); await espera(700); } // deixa renderizar os gráficos
          await prepararVista(aba, s, sec); // ajustes pós-troca (ex.: filtro DC = Todos na Pontualidade)
        }
        const alvo = (gancho && gancho.alvo && gancho.alvo(sec)) || sec; // ranking: só o pódio; demais abas: a seção inteira
        imagens.push(await capturar(alvo));
      }
      if (vistaAtual && vistaAtual.getAttribute('aria-pressed') !== 'true') vistaAtual.click(); // volta pra visão que estava
      if (gancho && gancho.anexos) btn.textContent = '📄 Gerando PDFs…';
      const anexos = gancho && gancho.anexos ? await gancho.anexos(imagens) : null; // arquivos extras (ex.: PDF Mini bilíngue); recebe os prints capturados
      const querBase = !!(gancho && gancho.comBase); // indicador que anexa a base JUNTO com o PDF (ex.: No Scan)
      const arquivo = ((anexos && !querBase) || (gancho && gancho.ranking)) ? null : await baseViva(sec); // base atual (null se não tiver "Baixar base", ou ranking que é só imagem)
      btn.textContent = '📤 Enviando…';
      await window.portalApi('postar', {metodo: 'POST', corpo: {
        aba, titulo: gancho && gancho.titulo ? gancho.titulo() : `${nome} · ${data}`, link: SITE + '#' + aba,
        resumo: gancho && gancho.resumo ? gancho.resumo() : [`**${nome}**`, `📅 ${data}`, 'Detalhes e base no portal 👇'],
        imagens, arquivo: arquivo ? {nome: arquivo.nome, b64: arquivo.b64} : null,
        arquivos: anexos ? anexos.map((f) => ({nome: f.nome, b64: f.b64})) : undefined,
        ranking: gancho && gancho.ranking ? gancho.ranking() : undefined, // dados do ranking: o texto (com @menções reais) é montado no servidor
        textoDepois: gancho && gancho.textoDepois ? true : undefined, // texto DEPOIS dos prints (ex.: resumo por DC do OffLoading)
        grupos: grupos.length ? grupos : undefined, // grupos escolhidos (vazio = grupo padrão do servidor)
      }});
      btn.textContent = '✅ Postado!';
      setTimeout(() => { btn.textContent = txt0; btn.disabled = false; }, 2600);
    } catch (e) {
      console.error('postar:', e); btn.textContent = '⚠ Erro — ver console';
      setTimeout(() => { btn.textContent = txt0; btn.disabled = false; }, 3200);
    }
  }

  async function iniciar() {
    try { await window.portalApi('admin', {metodo: 'GET'}); } catch (e) { return; } // só admin
    if (typeof htmlToImage === 'undefined' || typeof htmlToImage.toJpeg !== 'function') { console.warn('html-to-image não carregou — botão de postar desativado.'); return; }
    Object.keys(NOME).forEach((aba) => {
      const cab = document.querySelector(`#${aba} .pt-sec-head`);
      if (!cab || cab.querySelector('.postar-btn')) return;
      const b = el('button', 'postar-btn', '📣 Postar no grupo'); b.type = 'button';
      b.title = 'Tira um print desta aba e posta no grupo do Lark';
      b.addEventListener('click', () => postar(aba, b));
      cab.append(b);
    });
  }
  if (document.readyState === 'complete') setTimeout(iniciar, 400);
  else window.addEventListener('load', () => setTimeout(iniciar, 400));
})();
