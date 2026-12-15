/* ---------- abas ---------- */
(() => {
  const ABAS = ['visao', 'ranking', 'semanal', 'aovivo', 'expedicao', 'offloading', 'noscan', 'notracking', 'erro', 'eficiencia', 'pontualidade', 'lost', 'sacas'];
  function abrir(id, link) {
    if (!ABAS.includes(id)) id = 'visao';
    document.querySelectorAll('.pt-tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
    ABAS.forEach((a) => { const s = document.getElementById(a); if (s) s.hidden = a !== id; });
    if (window.PORTAL_LAZY && window.PORTAL_LAZY[id]) { const f = window.PORTAL_LAZY[id]; delete window.PORTAL_LAZY[id]; try { f(); } catch (e) {} }  // carrega a lista pesada só agora que a aba abriu
    if (link) dash.setLink(id);
  }
  document.querySelectorAll('.pt-tab').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.tab, true)));
  const h = (location.hash || '').replace('#', '');
  if (h) abrir(h, false);
  window.addEventListener('hashchange', () => abrir((location.hash || '').replace('#', ''), false));
})();
