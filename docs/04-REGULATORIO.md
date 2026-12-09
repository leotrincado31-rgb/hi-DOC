# Revisión regulatoria de HI DOC! (guía para llevar a un especialista)

> No soy abogado ni consultor regulatorio. Este documento ordena las preguntas y las normas a verificar; **las conclusiones las debe dar un profesional matriculado**. Las referencias normativas deben confirmarse en su versión vigente.

## 1. Tres frentes distintos
| Frente | Pregunta clave | Quién lo resuelve |
|---|---|---|
| **A. Software como producto médico (ANMAT)** | ¿Las funciones de apoyo clínico de HI DOC! AI hacen que el software sea un "producto médico" que debe registrarse? | Consultor regulatorio de productos médicos |
| **B. Datos de salud (Ley 25.326)** | ¿Cómo se protegen y se transfieren datos sensibles, también cuando el profesional usa su propia IA en otro país? | Abogado de datos personales |
| **C. Ejercicio de la medicina y telemedicina** | Historia clínica, consentimiento, receta electrónica, requisitos por provincia/colegio | Abogado de derecho de la salud |

## 2. Frente A — ANMAT
- Los programas con finalidad médica (diagnóstico, prevención, monitoreo, pronóstico, tratamiento) pueden ser **producto médico** aunque sean sólo software (concepto internacional: *Software as a Medical Device*, IMDRF).
- Agenda, turnos, videollamada, historia clínica como repositorio, certificados: en principio **gestión**, no producto médico.
- **Transcripción y borrador de historia clínica**: es documentación; riesgo regulatorio bajo.
- **Diferenciales, estudios y alarmas sugeridos**: es la zona gris. Influye en la conducta clínica; depende de cómo se presente (apoyo que el médico puede revisar y entender vs. recomendación opaca), del riesgo y de la clasificación que determine ANMAT.
- Cómo está diseñado hoy para reducir el riesgo: sugiere, no decide; muestra el fundamento y las fuentes recuperadas; el médico acepta/rechaza; no receta ni modifica la HC; todo queda auditado.
- **Fuentes verificadas (búsqueda web, material secundario; falta leer los textos oficiales completos):**
  - ANMAT regula medicamentos **y también productos médicos** ([ANMAT – Productos Médicos](https://www.argentina.gob.ar/anmat/regulados/productos-medicos)).
  - La [Disposición 9688/2019](https://www.argentina.gob.ar/normativa/nacional/norma-332646/texto) es el régimen **general** de inscripción de productos médicos Clase I a IV; **no es específica de software** (corrijo una imprecisión previa).
  - Según un [análisis de estudio jurídico](https://abogados.com.ar/inteligencia-artificial-y-software-medico-en-argentina-desafios-regulatorios-para-el-regimen-de-productos-medicos/40131), la Disposición ANMAT 64/2025 habría incorporado la definición de *Software as a Medical Device* (Res. GMC 25/2021); el software con finalidad médica queda sujeto a clasificación por riesgo y registro. **Confirmar el texto vigente.**
  - ANMAT informó al [IMDRF](https://www.imdrf.org/sites/default/files/2024-10/Argentina%20%28ANMAT%29.pdf) que prevé guías de SaMD/aprendizaje automático; su estado actual debe consultarse en el sitio oficial.
- **Conclusión provisoria:** registrar o no depende del **uso previsto y las funciones**, no del hecho de ser software. Un producto de gestión/documentación probablemente no requiera registro; las sugerencias diagnósticas son lo que podría activarlo. Eso lo determina ANMAT o un consultor, no este documento.
- **Pasos**: (1) redactar el *uso previsto*; (2) pedir un encuadre/consulta formal a ANMAT o a un consultor; (3) si corresponde registrar: expediente técnico, gestión de riesgos, sistema de calidad (ISO 13485), evaluación clínica, ciberseguridad.

### Uso previsto propuesto (borrador para validar)
"HI DOC! AI es una herramienta de **documentación y apoyo a la decisión** para profesionales de la salud matriculados. Transcribe y estructura la información de la consulta y presenta información de referencia y listas de verificación para que el profesional la evalúe. **No emite diagnósticos ni indicaciones, no reemplaza el juicio clínico y no está destinada a pacientes ni a uso de emergencia.**"

### Estrategia por fases (recomendada)
1. **Lanzar** agenda, telemedicina, HC y **documentación asistida** (transcripción + borrador).
2. **Beta cerrada** con médicos y datos ficticios/consentidos, validando los checklists con especialistas.
3. **Habilitar** diferenciales/estudios sugeridos **después** del dictamen regulatorio. Se puede apagar por plan desde el panel admin sin tocar código.

## 3. Frente B — Datos personales (a verificar con el abogado)
- La **Ley 25.326** trata los datos de salud como **sensibles**: base legal, consentimiento, finalidad, seguridad y confidencialidad.
- **Registro de la base de datos** ante la AAIP (Registro Nacional de Bases de Datos).
- **Transferencia internacional**: enviar datos a proveedores de IA en el exterior requiere cumplir las condiciones de la ley y su reglamentación (países adecuados / cláusulas contractuales). Con BYOK, **el profesional contrata al proveedor**; HI DOC! debe aclarar roles (responsable/encargado) en los términos y en el consentimiento.
- HI DOC! ya aplica: minimización (seudonimización antes de enviar, transcripción borrada al firmar), cifrado, auditoría y consentimiento por consulta. No usa datos reales para entrenar modelos.
- **Retención**: la HC tiene plazos legales (Ley 26.529 y normas locales); definir política con el abogado.

## 4. Frente C — Telemedicina y HC
- **Ley 26.529** (derechos del paciente, historia clínica, consentimiento informado).
- **Ley 27.553** y su reglamentación (receta electrónica y teleasistencia): la integración con plataformas de receta electrónica y firma digital habilitadas es un desarrollo pendiente; hoy las recetas salen como constancia no oficial.
- Requisitos de **matrícula y telemedicina por jurisdicción y colegios profesionales**.

## 5. Qué llevar a la primera reunión
`docs/01-ARQUITECTURA.md`, `docs/03-HI-DOC-AI.md`, este documento, el borrador de uso previsto y el esquema de flujo de datos (quién envía qué a quién). Preguntas: ¿requiere registro ANMAT y de qué clase?, ¿qué leyenda y consentimiento mínimos?, ¿qué contrato con el proveedor de IA?, ¿cómo inscribir la base?
