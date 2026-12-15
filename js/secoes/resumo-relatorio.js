/* ===== Resumo semanal → mensagem do grupo + PDF bilíngue (português / 中文) =====
 * Usa window.PORTAL_RESUMO (resumo-semanal.js). O botão "📣 Postar no grupo" (postar.js) manda:
 *   • o texto no formato da mensagem do grupo (com @Todos), • o print da aba, • o PDF em anexo.
 * O PDF é montado em HTML (páginas A4), fotografado com html-to-image e juntado com jsPDF.
 * Textos livres (explicação/plano) são traduzidos para mandarim pelo tradutor do Feishu (função portal).
 */
(() => {
  const R = () => window.PORTAL_RESUMO;
  const EMOJI = {'OffLoading': '🚚', 'No Scan': '📦', 'No Tracking': '🔎', 'Erro de Triagem': '⚠️', 'Eficiência HC': '👷', 'Pontualidade de Transporte': '⏰'};
  const SUB = {'No Tracking': '(pedidos parados há mais de 4 dias)', 'Eficiência HC': '(pacotes/pessoa)', 'Pontualidade de Transporte': '(% de rotas que saíram atrasadas)'};
  const ZH = {
    'OffLoading': '集包率', 'No Scan': '无扫描率', 'No Tracking': '无轨迹件 (4天以上)', 'Erro de Triagem': '分拣错误率',
    'Eficiência HC': '人效 (件/人)', 'Pontualidade de Transporte': '运输准点 (延误线路占比)',
    'Desafio atingido': '达成挑战目标', 'Dentro da meta': '达标', 'Fora da meta': '未达标', 'Sem dados': '无数据',
  };
  const DESC = {
    'OffLoading': ['Pacotes consolidados em saca ÷ recebidos. Maior é melhor.', '集包件数 ÷ 到件数，越高越好。'],
    'No Scan': ['Pedidos recebidos na DS sem bipe de expedição no DC. Menor é melhor.', 'DS已收但DC无出库扫描的订单占比，越低越好。'],
    'No Tracking': ['Pacotes parados há 4 dias ou mais sem nova leitura. Menor é melhor.', '4天以上无新扫描的滞留件，越少越好。'],
    'Erro de Triagem': ['Pacotes enviados para a DS errada ÷ recebidos. Menor é melhor.', '错分到其他DS的件数 ÷ 到件数，越低越好。'],
    'Eficiência HC': ['Volume do dia ÷ pessoas na operação. Maior é melhor.', '当日处理量 ÷ 作业人数，越高越好。'],
    'Pontualidade de Transporte': ['Rotas que saíram depois do horário previsto. Menor é melhor.', '晚于计划时间发车的线路占比，越低越好。'],
  };
  const curto = (dc) => dc.replace('DC-', '');
  const fmtV = (r) => {
    const c = R().IND[r.indicador];
    if (r.resultado == null) return 'sem dados';
    return PT.fmt(r.resultado, c.fmt) + (r.indicador === 'Eficiência HC' ? ' pac/pessoa' : r.indicador === 'Pontualidade de Transporte' ? ' de atraso' : '');
  };
  const fmtMeta = (r, v) => (v == null ? '—' : PT.fmt(v, R().IND[r.indicador].fmt));
  const fora = (r) => r.status === 'Fora da meta';
  const okSt = (r) => r.status === 'Dentro da meta' || r.status === 'Desafio atingido';
  const minus = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  const semPonto = (s) => String(s || '').trim().replace(/[.;\s]+$/, '');
  const num = (v, casas) => Number(v).toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
  // quanto falta para a meta (positivo = falta)
  function gap(r) {
    if (r.resultado == null || r.meta == null) return null;
    const c = R().IND[r.indicador];
    const d = c.melhor === 'maior' ? r.meta - r.resultado : r.resultado - r.meta;
    return c.uni === 'pp' ? {v: d * 100, txt: num(d * 100, 2) + ' p.p.', zh: num(d * 100, 2) + ' 个百分点'} : {v: d, txt: num(d, 0) + ' ' + c.uni, zh: num(d, 0) + (r.indicador === 'No Tracking' ? ' 件' : ' 件/人')};
  }

  // ===================== mensagem do grupo (mesmo formato da macro do Excel) =====================
  function mensagem(sem) {
    const L = R().linhas(sem), fim = R().soma(sem, 6);
    const ok = L.filter(okSt).length, mel = L.filter((r) => r.ev && r.ev.melhorou).length, pio = L.filter((r) => r.ev && r.ev.txt !== '= Igual' && !r.ev.melhorou).length;
    const t = [];
    t.push('<at id=all></at>');
    t.push('📊 **Resumo Semanal de Indicadores - DC-PI2, DC-CE1 e DC-PI3**');
    t.push(`🗓️ Semana operacional: ${PT.dData(sem)} a ${PT.dData(fim)}`);
    t.push('');
    t.push(`**Visão geral:** ${ok} de ${L.length} indicadores dentro da meta ou com desafio atingido. Em relação à semana anterior, **${mel} ${mel === 1 ? 'melhorou' : 'melhoraram'} e ${pio} ${pio === 1 ? 'piorou' : 'pioraram'}**.`);
    for (const ind of R().ORDEM) {
      const rs = L.filter((r) => r.indicador === ind); if (!rs.length) continue;
      const todosOk = rs.every(okSt);
      const todosMel = rs.length > 1 && rs.every((r) => r.ev && r.ev.melhorou);
      const todosPio = rs.length > 1 && rs.every((r) => r.ev && r.ev.txt !== '= Igual' && !r.ev.melhorou);
      t.push('');
      t.push(`${EMOJI[ind]} **${ind}**${SUB[ind] ? ' ' + SUB[ind] : ''}${todosOk ? ' ✅' : ''}${todosMel ? ` ▲ os ${rs.length} DCs melhoraram` : ''}${todosPio ? ` ▼ os ${rs.length} DCs pioraram` : ''}`);
      const acoes = [];
      for (const r of rs) {
        let s = `• ${curto(r.dc)}: ${fmtV(r)} `;
        if (r.resultado == null) s = `• ${curto(r.dc)}: sem dados`;
        else if (fora(r)) {
          let det = ind === 'Pontualidade de Transporte' ? `meta até ${fmtMeta(r, r.meta)}` : `meta ${fmtMeta(r, r.meta)}`;
          if (ind === 'Pontualidade de Transporte' && r.pior_valor) det += `; pior dia ${R().diaTxt(r.pior_dia)}, com ${num(r.pior_valor, 0)} rotas atrasadas`;
          s += `❌ fora da meta (${det})`;
        } else s += `✅ ${minus(r.status)}`;
        if (!todosMel && !todosPio && r.ev && r.ev.txt !== '= Igual') s += r.ev.melhorou ? ' ▲ melhorou' : ' ▼ piorou';
        t.push(s);
        if (fora(r) && r.solucao) acoes.push(r);
      }
      if (acoes.length === 1) {
        const a = acoes[0];
        t.push(` ➡️ Ação no ${curto(a.dc)}: ${minus(semPonto(a.solucao))}.${a.responsavel ? ` Responsável: ${a.responsavel}.` : ''}`);
      } else if (acoes.length > 1) {
        t.push(' ➡️ Ações: ' + acoes.map((a, i) => `${i ? 'No' : 'no'} ${curto(a.dc)}, ${minus(semPonto(a.solucao))}${a.responsavel ? ` (${a.responsavel})` : ''}.`).join(' '));
      }
    }
    const att = R().ORDEM.map((ind) => {
      const f = L.filter((r) => r.indicador === ind && fora(r));
      if (!f.length) return null;
      const itens = f.map((r) => `${curto(r.dc)} (${fmtV(r)})`);
      return `• ${ind}: ${itens.length > 1 ? itens.slice(0, -1).join(', ') + ' e ' + itens.slice(-1) : itens[0]}`;
    }).filter(Boolean);
    if (att.length) { t.push(''); t.push('📌 **Pontos de atenção (fora da meta):**'); t.push(...att); }
    t.push('');
    t.push('📄 Relatório completo em PDF (português / 中文) em anexo.');
    return t;
  }

  // ===================== análise de melhoras =====================
  function analise(L) {
    const mel = L.filter((r) => r.ev && r.ev.melhorou).sort((a, b) => Math.abs(parseFloat(b.ev.txt.replace(/[^\d,]/g, '').replace(',', '.'))) - Math.abs(parseFloat(a.ev.txt.replace(/[^\d,]/g, '').replace(',', '.'))));
    const pio = L.filter((r) => r.ev && r.ev.txt !== '= Igual' && !r.ev.melhorou);
    const viraram = L.filter((r) => okSt(r) && r.ant && r.ant.status === 'Fora da meta');
    const cairam = L.filter((r) => fora(r) && r.ant && (r.ant.status === 'Dentro da meta' || r.ant.status === 'Desafio atingido'));
    const persistem = L.filter((r) => fora(r) && r.ant && r.ant.status === 'Fora da meta');
    return {mel, pio, viraram, cairam, persistem};
  }

  // ===================== PDF =====================
  const W = 794, H = 1123; // A4 em px (96 dpi)
  const CSS = `
  .rp-pg{width:${W}px;height:${H}px;background:#fff;color:#18213a;font-family:"Segoe UI","Microsoft YaHei","PingFang SC","Noto Sans CJK SC","Noto Sans SC",Arial,sans-serif;position:relative;overflow:hidden;box-sizing:border-box;padding:0 0 46px}
  .rp-pg *{box-sizing:border-box}
  .rp-top{background:linear-gradient(120deg,#001A5E,#0033A0);color:#fff;padding:26px 36px 20px;border-bottom:5px solid #FFC000}
  .rp-top h1{margin:0;font-size:24px;font-weight:700}.rp-top .zh{font-size:16px;opacity:.9;margin-top:2px}
  .rp-top .sem{margin-top:10px;font-size:14px;background:rgba(255,255,255,.12);display:inline-block;padding:5px 12px;border-radius:999px}
  .rp-mini{background:#001A5E;color:#fff;padding:12px 36px;font-size:13px;border-bottom:3px solid #FFC000;display:flex;justify-content:space-between}
  .rp-body{padding:18px 36px 0}
  .rp-h2{font-size:17px;font-weight:700;margin:16px 0 8px;color:#001A5E;border-left:5px solid #FFC000;padding-left:9px}
  .rp-h2 span{font-weight:400;color:#5b6478;font-size:14px;margin-left:6px}
  .rp-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
  .rp-kpi{border:1px solid #e0e5ef;border-radius:10px;padding:10px 12px;background:#f7f9fd}
  .rp-kpi b{display:block;font-size:24px}.rp-kpi span{font-size:12px;color:#3b4458;line-height:1.35;display:block}
  .rp-grid{width:100%;border-collapse:separate;border-spacing:0 4px;font-size:13px}
  .rp-grid th{font-size:12px;color:#3b4458;text-align:center;font-weight:600;padding:2px 4px}.rp-grid th:first-child{text-align:left}
  .rp-grid td{padding:7px 8px;text-align:center;background:#f7f9fd}.rp-grid td:first-child{text-align:left;font-weight:600;border-radius:8px 0 0 8px}.rp-grid td:last-child{border-radius:0 8px 8px 0}
  .rp-c{display:inline-block;min-width:118px;padding:4px 8px;border-radius:7px;font-weight:700}
  .st-d{background:#dff3e7;color:#0d6b3c}.st-m{background:#eef7f1;color:#13804a;outline:1px dashed #13804a}.st-f{background:#fde6e6;color:#b42323}.st-s{background:#eef0f4;color:#5b6478}
  .rp-sec{border:1px solid #e0e5ef;border-radius:12px;padding:12px 14px;margin-bottom:12px;break-inside:avoid}
  .rp-sec h3{margin:0;font-size:16px;color:#001A5E}.rp-sec h3 small{font-weight:400;color:#3b4458;font-size:13px;margin-left:6px}
  .rp-desc{font-size:12px;color:#3b4458;margin:3px 0 8px}
  .rp-t{width:100%;border-collapse:collapse;font-size:12.5px}
  .rp-t th{background:#001A5E;color:#fff;font-weight:600;padding:5px 6px;text-align:left;font-size:11.5px;line-height:1.25}
  .rp-t td{padding:6px;border-bottom:1px solid #e9edf4;vertical-align:top}.rp-t .n{text-align:right;white-space:nowrap}
  .rp-pill{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap;display:inline-block}
  .ev-m{color:#13804a;font-weight:700}.ev-p{color:#c62f2f;font-weight:700}
  .rp-plan{background:#fff8e1;border:1px solid #ffe08a;border-radius:9px;padding:8px 10px;margin-top:8px;font-size:12.5px;line-height:1.45}
  .rp-plan .zh{color:#5b4a00}.rp-plan b{color:#001A5E}
  .rp-ana{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .rp-box{border-radius:10px;padding:10px 12px;font-size:12.5px;line-height:1.5}
  .rp-box h4{margin:0 0 6px;font-size:14px}.rp-box ul{margin:0;padding-left:18px}.rp-box li{margin-bottom:3px}
  .rp-box .zh{color:#5b6478;font-size:12px}
  .bx-v{background:#e9f7ef;border:1px solid #bfe5cf}.bx-r{background:#fdeeee;border:1px solid #f4c7c7}.bx-a{background:#fff8e1;border:1px solid #ffe08a}.bx-b{background:#eef3ff;border:1px solid #cdd9fb}
  .rp-dcs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
  .rp-dc{border:1px solid #e0e5ef;border-radius:10px;padding:10px 12px;font-size:12.5px}
  .rp-dc b{font-size:15px;color:#001A5E}.rp-bar{height:8px;border-radius:9px;background:#eef0f4;margin:6px 0;overflow:hidden}.rp-bar i{display:block;height:100%;background:linear-gradient(90deg,#13804a,#4cc38a)}
  .rp-foot{position:absolute;left:36px;right:36px;bottom:16px;font-size:11px;color:#5b6478;display:flex;justify-content:space-between;border-top:1px solid #e0e5ef;padding-top:6px}`;

  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const stCls = (s) => (s === 'Desafio atingido' ? 'st-d' : s === 'Dentro da meta' ? 'st-m' : s === 'Fora da meta' ? 'st-f' : 'st-s');
  const stIco = (s) => (s === 'Desafio atingido' ? '🏆' : s === 'Dentro da meta' ? '✅' : s === 'Fora da meta' ? '❌' : '➖');
  const pill = (s) => `<span class="rp-pill ${stCls(s)}">${stIco(s)} ${esc(s || 'Sem dados')} · ${ZH[s || 'Sem dados']}</span>`;
  const evHtml = (r) => (!r.ev ? '—' : r.ev.txt === '= Igual' ? '= Igual 持平' : `<span class="${r.ev.melhorou ? 'ev-m' : 'ev-p'}">${esc(r.ev.txt)}<br>${r.ev.melhorou ? '改善' : '恶化'}</span>`);

  async function traduzir(textos) {
    const unicos = [...new Set(textos.filter((t) => t && t.trim()))];
    if (!unicos.length) return new Map();
    try {
      const j = await window.portalApi('traduzir_lista', {metodo: 'POST', corpo: {textos: unicos}});
      return new Map(unicos.map((t, i) => [t, (j.textos || [])[i] || '']));
    } catch (e) { console.warn('tradução do PDF:', e); return new Map(); }
  }

  function blocos(sem, L, zh) {
    const fim = R().soma(sem, 6);
    const ok = L.filter(okSt).length, des = L.filter((r) => r.status === 'Desafio atingido').length, fo = L.filter(fora).length;
    const A = analise(L);
    const out = [];
    // visão geral
    const vg = h('div');
    vg.append(h('div', 'rp-h2', 'Visão geral <span>总览</span>'));
    vg.append(h('div', 'rp-kpis', `
      <div class="rp-kpi"><b>✅ ${ok}/${L.length}</b><span>na meta ou desafio<br>达标或达成挑战</span></div>
      <div class="rp-kpi"><b>🏆 ${des}</b><span>desafios atingidos<br>达成挑战目标</span></div>
      <div class="rp-kpi"><b>❌ ${fo}</b><span>fora da meta<br>未达标</span></div>
      <div class="rp-kpi"><b><span style="display:inline;font-size:24px;color:#13804a">▲${A.mel.length}</span> <span style="display:inline;font-size:24px;color:#c62f2f">▼${A.pio.length}</span></b><span>melhoraram / pioraram vs semana anterior<br>环比 改善 / 恶化</span></div>`));
    out.push(vg);
    // quadro geral indicador × DC
    const qd = h('div');
    qd.append(h('div', 'rp-h2', 'Quadro de resultados <span>结果一览</span>'));
    let tb = '<table class="rp-grid"><tr><th>Indicador 指标</th>' + R().DCS.map((dc) => `<th>${dc}<br><span style="font-weight:400">${esc(R().SUPERVISOR[dc])}</span></th>`).join('') + '</tr>';
    for (const ind of R().ORDEM) {
      tb += `<tr><td>${EMOJI[ind]} ${esc(ind)}<br><span style="font-weight:400;color:#5b6478;font-size:11.5px">${ZH[ind]}</span></td>`;
      for (const dc of R().DCS) {
        const r = L.find((x) => x.indicador === ind && x.dc === dc);
        tb += `<td>${r ? `<span class="rp-c ${stCls(r.status)}">${stIco(r.status)} ${esc(fmtV(r))}</span>` : '—'}</td>`;
      }
      tb += '</tr>';
    }
    qd.append(h('div', '', tb + '</table>'));
    out.push(qd);
    // desempenho por DC
    const pd = h('div');
    pd.append(h('div', 'rp-h2', 'Desempenho por DC <span>各中心表现</span>'));
    pd.append(h('div', 'rp-dcs', R().DCS.map((dc) => {
      const rs = L.filter((r) => r.dc === dc), k = rs.filter(okSt).length;
      const m = rs.filter((r) => r.ev && r.ev.melhorou).length, p = rs.filter((r) => r.ev && r.ev.txt !== '= Igual' && !r.ev.melhorou).length;
      return `<div class="rp-dc"><b>${dc}</b><br><span style="color:#3b4458">👤 ${esc(R().SUPERVISOR[dc])}</span>
        <div class="rp-bar"><i style="width:${rs.length ? Math.round((k / rs.length) * 100) : 0}%"></i></div>
        ${k} de ${rs.length} na meta · 达标 ${k}/${rs.length}<br><span class="ev-m">▲ ${m}</span> · <span class="ev-p">▼ ${p}</span> vs semana anterior 环比</div>`;
    }).join('')));
    out.push(pd);
    // análise de melhoras
    const an = h('div');
    an.append(h('div', 'rp-h2', 'Análise da semana <span>本周分析</span>'));
    const li = (arr, f) => (arr.length ? '<ul>' + arr.map(f).join('') + '</ul>' : '<p style="margin:0">— Nenhum · 无</p>');
    const nome = (r) => `${curto(r.dc)} · ${esc(r.indicador)}`;
    an.append(h('div', 'rp-ana', `
      <div class="rp-box bx-v"><h4>🌟 Destaques — melhoraram <span class="zh">亮点 · 改善</span></h4>${li(A.mel.slice(0, 6), (r) => `<li><b>${nome(r)}</b>: ${esc(r.ev.txt)} (${esc(fmtV(r))})${okSt(r) ? ' ✅' : ''}<div class="zh">${ZH[r.indicador]} · 改善 ${esc(r.ev.txt.replace(/^[▲▼]\s*/, ''))}</div></li>`)}</div>
      <div class="rp-box bx-r"><h4>📉 Pioraram <span class="zh">恶化</span></h4>${li(A.pio.slice(0, 6), (r) => `<li><b>${nome(r)}</b>: ${esc(r.ev.txt)} (${esc(fmtV(r))})${fora(r) ? ' ❌' : ''}<div class="zh">${ZH[r.indicador]} · 恶化 ${esc(r.ev.txt.replace(/^[▲▼]\s*/, ''))}</div></li>`)}</div>
      <div class="rp-box bx-b"><h4>🔄 Viraram o jogo — voltaram para a meta <span class="zh">重回达标</span></h4>${li(A.viraram, (r) => `<li><b>${nome(r)}</b>: ${esc(fmtV(r))} — ${esc(minus(r.status))}<div class="zh">${ZH[r.indicador]} · 本周${ZH[r.status]}</div></li>`)}</div>
      <div class="rp-box bx-a"><h4>🎯 Quanto falta para a meta <span class="zh">距离目标</span></h4>${li(L.filter(fora), (r) => { const g = gap(r); return `<li><b>${nome(r)}</b>: faltam ${g ? esc(g.txt) : '—'}${A.persistem.includes(r) ? ' · 2ª semana seguida fora ⚠️' : A.cairam.includes(r) ? ' · saiu da meta nesta semana' : ''}<div class="zh">${ZH[r.indicador]} · 距目标还差 ${g ? esc(g.zh) : '—'}${A.persistem.includes(r) ? ' · 连续两周未达标' : ''}</div></li>`; })}</div>`));
    out.push(an);
    // um bloco por indicador
    for (const ind of R().ORDEM) {
      const rs = L.filter((r) => r.indicador === ind); if (!rs.length) continue;
      const c = R().IND[ind];
      const sec = h('div', 'rp-sec');
      let t = `<h3>${EMOJI[ind]} ${esc(ind)}<small>${ZH[ind]}</small></h3><div class="rp-desc">${esc(DESC[ind][0])} · ${DESC[ind][1]}</div>
        <table class="rp-t"><tr><th>DC</th><th>${c.pior ? 'Pior dia<br>最差日' : 'Posição de<br>统计日'}</th><th class="n">Resultado<br>结果</th><th class="n">Meta<br>目标</th><th class="n">Desafio<br>挑战</th><th>Status<br>状态</th><th>vs sem. ant.<br>环比</th></tr>`;
      for (const r of rs) {
        const pior = c.pior ? (r.pior_valor == null ? '—' : `${esc(c.pior(r.pior_valor))}<br>${esc(R().diaTxt(r.pior_dia))}`) : (r.pior_dia ? PT.dData(r.pior_dia) : '—');
        const sinal = c.melhor === 'maior' ? '≥ ' : '≤ ';
        t += `<tr><td><b>${r.dc}</b></td><td>${pior}</td><td class="n"><b style="color:${fora(r) ? '#c62f2f' : '#18213a'}">${esc(fmtV(r))}</b></td><td class="n">${r.meta == null ? '—' : sinal + esc(fmtMeta(r, r.meta))}</td><td class="n">${r.desafio == null ? '—' : sinal + esc(fmtMeta(r, r.desafio))}</td><td>${pill(r.status)}</td><td>${evHtml(r)}</td></tr>`;
      }
      t += '</table>';
      for (const r of rs.filter((x) => fora(x) && (x.explicacao || x.solucao))) {
        t += `<div class="rp-plan"><b>📍 ${r.dc} — plano de ação · 行动计划</b><br>`;
        if (r.explicacao) t += `💬 <b>Por que aconteceu:</b> ${esc(r.explicacao)}${zh.get(r.explicacao) ? `<br><span class="zh">💬 原因：${esc(zh.get(r.explicacao))}</span>` : ''}<br>`;
        if (r.solucao) t += `🛠 <b>O que será feito:</b> ${esc(r.solucao)}${zh.get(r.solucao) ? `<br><span class="zh">🛠 措施：${esc(zh.get(r.solucao))}</span>` : ''}<br>`;
        if (r.responsavel) t += `👤 <b>Responsável · 负责人:</b> ${esc(r.responsavel)}`;
        t += '</div>';
      }
      for (const r of rs.filter((x) => fora(x) && !x.explicacao && !x.solucao)) t += `<div class="rp-plan">📍 <b>${r.dc}</b>: plano de ação ainda não informado · <span class="zh">行动计划待补充</span></div>`;
      sec.innerHTML = t;
      out.push(sec);
    }
    return {out, titulo: `${PT.dData(sem)} a ${PT.dData(fim)}`};
  }

  function carregarJsPDF() {
    if (window.jspdf && window.jspdf.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    return new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
      s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => erro(new Error('não carregou o jsPDF'));
      document.head.append(s);
    });
  }

  async function gerarPDF(sem) {
    sem = sem || R().semana();
    const L = R().linhas(sem);
    const zh = await traduzir(L.filter(fora).flatMap((r) => [r.explicacao, r.solucao]));
    const {out, titulo} = blocos(sem, L, zh);
    const gerado = new Date().toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'});
    const palco = h('div'); palco.style.cssText = 'position:fixed;left:-20000px;top:0;z-index:-1';
    palco.append(h('style', '', CSS));
    document.body.append(palco);
    const paginas = [];
    const novaPagina = () => {
      const pg = h('div', 'rp-pg');
      if (!paginas.length) pg.append(h('div', 'rp-top', `<h1>📊 Resumo Semanal de Indicadores</h1><div class="zh">每周指标总结 · 东北二区 Nordeste II · DC-PI2 · DC-CE1 · DC-PI3</div><div class="sem">🗓️ Semana operacional · 运营周：${titulo}</div>`));
      else pg.append(h('div', 'rp-mini', `<span>📊 Resumo Semanal de Indicadores · 每周指标总结</span><span>🗓️ ${titulo}</span>`));
      const body = h('div', 'rp-body'); pg.append(body);
      pg.append(h('div', 'rp-foot', `<span>Portal de Indicadores · iMile Nordeste II · gerado em ${gerado}</span><span class="rp-n"></span>`));
      palco.append(pg); paginas.push(pg); return body;
    };
    let body = novaPagina();
    const limite = () => H - 46 - 8;
    for (const b of out) {
      body.append(b);
      const pg = body.parentElement;
      if (body.offsetTop + body.scrollHeight > limite() && body.childElementCount > 1) { b.remove(); body = novaPagina(); body.append(b); }
    }
    paginas.forEach((pg, i) => { pg.querySelector('.rp-n').textContent = `Página ${i + 1} de ${paginas.length} · 第 ${i + 1}/${paginas.length} 页`; });
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const JsPDF = await carregarJsPDF();
      const pdf = new JsPDF({orientation: 'p', unit: 'mm', format: 'a4', compress: true});
      for (let i = 0; i < paginas.length; i++) {
        const img = await htmlToImage.toJpeg(paginas[i], {quality: 0.9, pixelRatio: 2, backgroundColor: '#ffffff', width: W, height: H});
        if (i) pdf.addPage();
        pdf.addImage(img, 'JPEG', 0, 0, 210, 297);
      }
      pdf.setProperties({title: `Resumo Semanal de Indicadores ${titulo}`});
      const b64 = pdf.output('datauristring').split(',')[1];
      const nome = `Resumo_Semanal_Indicadores_${sem.slice(8, 10)}-${sem.slice(5, 7)}_a_${R().soma(sem, 6).slice(8, 10)}-${R().soma(sem, 6).slice(5, 7)}.pdf`;
      return {nome, b64, paginas: paginas.length};
    } finally { palco.remove(); }
  }

  // ganchos para o "📣 Postar no grupo" (postar.js)
  window.PORTAL_POSTAR = window.PORTAL_POSTAR || {};
  window.PORTAL_POSTAR.semanal = {
    titulo: () => { const s = R().semana(); return `Resumo Semanal de Indicadores · ${PT.dData(s)} a ${PT.dData(R().soma(s, 6))}`; },
    resumo: () => mensagem(R().semana()),
    anexo: () => gerarPDF(R().semana()),
  };
  window.PORTAL_RELATORIO = {gerarPDF, mensagem};

  // botão "📄 Baixar PDF" no topo da aba
  function botao() {
    const cab = document.querySelector('#semanal .pt-sec-head');
    if (!cab || cab.querySelector('.rs-pdf-btn')) return;
    const b = PT.el('button', 'rs-btn rs-pdf-btn', '📄 Baixar PDF'); b.type = 'button';
    b.title = 'Relatório da semana em português e mandarim';
    b.addEventListener('click', async () => {
      if (!R() || !R().pronto()) return;
      const t0 = b.textContent; b.disabled = true; b.textContent = '📄 Gerando…';
      try {
        const f = await gerarPDF(R().semana());
        const a = document.createElement('a'); a.href = 'data:application/pdf;base64,' + f.b64; a.download = f.nome;
        HTMLAnchorElement.prototype.click.call(a);
        b.textContent = t0;
      } catch (e) { console.error('PDF:', e); b.textContent = '⚠ Erro no PDF'; setTimeout(() => { b.textContent = t0; }, 3000); }
      b.disabled = false;
    });
    cab.append(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', botao); else botao();
})();
