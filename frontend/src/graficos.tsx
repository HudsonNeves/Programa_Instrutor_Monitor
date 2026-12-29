import {
  BarChart,
  Bar,
  Cell,
  CartesianGrid,
  PieChart,
  Pie,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ReactNode } from 'react';
import { atividade, participa, ordenar, ausente, type Aluno } from './dados';

const azul = '#004b8d',
  laranja = '#fb9418',
  claro = '#bad8f2';
const cores = ['#1d71b7', azul, laranja, '#cbd5e1'];
const tick = { fontSize: 11, fill: '#475773' };
const cortar = (texto: string, n = 24) => (texto.length > n ? texto.slice(0, n - 1) + '…' : texto);

export function Bloco({
  titulo,
  sub,
  children,
  classe = '',
}: {
  titulo: string;
  sub?: string;
  children: ReactNode;
  classe?: string;
}) {
  return (
    <section className={'box chart ' + classe}>
      <h2>{titulo}</h2>
      {sub && <p>{sub}</p>}
      {children}
    </section>
  );
}
type Serie = { nome: string; n: number; ativos?: number };
function Legenda({ itens }: { itens: [string, string][] }) {
  return (
    <div className="legenda">
      {itens.map(([cor, n]) => (
        <span key={n}>
          <i style={{ background: cor }} />
          {n}
        </span>
      ))}
    </div>
  );
}
function Barras({
  dados,
  horizontal = false,
  altura = 180,
  cor = azul,
  destaque = false,
  rotulo = 'Estudantes',
}: {
  dados: Serie[];
  horizontal?: boolean;
  altura?: number;
  cor?: string;
  destaque?: boolean;
  rotulo?: string;
}) {
  if (!dados.length) return <p className="vazio">Sem registros para os filtros selecionados.</p>;
  const dupla = dados[0].ativos !== undefined;
  const max = Math.max(...dados.map((d) => d.n));
  const raio: [number, number, number, number] = horizontal ? [0, 9, 9, 0] : [7, 7, 0, 0];
  const legenda = dupla && (
    <Legenda
      itens={[
        [cor, 'Inscritos'],
        [cor === claro ? azul : laranja, 'Participantes'],
      ]}
    />
  );
  const girar = !horizontal && !destaque;
  return (
    <>
      {horizontal && legenda}
      <div
        className="plot"
        style={{ height: horizontal ? Math.max(altura, dados.length * 30 + 45) : altura }}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={dados}
            layout={horizontal ? 'vertical' : 'horizontal'}
            margin={{ left: 0, right: 14, top: 12, bottom: 0 }}
            barGap={2}
          >
            <CartesianGrid stroke="#eaf0f7" vertical={horizontal} horizontal={!horizontal} />
            <XAxis
              type={horizontal ? 'number' : 'category'}
              dataKey={horizontal ? undefined : 'nome'}
              tick={{ ...tick, fontSize: girar ? 10 : 11 }}
              tickLine={false}
              allowDecimals={false}
              axisLine={{ stroke: '#dbe4ee' }}
              angle={girar ? -17 : 0}
              textAnchor={girar ? 'end' : 'middle'}
              height={girar ? 56 : 34}
              tickFormatter={(v) => cortar(String(v), girar ? 16 : 22)}
            />
            <YAxis
              type={horizontal ? 'category' : 'number'}
              dataKey={horizontal ? 'nome' : undefined}
              width={horizontal ? 175 : 36}
              tick={tick}
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => cortar(String(v), 26)}
              interval={horizontal ? 0 : 'preserveEnd'}
            />
            <Tooltip cursor={{ fill: '#edf5fc' }} contentStyle={{ borderRadius: 10, fontSize: 12 }} />
            <Bar
              dataKey="n"
              name={dupla ? 'Inscritos' : rotulo}
              radius={raio}
              maxBarSize={horizontal ? 11 : 48}
              fill={cor}
              isAnimationActive={false}
            >
              {destaque &&
                dados.map((d) => <Cell key={d.nome} fill={max && d.n === max ? laranja : cor} />)}
            </Bar>
            {dupla && (
              <Bar
                name="Participantes"
                dataKey="ativos"
                radius={raio}
                maxBarSize={horizontal ? 11 : 36}
                fill={cor === claro ? azul : laranja}
                isAnimationActive={false}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {!horizontal && legenda}
    </>
  );
}
function Pizza({ dados, anel = false }: { dados: Serie[]; anel?: boolean }) {
  return (
    <>
      <div className="plot" style={{ height: anel ? 270 : 170 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              nameKey="nome"
              dataKey="n"
              data={dados}
              outerRadius="96%"
              innerRadius={anel ? '60%' : 0}
              strokeWidth={2}
              isAnimationActive={false}
            >
              {dados.map((d, i) => (
                <Cell
                  key={d.nome}
                  fill={anel ? cores[i] : ['#1d71b7', '#003568', laranja, '#bacddd'][i % 4]}
                />
              ))}
            </Pie>
            <Tooltip contentStyle={{ fontSize: 12, borderRadius: 10 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {anel ? (
        <div className="chaves">
          {dados.map((d, i) => (
            <span key={d.nome} title={d.nome}>
              <i style={{ background: cores[i] }} />
              <em>{d.nome}</em>
              <b>{d.n}</b>
            </span>
          ))}
        </div>
      ) : (
        <Legenda
          itens={dados.map((d, i) => [['#1d71b7', '#003568', laranja, '#bacddd'][i % 4], d.nome])}
        />
      )}
    </>
  );
}
export function grupos(lista: Aluno[], campo: (a: Aluno) => string | null) {
  const mapa = new Map<string, Serie>();
  for (const a of lista) {
    const nome = campo(a) || ausente;
    const d = mapa.get(nome) ?? { nome, n: 0, ativos: 0 };
    d.n++;
    if (participa(a)) d.ativos!++;
    mapa.set(nome, d);
  }
  return [...mapa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }));
}
function contagem(lista: Aluno[], campo: 'oficinas' | 'defasagens' | 'barreiras', nomes?: string[]) {
  const cont = new Map<string, number>();
  for (const a of lista) for (const nome of a[campo]) cont.set(nome, (cont.get(nome) ?? 0) + 1);
  return (nomes ?? ordenar([...cont.keys()])).map((nome) => ({ nome, n: cont.get(nome) ?? 0 }));
}
export function Graficos({ lista, oficinas, aba }: { lista: Aluno[]; oficinas: string[]; aba: number }) {
  if (aba === 1)
    return (
      <div className="grid par">
        <Bloco titulo="Defasagens de aprendizagem" sub="Estudantes por competência identificada">
          <Barras horizontal dados={contagem(lista, 'defasagens')} />
        </Bloco>
        <Bloco titulo="Fatores e barreiras" sub="Estudantes por barreira relatada">
          <Barras horizontal cor={laranja} dados={contagem(lista, 'barreiras')} />
        </Bloco>
      </div>
    );
  const atividades = [
    'Avaliação diagnóstica',
    'Oficina',
    'Oficina e avaliação diagnóstica',
    'Sem registro',
  ].map((nome) => ({ nome, n: lista.filter((a) => atividade(a) === nome).length }));
  return (
    <>
      <div className="grid topo">
        <Bloco
          titulo="Adesão por Oficina Pedagógica"
          sub="Número de estudantes participantes em cada oficina"
          classe="oficinas"
        >
          <span className="selo">Azul Institucional Senac</span>
          <Barras dados={contagem(lista, 'oficinas', oficinas)} altura={334} destaque />
        </Bloco>
        <Bloco
          titulo="Distribuição por Atividade Realizada"
          sub="Composição do engajamento entre os estudantes inscritos"
        >
          <Pizza dados={atividades} anel />
        </Bloco>
      </div>
      <div className="grid baixo">
        <Bloco
          titulo="Cursos: Total de Inscritos vs. Participantes Ativos no PIM"
          sub="Comparativo de estudantes inscritos e participação nas ações do projeto"
        >
          <Barras
            horizontal
            dados={grupos(lista, (a) => a.curso).sort((a, b) => b.n - a.n)}
            cor={claro}
            altura={370}
          />
        </Bloco>
        <div className="grid par">
          <Bloco titulo="Local das Aulas" sub="Inscritos vs. participantes">
            <Barras dados={grupos(lista, (a) => a.local)} cor="#65a6df" altura={160} />
          </Bloco>
          <Bloco titulo="Período da Turma" sub="Distribuição por turno">
            <Pizza dados={grupos(lista, (a) => a.periodo)} />
          </Bloco>
          <Bloco
            titulo="Dias da Semana das Aulas Presenciais"
            sub="Distribuição de inscritos e engajamento conforme a escala semanal"
            classe="largo"
          >
            <Barras dados={grupos(lista, (a) => a.dias)} cor={claro} />
          </Bloco>
        </div>
      </div>
    </>
  );
}
