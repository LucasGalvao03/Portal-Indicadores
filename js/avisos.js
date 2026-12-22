/* Enviar aviso pelo bot do Lark: caixa (só admin) → digita/cola o texto, escolhe grupo(s), marca gente (@) e dispara.
   Reaproveita window.PORTAL_DESTINO (lista de grupos) do postar.js.
   @menções: os botões inserem tokens legíveis @[Todos] / @[Nome]; o servidor converte pra marcação real do Lark por grupo. */
(async () => {
  const el = (t, c, x) => PT.el(t, c, x);
  try { await window.portalApi('admin', {metodo: 'GET'}); } catch (e) { return; } // só o admin
  const foot = document.querySelector('.pt-side-foot') || document.querySelector('.pt') || document.body;
  const DEST = window.PORTAL_DESTINO || {grupos: async () => [], leSalvos: () => []};

  // insere texto na posição do cursor do textarea (com espaços de folga)
  function inserir(ta, txt) {
    const i = ta.selectionStart == null ? ta.value.length : ta.selectionStart;
    const f = ta.selectionEnd == null ? ta.value.length : ta.selectionEnd;
    const antes = ta.value.slice(0, i), depois = ta.value.slice(f);
    const esq = antes && !/\s$/.test(antes) ? ' ' : '';
    const meio = esq + txt + (depois && !/^\s/.test(depois) ? ' ' : '');
    ta.value = antes + meio + depois;
    const pos = (antes + meio).length;
    ta.focus(); ta.setSelectionRange(pos, pos);
  }

  let aberto = null;
  function abrir() {
    if (aberto) { aberto.remove(); aberto = null; return; }
    const over = el('div', 'avs-over'), box = el('div', 'avs-box');
    box.append(el('h3', 'avs-h', '📢 Enviar aviso pro grupo'));
    const ta = el('textarea', 'avs-txt'); ta.placeholder = 'Digite ou cole o aviso aqui…'; ta.rows = 7;
    box.append(ta);

    // grupos marcados agora (lê os checkboxes da lista)
    function gruposMarcados() { return [...box.querySelectorAll('.avs-grupos input:checked')].map((c) => c.value); }

    // ---- marcar pessoas (@) ----
    const atRow = el('div', 'avs-at-row');
    atRow.append(el('span', 'avs-at-lb', 'Marcar:'));
    const bTodos = el('button', 'avs-at', '@ Todos'); bTodos.type = 'button'; bTodos.title = 'Marca o grupo inteiro (@todos)';
    const bPess = el('button', 'avs-at', '@ Pessoa ▾'); bPess.type = 'button'; bPess.title = 'Marcar alguém específico do grupo';
    const atMsg = el('span', 'avs-at-msg', '');
    atRow.append(bTodos, bPess, atMsg);
    box.append(atRow);
    function avisoAt(t) { atMsg.textContent = t; setTimeout(() => { if (atMsg.textContent === t) atMsg.textContent = ''; }, 2600); }
    bTodos.addEventListener('click', () => inserir(ta, '@[Todos]'));

    let pp = null;
    const fechaPP = () => { if (pp) { pp.remove(); pp = null; } };
    bPess.addEventListener('click', async () => {
      if (pp) { fechaPP(); return; }
      const ids = gruposMarcados();
      if (!ids.length) { avisoAt('Escolha o grupo ali embaixo primeiro.'); return; }
      pp = el('div', 'avs-pp'); pp.textContent = 'Carregando membros…'; atRow.append(pp);
      try {
        const r = await window.portalApi('membros', {metodo: 'POST', corpo: {grupos: ids}});
        const pessoas = (r && r.pessoas) || [];
        pp.replaceChildren();
        if (!pessoas.length) { pp.append(el('div', 'avs-pp-vazio', 'Não consegui ler os membros desse grupo. Use @ Todos.')); return; }
        const busca = el('input', 'avs-pp-busca'); busca.placeholder = 'Buscar nome…'; busca.type = 'text';
        const ul = el('div', 'avs-pp-lista');
        pp.append(busca, ul);
        const pinta = (filtro) => {
          ul.replaceChildren();
          const achou = pessoas.filter((p) => !filtro || p.nome.toLowerCase().includes(filtro));
          if (!achou.length) { ul.append(el('div', 'avs-pp-vazio', 'Ninguém com esse nome.')); return; }
          achou.slice(0, 60).forEach((p) => {
            const it = el('button', 'avs-pp-it', p.nome); it.type = 'button';
            it.addEventListener('click', () => { inserir(ta, '@[' + p.nome + ']'); fechaPP(); });
            ul.append(it);
          });
        };
        pinta('');
        busca.addEventListener('input', () => pinta(busca.value.trim().toLowerCase()));
        busca.focus();
      } catch (e) { console.error('membros:', e); pp.replaceChildren(el('div', 'avs-pp-vazio', 'Erro ao ler membros — ver console. Use @ Todos.')); }
    });

    // ---- IA: corrige e estrutura o texto (com desfazer) ----
    const iaRow = el('div', 'avs-ia-row');
    const bIA = el('button', 'avs-ia', '✨ Melhorar texto'); bIA.type = 'button';
    bIA.title = 'A IA corrige os erros e organiza o aviso (mantém as marcações @); você confere antes de enviar';
    const bUndo = el('button', 'avs-ia avs-undo', '↩ Desfazer'); bUndo.type = 'button'; bUndo.style.display = 'none';
    const iaMsg = el('span', 'avs-ia-msg', '');
    iaRow.append(bIA, bUndo, iaMsg); box.append(iaRow);
    let original = null;
    bIA.addEventListener('click', async () => {
      const texto = ta.value.trim();
      if (!texto) { iaMsg.textContent = 'Escreva algo primeiro.'; ta.focus(); return; }
      bIA.disabled = true; iaMsg.textContent = 'Melhorando…';
      try {
        const r = await window.portalApi('polir', {metodo: 'POST', corpo: {texto}});
        if (r && r.texto) { original = ta.value; ta.value = r.texto; bUndo.style.display = ''; iaMsg.textContent = '✅ Revisado — confira antes de enviar'; }
        else iaMsg.textContent = 'A IA não respondeu.';
      } catch (e) { console.error('polir:', e); iaMsg.textContent = '⚠ Erro na IA — ver console.'; }
      finally { bIA.disabled = false; }
    });
    bUndo.addEventListener('click', () => { if (original != null) { ta.value = original; bUndo.style.display = 'none'; iaMsg.textContent = ''; ta.focus(); } });

    box.append(el('div', 'avs-sub', 'Enviar para:'));
    const lista = el('div', 'avs-grupos'); lista.textContent = 'Carregando grupos…';
    box.append(lista);
    const acoes = el('div', 'avs-acoes');
    const msg = el('span', 'avs-msg', '');
    const bC = el('button', 'avs-bt', 'Fechar'); bC.type = 'button';
    const bEnv = el('button', 'avs-bt avs-ok', '📢 Enviar'); bEnv.type = 'button';
    acoes.append(msg, bC, bEnv); box.append(acoes);
    const fecha = () => { over.remove(); aberto = null; };
    bC.addEventListener('click', fecha);
    over.addEventListener('click', (e) => { if (e.target === over) fecha(); });
    DEST.grupos().then((grupos) => {
      lista.replaceChildren();
      if (!grupos.length) { lista.textContent = 'O bot não está em nenhum grupo.'; return; }
      const salvos = DEST.leSalvos(), pre = salvos.length ? salvos : [grupos[0].chat_id];
      grupos.forEach((g) => {
        const lab = el('label', 'avs-g'), cb = el('input');
        cb.type = 'checkbox'; cb.value = g.chat_id; cb.checked = pre.includes(g.chat_id);
        cb.addEventListener('change', fechaPP); // mudou o grupo: fecha a lista de pessoas (ela depende do grupo)
        lab.append(cb, el('span', '', g.nome || g.chat_id)); lista.append(lab);
      });
    });
    bEnv.addEventListener('click', async () => {
      const texto = ta.value.trim();
      if (!texto) { msg.textContent = 'Escreva o aviso.'; ta.focus(); return; }
      const ids = [...lista.querySelectorAll('input:checked')].map((c) => c.value);
      if (!ids.length) { msg.textContent = 'Escolha ao menos 1 grupo.'; return; }
      bEnv.disabled = true; msg.textContent = 'Enviando…';
      try {
        try { localStorage.setItem('portal_destino', JSON.stringify(ids)); } catch (e) { /* nada */ }
        await window.portalApi('aviso', {metodo: 'POST', corpo: {texto, grupos: ids}});
        msg.textContent = '✅ Enviado!';
        setTimeout(fecha, 1300);
      } catch (e) { console.error('aviso:', e); msg.textContent = '⚠ Erro ao enviar — ver console.'; bEnv.disabled = false; }
    });
    over.append(box); document.body.append(over);
    aberto = over; ta.focus();
  }

  const b = el('button', 'avs-abre'); b.type = 'button';
  b.append(el('span', '', '📢 Enviar aviso'));
  b.addEventListener('click', abrir);
  foot.append(b);
})();
