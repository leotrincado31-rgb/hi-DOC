import { PrismaClient } from '@prisma/client';
import { runtimeDbUrl } from './db-url';
const g = globalThis as unknown as { prisma?: PrismaClient };
const make = () => { const url = runtimeDbUrl(process.env.DATABASE_URL, !!process.env.VERCEL); return new PrismaClient(url ? { datasourceUrl: url } : undefined); };
export const db = g.prisma ?? make();
if (process.env.NODE_ENV !== 'production') g.prisma = db;
