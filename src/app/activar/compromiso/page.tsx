'use client';
import { Form } from '@/components/ui';
import { AuthShell } from '@/components/AuthShell';
import { Duty } from '@/components/staff/Duty';
import { acceptDuty } from '@/modules/staff/actions';

export default function Compromiso() {
  return (<AuthShell><div className="card"><h1 className="mb-4 text-xl font-bold text-brand-900">Compromiso de confidencialidad</h1><Form action={acceptDuty} submit="Aceptar y continuar"><Duty /></Form></div></AuthShell>);
}
