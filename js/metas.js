/* ===== Metas e Desafios por indicador/DC — carrega da função 'metas'; cai nos padrões se falhar =====
   Unidades: HC em pac/pessoa; No Scan / Erro / Consolidação em % (número, ex.: 1 = 1%);
   No Tracking em quantidade; Pontualidade em % de rotas atrasadas.
   Cada seção lê com window.metaDe(indicador, dc) -> [meta, desafio] e converte se precisar. */
(() => {
  const URL = 'https://iemdlzzzynzmmbnczjwk.supabase.co/functions/v1/metas';
  const DEF = {
    hc: {'DC-PI2': [800, 850], 'DC-CE1': [850, 900], 'DC-PI3': [850, 900]},
    noscan: {'DC-PI2': [1, 0.7], 'DC-CE1': [1, 0.7], 'DC-PI3': [1, 0.7]},
    erro: {'DC-PI2': [0.1, 0.04], 'DC-CE1': [0.1, 0.04], 'DC-PI3': [0.1, 0.04]},
    notracking: {'DC-PI2': [80, 10], 'DC-CE1': [30, 10], 'DC-PI3': [20, 10]},
    consolidacao: {'DC-PI2': [80, 90], 'DC-CE1': [80, 90], 'DC-PI3': [80, 90]},
    pontualidade: {'DC-PI2': [7, 0], 'DC-CE1': [7, 0], 'DC-PI3': [7, 0]},
  };
  window.__METAS = JSON.parse(JSON.stringify(DEF));
  window.metaDe = (ind, dc) => { const m = window.__METAS[ind]; return (m && m[dc]) || (DEF[ind] && DEF[ind][dc]) || [null, null]; };
  (async () => {
    try {
      const linhas = ((await (await fetch(URL, {cache: 'no-store'})).json()).linhas) || [];
      const m = JSON.parse(JSON.stringify(DEF));
      linhas.forEach((l) => { if (l && l.indicador && l.dc) { if (!m[l.indicador]) m[l.indicador] = {}; m[l.indicador][l.dc] = [Number(l.meta), Number(l.desafio)]; } });
      window.__METAS = m;
      // recalcula resumo/ranking com as metas carregadas; se o portal ainda não montou, só redesenha
      if (window.PORTAL_REFRESH) { try { window.PORTAL_REFRESH(); } catch (e) { /* nada */ } }
      else if (window.dash && window.dash.render) { try { window.dash.render(); } catch (e) { /* nada */ } }
    } catch (e) { /* mantém os padrões */ }
  })();
})();
