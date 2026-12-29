import { useMemo, useState } from 'react';
import {
  Users,
  CircleCheck,
  Clock3,
  BriefcaseBusiness,
  ClipboardCheck,
  Search,
  RefreshCcw,
  FileDown,
  ChevronUp,
  ChevronDown,
  LogOut,
} from 'lucide-react';
import {
  campos,
  exportar,
  fmt,
  ausente,
  participa,
  situacao,
  dataBR,
  atividade,
  valores,
  ordenar,
  type Aluno,
  type Base,
} from './dados';
import { Graficos, Bloco } from './graficos';
import type { ReactNode } from 'react';

function LogoSenac() {
  return <img className="logo-senac" src="/images/senac-logo.webp" alt="Senac" />;
}

export function Marca() {
  return (
    <div className="marca">
      <LogoSenac />
    </div>
  );
}
function Card({
  titulo,
  valor,
  tag,
  nota,
  icone,
  alerta = false,
}: {
  titulo: string;
  valor: string | number;
  tag?: string;
  nota: string;
  icone: ReactNode;
  alerta?: boolean;
}) {
  return (
    <article className="box card">
      <div>
        {titulo}
        <span>{icone}</span>
      </div>
      <strong>{valor}</strong>
      {tag && <small>{tag}</small>}
      <p className={alerta ? 'alerta' : ''}>{nota}</p>
    </article>
  );
}
function Cartoes({ lista, total }: { lista: Aluno[]; total: number }) {
  const n = lista.length,
    ativos = lista.filter(participa).length;
  const faltas = lista.flatMap((a) => (a.falta === null ? [] : [a.falta]));
  const media = faltas.length
    ? fmt(faltas.reduce((a, b) => a + b, 0) / faltas.length) + '%'
    : 'Sem registro';
  const presencas = lista.reduce((s, a) => s + a.oficinas.length, 0),
    participantes = lista.filter((a) => a.oficinas.length).length;
  const aval = lista.filter((a) => a.data),
    ambas = aval.filter((a) => a.oficinas.length).length;
  const perc = (a: number, b: number) => fmt(b ? (100 * a) / b : 0) + '%';
  return (
    <div className="cards" aria-live="polite">
      <Card
        titulo="Total de inscritos"
        valor={n}
        nota={perc(n, total) + ' da base disponível'}
        icone={<Users />}
      />
      <Card
        titulo="Com participação (≥ 1 ativ.)"
        valor={ativos}
        tag={perc(ativos, n)}
        nota={n - ativos + ' sem registro de atividade'}
        icone={<CircleCheck />}
      />
      <Card
        titulo="Média de faltas SIG"
        valor={media}
        tag={faltas.length ? faltas.length + ' com dado SIG' : ''}
        alerta={!!faltas.length}
        nota={
          faltas.length
            ? faltas.filter((f) => f >= 20).length +
              ' em alerta ≥20% (' +
              faltas.filter((f) => f >= 25).length +
              ' críticos ≥25%)'
            : 'Sem dados de frequência'
        }
        icone={<Clock3 />}
      />
      <Card
        titulo="Presenças em oficinas"
        valor={presencas}
        tag={participantes ? fmt(presencas / participantes) + ' / partic.' : ''}
        nota={participantes + ' estudantes em oficinas'}
        icone={<BriefcaseBusiness />}
      />
      <Card
        titulo="Avaliações diagnósticas"
        valor={aval.length}
        tag={aval.length - ambas + ' exclusivas'}
        nota={ambas + ' fizeram oficina + avaliação'}
        icone={<ClipboardCheck />}
      />
    </div>
  );
}
function Tabela({ lista, aba }: { lista: Aluno[]; aba: number }) {
  const [pag, setPag] = useState(0);
  const linhas =
    aba === 2
      ? lista
          .filter((a) => a.data || a.horario || a.situacao)
          .sort((a, b) => (a.data ?? 'z').localeCompare(b.data ?? 'z'))
      : lista;
  const colunas =
    aba === 2
      ? ['Data', 'Horário', 'Estudante', 'Turma', 'Situação']
      : aba === 3
        ? ['Instrutor', 'Turma', 'Curso', 'Estudante', 'Período', 'Faltas SIG']
        : ['Estudante', 'Turma', 'Curso', 'Local', 'Atividade', 'Faltas SIG'];
  const paginas = Math.ceil(linhas.length / 15);
  return (
    <Bloco
      titulo={
        aba === 2
          ? 'Avaliações diagnósticas e cronograma'
          : aba === 3
            ? 'Instrutores, turmas e frequência SIG'
            : 'Base de estudantes'
      }
      sub={linhas.length + ' registros'}
    >
      {linhas.length ? (
        <>
          <div className="rolagem">
            <table>
              <thead>
                <tr>
                  {colunas.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.slice(pag * 15, pag * 15 + 15).map((a) => {
                  const falta = a.falta === null ? '—' : fmt(a.falta) + '%';
                  const cells =
                    aba === 2
                      ? [dataBR(a.data), a.horario, a.nome, a.turma, situacao(a)]
                      : aba === 3
                        ? [a.instrutor, a.turma, a.curso, a.nome, a.periodo, falta]
                        : [a.nome, a.turma, a.curso, a.local, atividade(a), falta];
                  return (
                    <tr key={a.id}>
                      {cells.map((x, i) => (
                        <td key={i}>{x || '—'}</td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="pag">
            <button disabled={!pag} onClick={() => setPag(pag - 1)}>
              Anterior
            </button>
            {pag + 1} / {paginas}
            <button disabled={pag + 1 >= paginas} onClick={() => setPag(pag + 1)}>
              Próxima
            </button>
          </div>
        </>
      ) : (
        <p>Sem registros neste período.</p>
      )}
    </Bloco>
  );
}
const abas = [
  'Visão Geral & Engajamento',
  'Diagnóstico Pedagógico (Defasagens & Fatores)',
  'Avaliações Diagnósticas & Cronograma',
  'Instrutores, Turmas & Frequência SIG',
  'Base Completa de Estudantes',
];
const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export default function Painel({ base, sair }: { base: Base; sair: () => void }) {
  const { dados, demo, pim, perfil, monitor } = base;
  const [aba, setAba] = useState(0),
    [aberto, abrir] = useState(true);
  const [filtros, filtrar] = useState<Record<number, string>>({}),
    [busca, buscar] = useState('');
  const opcoes = useMemo(
    () => campos.map((_, i) => ordenar(dados.flatMap((a) => valores(a, i)))),
    [dados],
  );
  const termo = normal(busca.trim());
  const lista = useMemo(
    () =>
      dados.filter(
        (a) =>
          (!termo || normal(a.nome + ' ' + a.turma).includes(termo)) &&
          campos.every((_, i) => !filtros[i] || valores(a, i).includes(filtros[i])),
      ),
    [dados, termo, filtros],
  );
  const limpar = () => {
    filtrar({});
    buscar('');
  };
  return (
    <>
      <header>
        <div className="wrap cab">
          <Marca />
          <div className="titulo">
            <div>
              <h1>Projeto Instrutor Monitor (PIM) — Painel Analítico de Resultados</h1>
              <span>
                {demo
                  ? 'Demonstração • Dados fictícios'
                  : perfil + ' • ' + (monitor?.total ?? dados.length) + ' estudantes'}
              </span>
            </div>
            <p>
              {pim
                ? 'Frequência SIG até 07/12/2026 • Oficinas pedagógicas e avaliações diagnósticas até 16/12/2026'
                : monitor
                  ? 'Indicadores da sua turma'
                  : 'Acompanhamento de frequência SIG • Oficinas pedagógicas e avaliações diagnósticas'}
            </p>
          </div>
          <div className="acoes">
            {!monitor && (
              <>
                <button onClick={limpar}>
                  <RefreshCcw />
                  Limpar filtros
                </button>
                {(demo || ['ADMIN', 'COORDENADOR'].includes(perfil)) && (
                  <button className="laranja" disabled={!lista.length} onClick={() => exportar(lista)}>
                    <FileDown />
                    Exportar CSV filtrado ({lista.length})
                  </button>
                )}
              </>
            )}
            <button onClick={sair} aria-label="Sair" title="Sair">
              <LogOut />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {monitor ? (
          <div className="cards monitor">
            <Card titulo="Inscritos" valor={monitor.total} nota="Sua turma" icone={<Users />} />
            <Card
              titulo="Com oficina"
              valor={monitor.comOficina}
              nota="Estudantes participantes"
              icone={<BriefcaseBusiness />}
            />
            <Card
              titulo="Avaliação diagnóstica"
              valor={monitor.comDiagnostica}
              nota="Estudantes avaliados"
              icone={<ClipboardCheck />}
            />
            <Card
              titulo="Origem pelo Forms"
              valor={monitor.formsSim}
              nota="Respostas afirmativas"
              icone={<CircleCheck />}
            />
          </div>
        ) : (
          <>
            <section className="box filtros">
              <button aria-expanded={aberto} onClick={() => abrir(!aberto)}>
                <strong>Filtros dinâmicos multidimensionais</strong>
                <span>
                  {aberto ? 'Recolher' : 'Exibir'} filtros {aberto ? <ChevronUp /> : <ChevronDown />}
                </span>
              </button>
              {aberto && (
                <div className="grade">
                  <label>
                    Buscar estudante ou turma
                    <div className="busca">
                      <Search />
                      <input
                        value={busca}
                        onChange={(e) => buscar(e.target.value)}
                        placeholder="Digite o nome do aluno ou nº da turma..."
                      />
                    </div>
                  </label>
                  {campos.map(([nome, todos], i) => (
                    <label key={nome}>
                      {nome}
                      <select
                        value={filtros[i] || ''}
                        onChange={(e) => filtrar({ ...filtros, [i]: e.target.value })}
                      >
                        <option value="">
                          {todos}
                          {i >= 9
                            ? ' (' + opcoes[i].filter((n) => n !== ausente).length + ' categorias)'
                            : ''}
                        </option>
                        {opcoes[i].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              )}
            </section>
            <Cartoes lista={lista} total={dados.length} />
            <nav aria-label="Áreas do painel">
              {abas.map((nome, i) => (
                <button key={nome} aria-pressed={aba === i} onClick={() => setAba(i)}>
                  {i + 1}. {nome}
                  {i === 4 ? ' (' + lista.length + ')' : ''}
                </button>
              ))}
            </nav>
            {!lista.length ? (
              <div className="box vazio">
                <h2>Nenhum estudante encontrado</h2>
                <button onClick={limpar}>Limpar filtros</button>
              </div>
            ) : aba < 2 ? (
              <Graficos lista={lista} aba={aba} oficinas={opcoes[8].filter((n) => n !== ausente)} />
            ) : (
              <Tabela key={JSON.stringify([aba, termo, filtros])} lista={lista} aba={aba} />
            )}
          </>
        )}
      </main>
      <footer>
        <div className="wrap">
          <span className="assinatura">
            <LogoSenac /> Projeto Instrutor Monitor (PIM)
          </span>
          <span>
            {demo ? 'Demonstração com dados fictícios' : perfil} • {monitor?.total ?? dados.length}{' '}
            estudantes
          </span>
        </div>
      </footer>
    </>
  );
}
