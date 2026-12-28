export const DX_KINDS = ['PRESUNTIVO', 'CONFIRMADO', 'DIFERENCIAL'] as const;
export type DxKind = (typeof DX_KINDS)[number];
export type Dx = { label: string; kind: DxKind };
export const DX_LABEL: Record<DxKind, string> = { PRESUNTIVO: 'Presuntivo', CONFIRMADO: 'Confirmado', DIFERENCIAL: 'Diferencial' };
/** «Presuntivo» es el valor por defecto y no se aclara. */
export const dxText = (d: { label: string; kind: string }) => (d.kind === 'PRESUNTIVO' ? d.label : `${d.label} (${(DX_LABEL[d.kind as DxKind] ?? d.kind).toLowerCase()})`);
