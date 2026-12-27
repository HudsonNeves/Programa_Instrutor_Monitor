-- CreateTable
CREATE TABLE "Unidade" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Unidade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Curso" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Curso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Turma" (
    "id" SERIAL NOT NULL,
    "codigo" TEXT NOT NULL,
    "sala" TEXT,
    "periodo" TEXT,
    "unidadeId" INTEGER NOT NULL,
    "cursoId" INTEGER NOT NULL,

    CONSTRAINT "Turma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Estudante" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "veioPeloForms" BOOLEAN NOT NULL DEFAULT false,
    "riscoFalta" TEXT,
    "percentualFalta" DOUBLE PRECISION,
    "turmaId" INTEGER NOT NULL,

    CONSTRAINT "Estudante_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Competencia" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Competencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstudanteCompetencia" (
    "estudanteId" INTEGER NOT NULL,
    "competenciaId" INTEGER NOT NULL,

    CONSTRAINT "EstudanteCompetencia_pkey" PRIMARY KEY ("estudanteId","competenciaId")
);

-- CreateTable
CREATE TABLE "Barreira" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Barreira_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstudanteBarreira" (
    "estudanteId" INTEGER NOT NULL,
    "barreiraId" INTEGER NOT NULL,

    CONSTRAINT "EstudanteBarreira_pkey" PRIMARY KEY ("estudanteId","barreiraId")
);

-- CreateTable
CREATE TABLE "Oficina" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,

    CONSTRAINT "Oficina_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EstudanteOficina" (
    "estudanteId" INTEGER NOT NULL,
    "oficinaId" INTEGER NOT NULL,

    CONSTRAINT "EstudanteOficina_pkey" PRIMARY KEY ("estudanteId","oficinaId")
);

-- CreateTable
CREATE TABLE "Avaliacao" (
    "id" SERIAL NOT NULL,
    "tipo" TEXT,
    "observacao" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estudanteId" INTEGER NOT NULL,

    CONSTRAINT "Avaliacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Unidade_nome_key" ON "Unidade"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Curso_nome_key" ON "Curso"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Turma_codigo_key" ON "Turma"("codigo");

-- CreateIndex
CREATE INDEX "Estudante_turmaId_idx" ON "Estudante"("turmaId");

-- CreateIndex
CREATE INDEX "Estudante_riscoFalta_idx" ON "Estudante"("riscoFalta");

-- CreateIndex
CREATE UNIQUE INDEX "Competencia_nome_key" ON "Competencia"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Barreira_nome_key" ON "Barreira"("nome");

-- CreateIndex
CREATE UNIQUE INDEX "Oficina_nome_key" ON "Oficina"("nome");

-- CreateIndex
CREATE INDEX "Avaliacao_estudanteId_idx" ON "Avaliacao"("estudanteId");

-- AddForeignKey
ALTER TABLE "Turma" ADD CONSTRAINT "Turma_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Turma" ADD CONSTRAINT "Turma_cursoId_fkey" FOREIGN KEY ("cursoId") REFERENCES "Curso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Estudante" ADD CONSTRAINT "Estudante_turmaId_fkey" FOREIGN KEY ("turmaId") REFERENCES "Turma"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudanteCompetencia" ADD CONSTRAINT "EstudanteCompetencia_estudanteId_fkey" FOREIGN KEY ("estudanteId") REFERENCES "Estudante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudanteCompetencia" ADD CONSTRAINT "EstudanteCompetencia_competenciaId_fkey" FOREIGN KEY ("competenciaId") REFERENCES "Competencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudanteBarreira" ADD CONSTRAINT "EstudanteBarreira_estudanteId_fkey" FOREIGN KEY ("estudanteId") REFERENCES "Estudante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudanteBarreira" ADD CONSTRAINT "EstudanteBarreira_barreiraId_fkey" FOREIGN KEY ("barreiraId") REFERENCES "Barreira"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudanteOficina" ADD CONSTRAINT "EstudanteOficina_estudanteId_fkey" FOREIGN KEY ("estudanteId") REFERENCES "Estudante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EstudanteOficina" ADD CONSTRAINT "EstudanteOficina_oficinaId_fkey" FOREIGN KEY ("oficinaId") REFERENCES "Oficina"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Avaliacao" ADD CONSTRAINT "Avaliacao_estudanteId_fkey" FOREIGN KEY ("estudanteId") REFERENCES "Estudante"("id") ON DELETE CASCADE ON UPDATE CASCADE;
