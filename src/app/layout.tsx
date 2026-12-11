import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
export const metadata: Metadata = { title: { default: 'HI DOC! — Salud digital', template: '%s · HI DOC!' }, description: 'Encontrá médicos, reservá turnos y hacé videoconsultas. Para profesionales: agenda, historia clínica y copiloto con IA.', icons: { icon: '/logo.svg' } };
export const viewport: Viewport = { themeColor: '#0A1930', width: 'device-width', initialScale: 1 };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es-AR"><body className="font-sans">{children}</body></html>;
}
