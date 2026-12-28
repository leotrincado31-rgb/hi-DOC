import { db } from '@/lib/db';
import { currentDoctor } from '@/modules/clinical/access';
import { PageTitle } from '@/components/Shell';
import { Form } from '@/components/ui';
import { ConfirmButton } from '@/components/ConfirmButton';
import { connectMp, disconnectMp } from '@/modules/mercadopago/actions';

export default async function MercadoPago() {
  const { doctor } = await currentDoctor();
  const acc = await db.mercadoPagoAccount.findUnique({ where: { doctorId: doctor.id }, select: { nickname: true, accountId: true, tokenLast4: true } });
  return (<><PageTitle title="Mercado Pago" sub="Cobrá consultas online. El dinero entra directo en tu cuenta; HI DOC! no lo recibe ni lo retiene. Mercado Pago aplica sus propias comisiones." />
    <div className="max-w-2xl space-y-4">
      {acc && <div className="card flex flex-wrap items-center justify-between gap-3"><div><b>Conectada: {acc.nickname ?? acc.accountId}</b><p className="text-sm text-slate-500">Access Token terminado en {acc.tokenLast4}</p></div>
        <ConfirmButton action={disconnectMp} id={acc.accountId} message="¿Desconectar Mercado Pago? Los pagos de links ya enviados dejarán de registrarse solos.">Desconectar</ConfirmButton></div>}
      {!doctor.consultationFee && <p className="rounded-xl bg-[#FFF1E6] px-3 py-2 text-sm text-[#B4540A]">Cargá el valor de tu consulta en <a className="font-semibold underline" href="/doctor/perfil">tu perfil</a> para que tus pacientes puedan pagar solos.</p>}
      <div className="card space-y-3"><h2 className="font-bold text-brand-900">{acc ? 'Cambiar de cuenta' : 'Conectar tu cuenta'}</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600"><li>Entrá a mercadopago.com.ar/developers y abrí «Tus integraciones».</li><li>Creá una aplicación de tipo pagos online (Checkout Pro).</li><li>Copiá el Access Token. Para probar, usá el de una cuenta de prueba.</li></ol>
        <p className="text-xs text-slate-500">El token permite operar sobre tu cuenta: pegalo sólo acá. Se guarda cifrado y no se vuelve a mostrar.</p>
        <Form action={connectMp} submit="Conectar"><div><label className="label" htmlFor="token">Access Token</label><input id="token" name="token" type="password" autoComplete="off" className="input" required /></div></Form></div>
    </div></>);
}
