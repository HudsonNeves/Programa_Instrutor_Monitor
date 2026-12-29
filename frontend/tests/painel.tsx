import { Window } from 'happy-dom';
import assert from 'node:assert/strict';
import React, { act } from 'react';

const win = new Window({ url: 'http://127.0.0.1:5173/' });
// O DOM simulado não possui motor de layout. Reserve espaço para os seis SVGs.
for (const key of ['clientWidth', 'clientHeight', 'offsetWidth', 'offsetHeight']) {
  Object.defineProperty(win.HTMLElement.prototype, key, {
    get: () => (key.endsWith('Width') ? 640 : 320),
  });
}
Object.assign(globalThis, {
  window: win,
  document: win.document,
  HTMLElement: win.HTMLElement,
  FormData: win.FormData,
  ResizeObserver: win.ResizeObserver,
  IS_REACT_ACT_ENVIRONMENT: true,
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
});
const { createRoot } = await import('react-dom/client');
const { App } = await import('../src/main');
const { exemplo } = await import('../src/demo');
const root = createRoot(document.body);
const all = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
const click = async (s: string) =>
  act(async () => {
    const b = document.querySelector<HTMLElement>(s);
    assert(b, s);
    b.click();
  });
const valores = () => all('.card strong').map((e) => e.textContent);
let perfil = 'INSTRUTOR';
globalThis.fetch = async (url, opts) => {
  const path = String(url);
  if (!path.endsWith('login'))
    assert.equal((opts?.headers as Record<string, string>).Authorization, 'Bearer teste');
  if (path.endsWith('/login')) return Response.json({ token: 'teste' });
  if (path.endsWith('/me')) return Response.json({ perfil });
  if (path.endsWith('/logout')) return new Response(null, { status: 204 });
  if (path.endsWith('/kpis'))
    return Response.json({ total: 3, comOficina: 1, comDiagnostica: 1, formsSim: 0 });
  assert.equal(perfil, 'INSTRUTOR');
  return Response.json({ dados: exemplo().dados.slice(0, 2), pim: false, proximo: null });
};
try {
  await act(async () => root.render(<App />));
  await click('form>button:last-of-type');
  assert.equal(all('select').length, 11);
  assert.equal(all('svg.recharts-surface').length, 6);
  assert.deepEqual(valores(), ['375', '213', '10,68%', '364', '25']);
  const participacao = all('select')[3] as HTMLSelectElement;
  await act(async () => {
    participacao.value = 'Sim';
    participacao.dispatchEvent(new win.Event('change', { bubbles: true }));
  });
  assert.equal(valores()[0], '213');
  await click('.acoes button');
  assert.equal(valores()[0], '375');
  for (const n of [2, 3, 4, 5]) await click('nav button:nth-child(' + n + ')');
  assert.equal(all('tbody tr').length, 15);
  await click('.pag button:last-child');
  assert.match(all('td')[0].textContent!, /016/);
  await click('[aria-label="Sair"]');
  for (perfil of ['INSTRUTOR', 'MONITOR']) {
    await act(async () => {
      document
        .querySelector('form')!
        .dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
    });
    assert.equal(valores()[0], perfil === 'MONITOR' ? '3' : '2');
    assert.equal(all('.laranja').length, 0);
    assert.equal(all('nav').length, perfil === 'MONITOR' ? 0 : 1);
    await click('[aria-label="Sair"]');
  }
  console.log(
    'Painel React: demonstração, indicadores, filtro, abas, paginação, login simulado e perfis verificados.',
  );
} finally {
  await act(async () => root.unmount());
  await win.happyDOM.close();
}
