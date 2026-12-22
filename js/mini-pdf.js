/* PDF Mini bilíngue (página PT + página ZH) pra anexar nos posts: resumo por DC + os prints da seção.
   Reaproveita jsPDF (CDN) e html-to-image; tradução via ?acao=traduzir_lista (tradutor do Feishu).
   window.PORTAL_MINIPDF(opts) → Promise<{nome, b64}>
   opts = { titulo, descricao, periodo, dcs:[{dc, resp, linhas:[{rot, val}]}], extras:[...], gerentes:[...], imagens:[dataURL], nomeArquivo } */
(() => {
  const W = 794, H = 1123; // A4 retrato ~96dpi
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
  const CSS = `
    .mp-pg{width:${W}px;height:${H}px;box-sizing:border-box;background:#fff;color:#18213a;font-family:'Segoe UI',system-ui,Arial,sans-serif;display:flex;flex-direction:column;padding:34px 40px;overflow:hidden;}
    .mp-top{border-bottom:3px solid #1b6ad1;padding-bottom:12px;margin-bottom:16px;}
    .mp-top h1{margin:0;font-size:26px;color:#0c447c;line-height:1.15;}
    .mp-top .sub{color:#3b4458;font-size:13.5px;margin-top:5px;line-height:1.35;}
    .mp-imgs{display:flex;gap:10px;margin-bottom:16px;align-items:flex-start;}
    .mp-imgs img{flex:1;min-width:0;max-width:100%;max-height:300px;object-fit:contain;border:1px solid #d8deea;border-radius:8px;background:#fff;}
    .mp-dc{border:1px solid #d8deea;border-radius:10px;padding:11px 14px;margin-bottom:9px;}
    .mp-dc h3{margin:0 0 5px;font-size:16px;color:#0c447c;}
    .mp-dc h3 .resp{color:#1b6ad1;font-size:12.5px;font-weight:600;}
    .mp-l{display:flex;justify-content:space-between;gap:14px;font-size:13.5px;padding:3px 0;border-top:1px dashed #eef1f6;}
    .mp-l:first-of-type{border-top:0;}
    .mp-l span{color:#3b4458;}
    .mp-l b{color:#18213a;text-align:right;}
    .mp-extra{margin-top:12px;font-size:13.5px;color:#2a3450;line-height:1.5;}
    .mp-ger{margin-top:9px;font-size:13px;color:#1b6ad1;font-weight:600;}
    .mp-foot{margin-top:auto;border-top:1px solid #e3e8f0;padding-top:8px;color:#8a93a6;font-size:11px;display:flex;justify-content:space-between;}
  `;
  function carregarJsPDF() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    return new Promise((ok, er) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => er(new Error('não carregou o jsPDF')); document.head.append(s); });
  }
  // glossário: rótulos fixos com tradução curada (o tradutor do Feishu erra nos termos técnicos); o resto vai pro tradutor
  const GLOSS = {
    'Taxa de Consolidação': '集包率',
    'No Scan': '无扫描',
    'Total recebido': '总接收',
    'Consolidado': '已集包',
    'Consolidado x Recebido': '集包/接收',
    'Período anterior': '上一周期',
    'Volume Total': '总接收量',
    'Sem Registro': '无登记',
    'Taxa % da semana': '本周比率',
    'OffLoading / ConsolidateBag — Recebido x Consolidado por DC': '各DC 接收 x 集包',
    'Recebido na DS sem registro de expedição do DC': 'DS已接收但DC无出库扫描登记',
    'Qualquer dúvida, estou à disposição!': '如有疑问，随时联系！',
    'Solicito o reforço no alinhamento dos DCs para reduzirmos esta taxa nos próximos turnos.': '请各DC加强协同，在后续班次中降低该比率。',
    'No Tracking': '无跟踪',
    'Total de Pedidos': '订单总数',
    'Sem Mov +7 Dias': '超7天无更新',
    'Sem Mov +14 Dias': '超14天无更新',
    'Sem Mov +30 Dias': '超30天无更新',
    'Pedidos sem movimentação (sem rastreio) por DC': '各DC 无物流更新订单',
    'Erro de Triagem': '分拣错误',
    'Erros de triagem por DC': '各DC 分拣错误',
    'Total de erros': '分拣错误总数',
    'Dia anterior': '前一天',
    'Evolução': '趋势',
    'Taxa de erro': '错误率',
    'Erros': '错误数',
    'Pontualidade de Transferência': '转运准点率',
    'Expedição por DC': '各DC 发货',
    'Pacotes': '包裹数',
    'Sacas': '袋数',
    'Rotas': '线路数',
    'Tempo médio/rota': '每线路平均时长',
    'Expedição': '发货时段',
    'Lost / Extravio': '丢件/遗失',
    'Pacotes extraviados por DC': '各DC 丢件',
    'Pacotes Lost': '丢件数',
    'Valor declarado': '申报价值',
    'Participação no Nordeste II': '占东北二区比例',
    'Controle de Sacas': '集包袋管控',
    'Sacas enviadas x devolvidas por DC': '各DC 发出x归还',
    'Enviadas': '已发出',
    'Devolvidas': '已归还',
    '% Devolução': '归还率',
    'Saldo a devolver': '待归还',
    'Eficiência HC': '人均产能',
    'Produtividade por pessoa por DC': '各DC 人均产能',
    'Volume': '处理量',
    'Pessoas': '人数',
    'Produtividade': '人均产能',
  };
  async function traduzir(textos) {
    const unicos = [...new Set(textos.filter((t) => t && String(t).trim()))];
    const m = new Map();
    const faltam = unicos.filter((t) => { if (GLOSS[t]) { m.set(t, GLOSS[t]); return false; } return true; });
    if (faltam.length) {
      try { const j = await window.portalApi('traduzir_lista', {metodo: 'POST', corpo: {textos: faltam}}); faltam.forEach((t, i) => m.set(t, (j.textos || [])[i] || t)); }
      catch (e) { console.warn('tradução mini-pdf:', e); faltam.forEach((t) => m.set(t, t)); }
    }
    return m;
  }

  async function gerar(opts) {
    const o = opts || {};
    const dcs = o.dcs || [], extras = o.extras || [], imagens = o.imagens || [];
    const tr = await traduzir([o.titulo, o.descricao, ...extras, ...dcs.flatMap((d) => d.linhas.map((l) => l.rot))]);
    const Tz = (s) => tr.get(s) || s;
    const gerado = new Date().toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
    const palco = h('div'); palco.style.cssText = 'position:fixed;left:-20000px;top:0;z-index:-1'; palco.append(h('style', '', CSS)); document.body.append(palco);

    const pagina = (zh) => {
      const T = (s) => (zh ? Tz(s) : s);
      const pg = h('div', 'mp-pg');
      pg.append(h('div', 'mp-top', `<h1>${esc(T(o.titulo))}</h1><div class="sub">iMile Nordeste II · DC-PI2 · DC-CE1 · DC-PI3${o.periodo ? ' · ' + esc(o.periodo) : ''}${o.descricao ? '<br>' + esc(T(o.descricao)) : ''}</div>`));
      if (imagens.length) { const wrap = h('div', 'mp-imgs'); imagens.forEach((src) => { const im = h('img'); im.src = src; wrap.append(im); }); pg.append(wrap); }
      dcs.forEach((d) => {
        const bx = h('div', 'mp-dc');
        bx.append(h('h3', '', esc(d.dc) + (d.resp ? ` <span class="resp">@${esc(d.resp)}</span>` : '')));
        d.linhas.forEach((l) => bx.append(h('div', 'mp-l', `<span>${esc(T(l.rot))}</span><b>${esc(l.val)}</b>`)));
        pg.append(bx);
      });
      if (extras.length) pg.append(h('div', 'mp-extra', extras.map((e) => esc(T(e))).join('<br>')));
      if ((o.gerentes || []).length) pg.append(h('div', 'mp-ger', o.gerentes.map((g) => '@' + esc(g)).join('   ')));
      pg.append(h('div', 'mp-foot', `<span>Portal de Indicadores · iMile Nordeste II · ${gerado}</span><span>${zh ? '中文' : 'Português'}</span>`));
      palco.append(pg); return pg;
    };
    const pgPT = pagina(false), pgZH = pagina(true);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await Promise.all([...palco.querySelectorAll('img')].map((im) => im.complete ? Promise.resolve() : new Promise((r) => { im.onload = im.onerror = r; })));
      const JsPDF = await carregarJsPDF();
      const pdf = new JsPDF({orientation: 'p', unit: 'mm', format: 'a4', compress: true});
      for (let i = 0; i < 2; i++) {
        const img = await htmlToImage.toJpeg(i ? pgZH : pgPT, {quality: 0.92, pixelRatio: 2, backgroundColor: '#ffffff', width: W, height: H});
        if (i) pdf.addPage();
        pdf.addImage(img, 'JPEG', 0, 0, 210, 297);
      }
      pdf.setProperties({title: String(o.titulo || 'Resumo')});
      return {nome: o.nomeArquivo || 'Resumo.pdf', b64: pdf.output('datauristring').split(',')[1]};
    } finally { palco.remove(); }
  }
  window.PORTAL_MINIPDF = gerar;
})();
