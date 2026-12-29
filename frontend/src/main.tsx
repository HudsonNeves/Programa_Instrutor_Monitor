import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, ChartColumn, Eye, EyeOff } from 'lucide-react';
import Painel, { Marca } from './Painel';
import type { Base, Aluno } from './dados';
import { exemplo } from './demo';

async function api(path: string, token = '', body?: object) {
  const r = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    cache: 'no-store',
  });
  if (!r.ok)
    throw Error(
      r.status === 401
        ? 'E-mail ou senha inválidos.'
        : r.status === 429
          ? 'Muitas tentativas. Aguarde um minuto.'
          : 'Não foi possível consultar a API. Confira o servidor e as permissões.',
    );
  return r.status === 204 ? null : r.json();
}
async function carregar(token: string): Promise<Base> {
  const { perfil } = await api('auth/me', token);
  if (perfil === 'MONITOR')
    return { perfil, dados: [], pim: false, monitor: await api('dashboard/kpis', token) };
  const dados: Aluno[] = [];
  let prox = null,
    pim = false;
  do {
    const pagina = await api('dashboard/base' + (prox ? '?apos=' + prox : ''), token);
    dados.push(...pagina.dados);
    prox = pagina.proximo;
    pim = pagina.pim;
  } while (prox);
  return { perfil, pim, dados };
}
export function App() {
  const [base, setBase] = useState<Base | null>(null),
    [token, setToken] = useState('');
  const [erro, avisar] = useState(''),
    [espera, aguardar] = useState(false),
    [visivel, mostrar] = useState(false);
  useEffect(() => {
    if (!token) return;
    let ativo = true;
    const validar = () =>
      api('auth/me', token)
        .then((u) => {
          if (u.perfil !== base?.perfil) throw Error();
        })
        .catch(() => {
          if (ativo) {
            setToken('');
            setBase(null);
            avisar('Sessão interrompida. Entre novamente.');
          }
        });
    const id = setInterval(validar, 60000);
    window.addEventListener('focus', validar);
    return () => {
      ativo = false;
      clearInterval(id);
      window.removeEventListener('focus', validar);
    };
  }, [token, base]);
  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    aguardar(true);
    avisar('');
    let sessao = '';
    try {
      sessao = (await api('auth/login', '', Object.fromEntries(form))).token;
      const painel = await carregar(sessao);
      setToken(sessao);
      setBase(painel);
    } catch (err) {
      if (sessao) void api('auth/logout', sessao, {}).catch(() => {});
      avisar(
        err instanceof TypeError
          ? 'Servidor indisponível. Verifique a conexão.'
          : (err as Error).message,
      );
    } finally {
      aguardar(false);
    }
  }
  function sair() {
    if (token)
      void api('auth/logout', token, {}).catch(() =>
        avisar('Sessão local encerrada. Revogação no servidor não confirmada.'),
      );
    setToken('');
    setBase(null);
    mostrar(false);
    avisar('');
  }
  if (base) return <Painel base={base} sair={sair} />;
  return (
    <main className="entrada">
      <div className="login">
        <section>
          <Marca />
          <div>
            <small>PROGRAMA INSTRUTOR MONITOR</small>
            <h1>
              Painel Analítico
              <br />
              de Resultados
            </h1>
            <p>
              Acompanhe a frequência, a participação nas oficinas e as avaliações diagnósticas das
              turmas.
            </p>
          </div>
          <div className="ilustra" aria-hidden="true">
            {[33, 52, 43, 67, 54, 85, 70, 99].map((n) => (
              <span key={n} style={{ height: n + '%' }} />
            ))}
          </div>
        </section>
        <form onSubmit={entrar}>
          <h2>Acessar o painel</h2>
          <p>Entre com a sua conta do PIM.</p>
          <label>
            E-mail
            <input
              type="email"
              name="email"
              autoComplete="username"
              placeholder="seu@email.com"
              required
            />
          </label>
          <label>
            Senha
            <div className="senha">
              <input
                type={visivel ? 'text' : 'password'}
                name="senha"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
                onClick={() => mostrar(!visivel)}
              >
                {visivel ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {erro && <p role="alert">{erro}</p>}
          <button className="primario" disabled={espera}>
            {espera ? 'Carregando…' : 'Entrar'}
            <ArrowRight />
          </button>
          <button type="button" disabled={espera} onClick={() => setBase(exemplo())}>
            <ChartColumn />
            Explorar demonstração
          </button>
          <small>A demonstração utiliza apenas dados fictícios.</small>
        </form>
      </div>
    </main>
  );
}
