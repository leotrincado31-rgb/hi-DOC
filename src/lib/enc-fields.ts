/** Todas las columnas cifradas (modelo Prisma → campos). Si se agrega una columna *Enc, agregarla acá para que la rotación la cubra. */
export const ENC_FIELDS: Record<string, string[]> = {
  encounter: ['reasonEnc', 'presentIllnessEnc', 'historyEnc', 'examEnc', 'impressionEnc', 'planEnc', 'vitalsEnc'],
  aiSession: ['transcriptEnc'],
  doctorAiConfig: ['llmKeyEnc', 'sttKeyEnc'],
  user: ['totpSecretEnc'],
  appointment: ['invoiceTaxIdEnc'],
  mercadoPagoAccount: ['tokenEnc'],
};
