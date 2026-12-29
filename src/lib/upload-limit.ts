/** Tamaño máximo de archivo. Vercel corta los pedidos de más de 4,5 MB, por eso allí es menor (ver next.config.mjs). */
export const MAX_UPLOAD_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 15);
export const TOO_BIG = `El archivo supera los ${MAX_UPLOAD_MB} MB`;
