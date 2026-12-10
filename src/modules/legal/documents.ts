/**
 * Textos legales de HI DOC!, VERSIONADOS. Al cambiar un texto hay que subir LEGAL_VERSION: todos los usuarios
 * deberán volver a aceptar (gate en los layouts). ⚠️ BORRADOR REDACTADO SIN REVISIÓN LETRADA: antes del lanzamiento
 * debe revisarlo y aprobarlo un abogado matriculado (ver docs/07-LEGAL.md). Los textos no constituyen asesoramiento legal.
 */
export const LEGAL_VERSION = '2026-12-d1';
export type LegalDoc = { slug: string; title: string; intro?: string; sections: [string, string][] };

export const TERMS_PATIENT: LegalDoc = { slug: 'terminos-paciente', title: 'Términos y Condiciones del Paciente', sections: [
  ['1. Qué es HI DOC!', 'HI DOC! es una plataforma que conecta a pacientes con profesionales de la salud independientes para buscar profesionales, reservar turnos, realizar videoconsultas y conservar tu historia clínica digital. HI DOC! no presta servicios médicos ni es parte de la relación asistencial: la atención es responsabilidad exclusiva del profesional que elijas.'],
  ['2. No es un servicio de emergencias', 'La plataforma no sirve para urgencias. Ante una emergencia llamá al 107 (SAME) o concurrí a una guardia.'],
  ['3. Tu cuenta', 'Debés ser mayor de edad (o actuar por medio de tu representante legal) y brindar datos veraces, incluido un teléfono y un email de contacto. Sos responsable de la confidencialidad de tu contraseña; te recomendamos activar la verificación en dos pasos.'],
  ['4. Historia clínica y datos de salud', 'Los datos de salud son datos sensibles (Ley 25.326). Se almacenan cifrados y sólo acceden los profesionales que vos autorices al reservar un turno con ellos. Podés revocar ese acceso en cualquier momento desde «Privacidad y accesos». Tenés los derechos que reconoce la Ley 26.529 (confidencialidad, acceso a tu historia clínica y a copia de ella, consentimiento informado) y los de acceso, rectificación y supresión de la Ley 25.326, que podés ejercer escribiendo a la dirección de contacto de la plataforma. La conservación de la historia clínica por el profesional se rige por el plazo legal (10 años como mínimo).'],
  ['5. Telemedicina', 'Las videoconsultas se realizan a través de la plataforma sólo con tu consentimiento, que se registra. La videollamada no se graba. Las limitaciones de la atención a distancia (imposibilidad de examen físico) serán explicadas por el profesional.'],
  ['6. Inteligencia artificial', 'Algunos profesionales usan HI DOC! AI como herramienta de apoyo. Sólo se activa de forma manual por el profesional y con tu consentimiento específico. No toma decisiones clínicas: las sugerencias son revisadas por el profesional, que es el único responsable de diagnóstico y tratamiento. Los datos enviados a un proveedor de IA externo se des-identifican y se usan bajo la cuenta del profesional.'],
  ['7. Pagos y facturas', 'HI DOC! no procesa el pago de tus consultas al profesional: se acuerda directamente con él. Podés pedir factura al reservar; la emite el profesional por fuera de la plataforma (ARCA/AFIP) y la plataforma sólo registra que la solicitaste y si te la envió. HI DOC! no es responsable de su emisión.'],
  ['8. Opiniones', 'Podés opinar sólo sobre turnos que realmente tuviste. Las opiniones son anónimas de cara al público, no deben incluir datos personales ni de salud, y pueden ser moderadas.'],
  ['9. Responsabilidad', 'HI DOC! verifica la matrícula de los profesionales según el procedimiento descrito en la plataforma, pero no garantiza el resultado de ninguna atención. Hacemos esfuerzos razonables por mantener el servicio disponible y seguro, sin garantizar disponibilidad ininterrumpida.'],
  ['10. Cambios y ley aplicable', 'Podemos actualizar estos términos; si el cambio es relevante deberás aceptarlo nuevamente. Se rigen por las leyes de la República Argentina; competencia de los tribunales ordinarios de [JURISDICCIÓN A DEFINIR].'],
] };

export const HEALTH_CONSENT: LegalDoc = { slug: 'consentimiento-datos-salud', title: 'Consentimiento para el tratamiento de datos de salud', sections: [
  ['Responsable', 'El responsable del tratamiento de la base de datos es [RAZÓN SOCIAL / CUIT / DOMICILIO A COMPLETAR]. [N.º de inscripción en el Registro Nacional de Bases de Datos: A COMPLETAR].'],
  ['Finalidad', 'Gestionar tus turnos, permitir la atención del profesional que elijas, conservar tu historia clínica digital y enviarte avisos del servicio.'],
  ['Carácter facultativo y derechos', 'Brindar estos datos es voluntario, pero sin ellos no se puede prestar el servicio. Podés acceder, rectificar y suprimir tus datos y revocar este consentimiento (sin perjuicio de la conservación obligatoria de la historia clínica). La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, órgano de control de la Ley 25.326, atiende denuncias y reclamos por incumplimientos.'],
  ['Cesiones', 'Tus datos de salud sólo se comparten con los profesionales que autorices y con proveedores de infraestructura que actúan por cuenta de la plataforma bajo deber de confidencialidad. No se venden ni se usan para publicidad.'],
] };

export const CONTRACT_DOCTOR: LegalDoc = { slug: 'contrato-profesional', title: 'Contrato de uso para Profesionales de la Salud', intro: 'Este contrato regula el uso de HI DOC! por parte de profesionales independientes. Al registrarte lo aceptás de forma electrónica; queda registrado con fecha, versión e IP.', sections: [
  ['1. Naturaleza de la relación', 'Sos un profesional independiente: no existe relación laboral, de sociedad ni de representación con HI DOC!. HI DOC! te provee herramientas (agenda, videoconsulta, historia clínica, documentos, IA opcional). Sos el único responsable del acto médico.'],
  ['2. Matrícula y requisitos', 'Declarás tener título y matrícula habilitantes y vigentes en la jurisdicción informada, no estar inhabilitado ni suspendido, y te comprometés a informar de inmediato cualquier cambio. Podemos suspender tu perfil mientras no se verifique tu documentación o ante sospecha de falsedad.'],
  ['3. Historia clínica y confidencialidad', 'Sos responsable de la confección, guarda y confidencialidad de las historias clínicas de tus pacientes (Ley 26.529) y del secreto profesional. Sólo accedés a la información de pacientes que te autorizaron. Te comprometés a no ceder ni difundir datos de salud, a usar contraseñas robustas y a activar la verificación en dos pasos. Los registros firmados quedan inalterables; las correcciones se hacen por nueva entrada.'],
  ['4. Consentimiento del paciente', 'Debés obtener y registrar el consentimiento informado del paciente, en particular para telemedicina y para el uso de IA o transcripción de audio. No debés activar IA ni audio sin ese consentimiento.'],
  ['5. Inteligencia artificial (BYOK)', 'HI DOC! AI es una herramienta de apoyo, no un dispositivo de diagnóstico: no reemplaza tu criterio, no prescribe ni cierra diagnósticos. Revisás y sos responsable de todo lo que incorporás a la historia clínica. Si conectás tu propia cuenta de un proveedor de IA, sos responsable de tus términos con él (retención, entrenamiento, transferencia internacional de datos) y debés usar un plan que no retenga ni entrene con datos de pacientes.'],
  ['6. Telemedicina y recetas', 'Cumplirás la normativa de telemedicina y de recetas electrónicas aplicable. La plataforma genera documentos (certificados, indicaciones) con código de verificación; salvo que se indique lo contrario, no reemplazan la firma digital ni la receta electrónica oficiales.'],
  ['7. Planes y pagos', 'El plan Free y los planes pagos tienen los límites publicados. Las suscripciones se renuevan mensualmente, podés cancelar cuando quieras (el acceso continúa hasta el fin del período pagado). HI DOC! no interviene en el cobro de tus honorarios a los pacientes.'],
  ['8. Facturación a pacientes', 'Si un paciente solicita factura al reservar, te corresponde emitirla por fuera de la plataforma (ARCA/AFIP) y marcarla como enviada. Sos responsable de tus obligaciones fiscales.'],
  ['9. Opiniones', 'No podés pedir, comprar ni manipular opiniones. Podés responder y denunciar las que consideres indebidas; la decisión de moderación es de HI DOC!.'],
  ['10. Vigencia y ley aplicable', 'Rige mientras tu cuenta esté activa. Podemos actualizar el contrato; si el cambio es relevante deberás aceptarlo nuevamente. Ley argentina; tribunales de [JURISDICCIÓN A DEFINIR].'],
] };

export const DOCTOR_DECLARATIONS: [string, string][] = [
  ['matricula', 'Declaro bajo juramento que los datos de mi título y matrícula son verdaderos, que mi matrícula está vigente y que no tengo inhabilitación ni suspensión para ejercer.'],
  ['responsabilidad', 'Declaro que soy el único responsable de los actos médicos y del contenido de las historias clínicas que cargue, y que cumpliré el secreto profesional y la Ley 26.529.'],
  ['consentimiento', 'Me comprometo a obtener y registrar el consentimiento informado del paciente (incluido telemedicina, IA y audio) antes de usar esas funciones.'],
  ['ia', 'Entiendo que HI DOC! AI es sólo apoyo a mi criterio clínico, que no reemplaza mi decisión y que debo revisar todo lo que incorpore a la historia clínica.'],
];

export const PRIVACY: LegalDoc = { slug: 'privacidad', title: 'Política de Privacidad y Conservación de datos', sections: [
  ['Qué datos tratamos', 'Datos de cuenta (nombre, email, teléfono), datos de turnos, historia clínica y documentos que cargan los profesionales y pacientes, registros de auditoría de accesos y datos técnicos mínimos (IP, navegador) para seguridad.'],
  ['Seguridad', 'Contraseñas con hash, cifrado de notas clínicas a nivel de campo con rotación de claves, archivos en almacenamiento privado, accesos auditados, verificación en dos pasos, y copias de seguridad cifradas.'],
  ['Plazos de conservación', 'Historia clínica: mínimo 10 años (Ley 26.529); no se elimina por pedido de cuenta durante ese plazo, sólo se restringe su uso. Transcripciones de audio de IA: se eliminan al firmar la consulta. Registros de auditoría: se conservan para seguridad y para dar respuesta a reclamos. Mensajes de chat y señalización de videollamadas: se eliminan a los 30 días. Emails salientes: 180 días. Tokens y contadores técnicos: se eliminan al vencer. Cuenta sin actividad por 3 años: se anonimiza lo que no esté sujeto a conservación legal.'],
  ['Tus derechos', 'Acceso, rectificación, actualización y supresión (Ley 25.326), y acceso a la historia clínica y copia (Ley 26.529). Escribinos a [EMAIL DE PRIVACIDAD A COMPLETAR]; respondemos en los plazos legales (10 días corridos para acceso).'],
  ['Transferencias internacionales', 'Si usás funciones que dependen de proveedores en el exterior (hosting, email, IA conectada por el profesional), tus datos pueden almacenarse fuera de Argentina con proveedores que ofrezcan niveles de protección adecuados o bajo cláusulas contractuales.'],
] };
export const ALL_DOCS = [TERMS_PATIENT, HEALTH_CONSENT, CONTRACT_DOCTOR, PRIVACY];
