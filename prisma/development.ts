import type { Prisma } from '@prisma/client';

export class DestinoBloqueado extends Error {}

export async function verificarDesenvolvimento(tx: Prisma.TransactionClient, url: string) {
  const [destino] = await tx.$queryRaw<{ branch: string | null }[]>`
    SELECT current_setting('neon.branch_id', true) AS branch
  `;
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);
  if (local && !destino.branch && !process.env.NEON_DEV_BRANCH_ID) return;
  if (!destino.branch || destino.branch === 'br-fancy-tree-bngv25bu' ||
      destino.branch !== process.env.NEON_DEV_BRANCH_ID) {
    throw new DestinoBloqueado('Escrita bloqueada. Confira a branch de desenvolvimento.');
  }
}
