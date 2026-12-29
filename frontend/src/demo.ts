import type { Aluno, Base } from './dados';
const cursos = [
  'Técnico em Nutrição e Dietética',
  'Técnico em Segurança do Trabalho',
  'Técnico em Desenvolvimento de Sistemas',
  'Técnico em Desenvolvimento de Sistemas • Ensino Médio',
  'Técnico em Inteligência Artificial',
  'Aprendizagem em Serviços Administrativos',
  'Técnico em Administração',
  'Técnico em Marketing',
  'Técnico em Administração • Ensino Médio',
  'Técnico em Contabilidade',
  'Técnico em Segurança Cibernética',
  'Aprendizagem em Comércio',
];
const lacunas = [
  'Interpretação de textos',
  'Raciocínio lógico',
  'Matemática básica',
  'Escrita',
  'Comunicação',
  'Informática',
  'Organização de estudos',
  'Leitura',
  'Cálculo',
  'Expressão oral',
  'Trabalho em grupo',
];
const fatores = [
  'Transporte',
  'Horário de trabalho',
  'Acesso à internet',
  'Saúde',
  'Disponibilidade de tempo',
  'Rotina familiar',
  'Deslocamento',
  'Acesso a materiais',
  'Motivação',
  'Alimentação',
  'Acessibilidade',
  'Outros',
];
export function exemplo(): Base {
  const oficinas = Array.from({ length: 375 }, () => [] as string[]);
  let pos = 0;
  [39, 28, 51, 33, 58, 23, 121, 11].forEach((n, i) => {
    for (let k = 0; k < n; k++) oficinas[(pos++ * 29) % 207].push('Oficina ' + (i + 1));
  });
  const dados = oficinas.map((lista, i): Aluno => {
    const j = (i * 113) % 375,
      c = [60, 113, 160, 200, 240, 275, 301, 321, 339, 347, 353, 375].findIndex((v) => j < v);
    const aval = i < 19 || (i >= 207 && i < 213);
    const t = c * 3 + (j % 3);
    return {
      id: i + 1,
      nome: 'Estudante ' + String(i + 1).padStart(3, '0'),
      turma: 'PIM-' + (100 + t),
      curso: cursos[c],
      periodo: ['Matutino', 'Noturno', 'Vespertino', 'Vespertino'][t % 4],
      local: t === 1 ? 'CEMTN' : t === 10 ? 'Polo Brazlândia' : 'CEP',
      dias: [
        null,
        'Seg e Qui',
        'Seg e Sex',
        'Seg e Qua',
        null,
        'Seg, Qua e Sex',
        'Ter e Qui',
        null,
        'Ter, Qua e Qui',
      ][t % 9],
      instrutor: 'Instrutor ' + ((t % 12) + 1),
      falta: i >= 195 ? null : i < 10 ? 28 : i < 23 ? 22 : i === 23 ? 11.6 : 8.8,
      oficinas: lista,
      data: aval ? '2026-12-' + String(1 + (i % 16)).padStart(2, '0') : null,
      horario: aval ? '14:00' : null,
      situacao: aval ? 'Realizada' : 'Sem registro',
      defasagens: i < 312 ? [lacunas[i % 11]] : [],
      barreiras: i < 262 ? [fatores[i % 12]] : [],
    };
  });
  return { dados, perfil: 'Demonstração', pim: false, demo: true };
}
