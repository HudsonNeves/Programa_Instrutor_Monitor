export type Aluno = {
  id: number;
  nome: string;
  turma: string;
  curso: string;
  local: string;
  periodo: string | null;
  falta: number | null;
  dias: string | null;
  instrutor: string | null;
  situacao: string | null;
  data: string | null;
  horario: string | null;
  oficinas: string[];
  barreiras: string[];
  defasagens: string[];
};
export type Indicadores = {
  total: number;
  comOficina: number;
  comDiagnostica: number;
  mediaFalta: number;
  formsSim: number;
};
export type Base = {
  dados: Aluno[];
  pim: boolean;
  demo?: boolean;
  perfil: string;
  monitor?: Indicadores;
};
export const atividade = (a: Aluno) =>
  a.oficinas.length
    ? a.data
      ? 'Oficina e avaliação diagnóstica'
      : 'Oficina'
    : a.data
      ? 'Avaliação diagnóstica'
      : 'Sem registro';
export const participa = (a: Aluno) => !!a.data || a.oficinas.length > 0;
export const situacao = (a: Aluno) => a.situacao || (a.data ? 'Realizada' : 'Sem registro');
export const fmt = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
export const dataBR = (v: string | null) => v?.split('-').reverse().join('/') || '—';
export const ausente = 'Não informado';
export const campos = [
  ['Local das aulas', 'Todos os locais', (a: Aluno) => a.local],
  ['Período da turma', 'Todos os períodos', (a: Aluno) => a.periodo],
  ['Dias da aula presencial', 'Todos os dias', (a: Aluno) => a.dias],
  ['Participou (≥ 1 ativ.)?', 'Todos', (a: Aluno) => (participa(a) ? 'Sim' : 'Não')],
  ['Curso', 'Todos os cursos', (a: Aluno) => a.curso],
  ['Nome do instrutor', 'Todos os instrutores', (a: Aluno) => a.instrutor],
  ['Atividade realizada', 'Todas as atividades', atividade],
  ['Situação avaliação diag.', 'Todas as situações', situacao],
  ['Oficina específica', 'Todas as oficinas', (a: Aluno) => a.oficinas],
  ['Defasagem de aprendizagem identificada', 'Todas as defasagens', (a: Aluno) => a.defasagens],
  ['Fator / barreira relatada', 'Todos os fatores e barreiras', (a: Aluno) => a.barreiras],
] as const;
export function valores(a: Aluno, i: number) {
  const v = campos[i][2](a);
  return Array.isArray(v) ? (v.length ? v : [ausente]) : [v || ausente];
}
export const ordenar = (lista: string[]) =>
  [...new Set(lista)].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
export function exportar(linhas: Aluno[]) {
  const csv = (v: unknown) => {
    const s = String(v ?? '').replace(/^([\s]*[=+@-]|[\r\n\t])/, "'$1");
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const rows = [
    [
      'Estudante',
      'Turma',
      'Curso',
      'Local',
      'Período',
      'Dias',
      'Instrutor',
      'Atividade',
      'Faltas (%)',
      'Oficinas',
      'Situação',
      'Data',
      'Horário',
      'Defasagens',
      'Barreiras',
    ],
    ...linhas.map((a) => [
      a.nome,
      a.turma,
      a.curso,
      a.local,
      a.periodo,
      a.dias,
      a.instrutor,
      atividade(a),
      a.falta === null ? '' : fmt(a.falta),
      a.oficinas.join(', '),
      situacao(a),
      dataBR(a.data),
      a.horario,
      a.defasagens.join(', '),
      a.barreiras.join(', '),
    ]),
  ];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob(['\uFEFF' + rows.map((r) => r.map(csv).join(';')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  link.download = 'PIM-estudantes.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
