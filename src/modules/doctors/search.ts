import { db } from '@/lib/db';
import type { Prisma } from '@prisma/client';

export type SearchParams = {
  specialty?: string; city?: string; modality?: 'IN_PERSON' | 'VIRTUAL'; verified?: boolean;
  maxFee?: number; insurance?: string; lat?: number; lng?: number; radiusKm?: number; q?: string;
};

export const haversineKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export async function searchDoctors(p: SearchParams) {
  const where: Prisma.DoctorWhereInput = {
    user: { active: true, emailVerified: true }, // perfil publicable sólo con email confirmado
    ...(p.specialty ? { specialties: { some: { specialty: { slug: p.specialty } } } } : {}),
    ...(p.city ? { locations: { some: { city: { contains: p.city, mode: 'insensitive' } } } } : {}),
    ...(p.modality === 'VIRTUAL' ? { modality: { in: ['VIRTUAL', 'BOTH'] } } : p.modality === 'IN_PERSON' ? { modality: { in: ['IN_PERSON', 'BOTH'] } } : {}),
    ...(p.verified ? { verification: 'VERIFIED' } : {}),
    ...(p.maxFee ? { consultationFee: { lte: p.maxFee } } : {}),
    ...(p.insurance ? { insurances: { some: { insurance: { id: p.insurance } } } } : {}),
    ...(p.q ? { OR: [{ user: { lastName: { contains: p.q, mode: 'insensitive' } } }, { user: { firstName: { contains: p.q, mode: 'insensitive' } } }] } : {}),
  };
  const docs = await db.doctor.findMany({
    where, take: 100,
    include: { user: { select: { firstName: true, lastName: true } }, specialties: { include: { specialty: true } }, locations: true, availability: { select: { id: true } },
      reviews: { where: { status: 'PUBLISHED' }, select: { qualityOfCare: true } } },
  });
  const origin = p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null;
  const rows = docs.map((d) => {
    const loc = d.locations[0];
    const distanceKm = origin && loc ? haversineKm(origin, loc) : null;
    const n = d.reviews.length;
    return { ...d, loc, distanceKm, ratingAvg: n ? d.reviews.reduce((a, r) => a + r.qualityOfCare, 0) / n : null, ratingCount: n };
  }).filter((r) => !origin || !p.radiusKm || (r.distanceKm != null && r.distanceKm <= p.radiusKm));
  rows.sort((a, b) => origin ? (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) : Number(b.verification === 'VERIFIED') - Number(a.verification === 'VERIFIED'));
  return rows;
}
