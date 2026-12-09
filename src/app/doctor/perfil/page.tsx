import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { Form } from '@/components/ui';
import { updateProfile, uploadCredential } from '@/modules/doctors/actions';
const V = { UNVERIFIED: 'Sin verificar', PENDING: 'En revisión', VERIFIED: 'Verificado', REJECTED: 'Rechazado' } as const;
export default async function Perfil() {
  const { doctor } = await currentDoctor();
  const [creds, locs] = await Promise.all([db.doctorCredential.findMany({ where: { doctorId: doctor.id } }), db.location.findFirst({ where: { doctorId: doctor.id } })]);
  return (<><PageTitle title="Mi perfil profesional" sub={`Estado de verificación: ${V[doctor.verification]}`} />
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card"><h2 className="mb-3 font-bold text-brand-900">Datos públicos</h2>
        <Form action={updateProfile} submit="Guardar perfil">
          <div><label className="label">Presentación</label><textarea name="bio" defaultValue={doctor.bio ?? ''} rows={3} className="input" maxLength={1500} /></div>
          <div className="grid grid-cols-2 gap-3"><div><label className="label">Honorarios ($)</label><input name="fee" type="number" min="0" defaultValue={doctor.consultationFee ?? ''} className="input" /></div>
            <div><label className="label">Duración turno (min)</label><select name="slot" defaultValue={doctor.slotMinutes} className="input">{[15, 20, 30, 45, 60].map((m) => <option key={m}>{m}</option>)}</select></div>
            <div><label className="label">Modalidad</label><select name="modality" defaultValue={doctor.modality} className="input"><option value="BOTH">Presencial y virtual</option><option value="IN_PERSON">Presencial</option><option value="VIRTUAL">Virtual</option></select></div>
            <div><label className="label">Universidad</label><input name="university" defaultValue={doctor.university ?? ''} className="input" /></div></div>
          <div className="grid grid-cols-2 gap-3"><div className="col-span-2"><label className="label">Dirección del consultorio</label><input name="address" defaultValue={locs?.address ?? ''} className="input" /></div>
            <div><label className="label">Ciudad</label><input name="city" defaultValue={locs?.city ?? ''} className="input" /></div><div />
            <div><label className="label">Latitud</label><input name="lat" defaultValue={locs?.lat ?? ''} className="input" placeholder="-34.6037" /></div><div><label className="label">Longitud</label><input name="lng" defaultValue={locs?.lng ?? ''} className="input" placeholder="-58.3816" /></div></div>
          <p className="text-xs text-slate-500">Las coordenadas permiten aparecer en el mapa. (Geocodificación automática de direcciones: PLANIFICADO, requiere proveedor.)</p></Form></section>
      <section className="card"><h2 className="mb-1 font-bold text-brand-900">Verificación de credenciales</h2>
        <p className="mb-3 text-sm text-slate-600">Subí tu título, matrícula y certificados. Nuestro equipo los revisa y activa la insignia de perfil verificado.</p>
        <ul className="mb-3 space-y-1 text-sm">{creds.map((c) => <li key={c.id} className="rounded-lg bg-mist px-3 py-1.5">{c.label} · {c.reviewed ? '✓ revisado' : 'pendiente'}</li>)}</ul>
        <Form action={uploadCredential} submit="Enviar documentación"><input name="label" placeholder="Ej: Título de grado" className="input" required /><input name="file" type="file" accept="application/pdf,image/*" className="input" required /></Form></section></div></>);
}
