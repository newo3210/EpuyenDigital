# Bitácora de decisiones del estudiante

> **Idioma:** Español (pedagógico).
> **Ubicación:** raíz del repo `STUDENT_DECISION_LOG.md`.
> Se actualiza cada vez que se cierra un módulo o un cambio de OpenSpec.

**Última actualización:** 2026-12-25  
**Change relacionado:** `openspec/changes/vercel-shared-build` (el build del panel en Vercel) y `openspec/changes/prod-schema-bridge` (puesta al día del esquema de producción). Los changes de conocimiento siguen sin archivar hasta el OK humano.

## Build del panel (2026-12-25)

Vercel compilaba `@epuyen/shared` y fallaba porque no encontraba los tipos de Node. Un `npm ci` corrido dentro de `apps/web` instala el workspace web y deja afuera las devDependencies de la raíz, entre ellas `@types/node`. El mismo comando en la raíz sí las instala y el compilado de shared termina bien.

Después de ese paso, `next build` todavía fallaba. Los componentes de cliente importan `@epuyen/shared`, y ese barrel exportaba el cifrado de credenciales, que usa `node:crypto`. El hook de errores también hasheaba el digest con `node:crypto`. El cifrado quedó en `@epuyen/shared/credentials`, solo para código de servidor. El digest de error usa Web Crypto y conserva el mismo prefijo de letras.

`next build` también typechequea `vitest.config.ts` y los tests, así que el install del panel tiene que dejar `vitest` y `@vitejs/plugin-react`. Dos links del catálogo pasaron a `next/link` porque el lint del build los rechazaba.

El preview de Vercel también necesita `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Esas dos variables públicas quedaron disponibles en Preview, reutilizando los valores de Production. La clave de service role y `AUTH_ORG_SLUG` siguen solo en Production.

Esto no cambia la base. El worker publicado sigue llamando a `complete_animal_registration` con `p_area_id`.

## Puente de esquema a producción (2026-12-24)

La base de producción se había quedado en el esquema de Inspectoría. `main` siguió con otra cadena de migraciones: la tabla `areas` de producción exige `slug` y no tiene `is_default`, así que la migración de áreas de `main` no podía crear el índice del área por defecto.

El puente no borra filas. Agrega las columnas que faltan, deja Inspectoría con su mismo id y crea Mesa de Entrada como área por defecto. Los mensajes, ciudadanos, animales y jobs siguen. El estado de la línea pasa de `active` a `disconnected`, que es el vocabulario de la migración del canal. El panel de `main` mira `connection_state`.

No se volvieron a meter en `main` los siete archivos de Inspectoría: esos archivos obligan `username` en `profiles`, y los tests actuales insertan perfiles sin ese dato. El historial de producción ahora coincide con los archivos de `main`. Las columnas y funciones de Inspectoría siguen en la base.

Esto actualiza el esquema. El worker publicado todavía llama a `complete_animal_registration` con `p_area_id`.

## Extracción por página (2026-12-24)

Poppler `pdftotext -layout` sigue siendo el extractor. Cada página del PDF queda en `extracted_pages`, también cuando no tiene texto. Un archivo mixto puede quedar `ready` si alguna página se puede revisar; la página vacía se muestra en la consulta para que el personal la compare con el original. Si ninguna página tiene texto, la extracción falla cerrado y no se inventa contenido. `extraction_status=ready` no publica una ficha. El OCR de archivo sigue fuera de este cambio.

## Fichas institucionales (2026-12-24)

El archivo original se conserva. El texto extraído y la transcripción manual son fuentes aparte: pegar un texto al lado de un PDF no reemplaza el archivo. La extracción usa Poppler `pdftotext -layout`, elegido en el benchmark D4 con ordenanzas y resoluciones reales. Si el PDF no tiene capa de texto, o si falta el extractor, el sistema falla cerrado y deja el original.

El personal puede abrir un documento del catálogo y leer el original junto al texto extraído sin crear una ficha. `index_status` sigue siendo solo el estado de procesamiento (`pending`, `indexing`, `ready`, `failed`). Publicar es otra escalera: `draft`, `in_review`, `observed`, `published`, `expired`, `archived`.

Publica un admin, o el referente del área dueña. Operadores y soporte no publican. El WhatsApp del vecino responde solo con fichas publicadas, vigentes y de audiencia ciudadana, y solo si el documento citado es orientación pública. Si no hay ficha, aclara o deriva. No vuelve a buscar fragmentos. El asistente interno sí puede usar fichas operativas y fragmentos permitidos.

El escaneo masivo, el OCR de archivo y la copia digital fiel quedan en otra línea. Esta evolución extrae lo que hace falta para consultar y armar fichas. Si el ingreso de documentos afecta la latencia de atención, se aísla el proceso antes de subir el volumen. El worker registra la duración de cada indexación.

---

## Audiencia del conocimiento (2026-12-02)

Hay un solo corpus. El vecino por WhatsApp es `citizen`: solo ve orientación pública, con frases cortas y en español institucional, y casi nunca recibe un archivo. El personal del panel es `operator`: puede leer documentos internos de su área o compartidos, y vincular un archivo a una nota o tarea. Eso no manda un WhatsApp.

El filtro ocurre en SQL antes del modelo. El modelo no decide quién puede ver un documento. No hay ajuste de pesos (fine-tuning). Si faltan `LLM_CHAT_BASE_URL` o la clave, el sistema responde con el texto recuperado. LM Studio u otro servidor compatible con OpenAI se configura con esas variables. El chat no exige `json_object`: lee el JSON del texto de la respuesta. Los embeddings guardados miden 1536. Si el vector falla o mide otra cosa, el texto igual queda indexado y se puede buscar por similitud de palabras.

Un operador autenticado no puede hacer `SELECT` directo de `knowledge_chunks`. El cuerpo de un documento interno o restringido tampoco es legible para toda la organización: la política de lectura usa la misma regla de audiencia. Listar y buscar sigue siendo por funciones `SECURITY DEFINER`.

Tampoco puede hacer `SELECT` directo de `bot_runs`. El hilo muestra solo corridas `citizen` mediante `list_bot_runs`. El borrador del asistente (respuesta y fuentes, que pueden citar un texto interno) se lee con `list_operator_assistant_runs`: lo ve quien lo pidió, y también admin o soporte de la misma organización. Otro operador que abre la misma conversación no lo recibe.

El archivo subido vive en el bucket `knowledge-docs`. El worker lee ese bucket. Si el envío al vecino corresponde, descarga los bytes y se los pasa a Evolution. La ruta del storage no se trata como un archivo del disco. El compositor puede indicar el id de un documento público; el servidor arma el trabajo desde la fila y rechaza un archivo interno.

---

**Change anterior:** `chatbot-llm` (2026-11-08)

---

## 1. Resumen de la decisión

Se implementa el **núcleo del canal WhatsApp** (WA-01..12 a nivel canal) antes de la cola de Mesa de Entrada. Aparecen `conversations`, secretos cifrados de línea, webhook endurecido, composer mínimo y persistencia de estados de entrega. El registro de mascotas de Inspectoría sigue en la misma línea; el área por defecto de la línea apunta a Mesa de Entrada.

Decisiones de diseño de este change (D1–D8):

| Id | Decisión | Por qué |
|---|---|---|
| D1 | Crear `conversations` ahora (claim después) | El inbox necesita hilos; no bloquear el canal |
| D2 | Evolucionar `messages` hacia adelante (`conversation_id`) | No romper el log del bot de mascotas |
| D3 | Cifrar API key + webhook secret con `CREDENTIALS_ENCRYPTION_KEY` | Sin fallback a service role (bug del CRM) |
| D4 | `default_area_id` de la línea → Mesa de Entrada | Un solo número compartido Mesa + Inspectoría |
| D5 | Ubicación solo en el mensaje | No pisar GPS de mascotas en `citizens` |
| D6 | Composer mínimo en `/inbox` | Evitar página throwaway; claim queda fuera |
| D7 | Portar normalización/send_mode desde seguros con correcciones | Media, `@lid`, fromMe, secreto obligatorio |
| D8 | Convivencia con `process-inbound` | Idempotencia `(line_id, external_id)`; media download idempotente |

Secuencia WA → inbox: este change deja hilos + mensajes + área default; `mesa-entrada-inbox` agrega claim, delegación, mapa de consulta, ticks UI y RLS por área.

## 2. Mapa de flujo de datos

### 2.1 Webhook entrante

```text
WhatsApp → Evolution → POST /api/webhooks/evolution
  → normalize (ignora grupos/broadcast/newsletter; resuelve @lid; fromMe)
  → verifica secreto de la línea (sin secreto = rechazo)
  → upsert ciudadano stub + conversation (área default)
  → inserta message idempotente
  → encola process_inbound (+ download_media si hay media)
  → messages.update → actualiza delivery_status
```

### 2.2 Composer saliente

```text
Operador → /inbox/[id] → sendComposerTextAction
  → decideSend(send_mode de la org)
  → dry_run / allowlist bloqueado: persiste sin Evolution
  → production: sendText Evolution + message outbound
```

### 2.3 Admin de líneas

```text
Admin → /settings/lines
  → guarda línea (RLS) + secretos cifrados (service role)
  → Probar conexión → status connected/disconnected/error
```

## 3. Justificación de arquitectura limpia

- La ruta del webhook solo normaliza y orquesta; no habla con LLM ni descarga media.
- Casos de uso (`createLine`, `sendOperatorText`, `testLineConnection`) concentran reglas.
- Repositorios e infraestructura (Supabase, Evolution, AES) no conocen copy de UI.
- Contratos Zod en shared/web delimita webhook, ACK, composer y líneas.

## 4. Control de salida / secretos

- Secretos nunca vuelven a la UI en claro (solo flags “ya configurado”).
- Logs no imprimen API keys ni webhook secrets.
- `send_mode` es el único interruptor que permite o bloquea Evolution.

## 5. Glosario breve

| Término | Significado |
|---|---|
| Línea | Instancia Evolution + teléfono municipal |
| Conversación | Hilo único por org/línea/teléfono normalizado `549…` |
| fromMe | Mensaje escrito desde el teléfono de la línea (sale como outbound) |
| dry_run | Modo que persiste el intento y no llama a Evolution |
| Mesa de Entrada | Área default del canal compartido |
| Tomar (claim) | El primer operador que puede ver un hilo sin dueño se lo queda y pausa el bot |
| Delegar | Pasa el hilo a una persona o a un área, con nota, y espera aceptación |
| Horario hábil | Minutos de SLA que solo corren de lunes a viernes 08:00–14:00, salvo feriados |
| Reapertura | Un mensaje nuevo del vecino sobre un hilo resuelto lo vuelve a la cola, sin dueño |

## 6. Historial reciente

- 2026-11-06: `areas-operators-admin` archivado.
- 2026-11-06: `whatsapp-channel-core` archivado.
- 2026-11-08: `mesa-entrada-inbox` archivado en `openspec/changes/archive/2026-11-08-mesa-entrada-inbox`. Specs vivas en `openspec/specs/inbox-queue`, `conversation-ownership` e `inbox-thread`.
- 2026-11-08: `pobladores-ficha` aplicado (POB-01..09). La ficha, la búsqueda y la unificación quedan en funciones de la base. Notas y tareas siguen para la fase siguiente.
- 2026-11-08: `pobladores-ficha` archivado en `openspec/changes/archive/2026-11-08-pobladores-ficha`. Specs vivas en `openspec/specs/citizen-profile`, `citizen-search` y `citizen-merge`.
- 2026-11-08: `tareas-notas-trazabilidad` aplicado (TSK + AUD). Tareas, notas selladas, contactos externos y exportación de caso.
- 2026-11-08: `tareas-notas-trazabilidad` archivado en `openspec/changes/archive/2026-11-08-tareas-notas-trazabilidad`. Specs vivas: `task-lifecycle`, `task-external`, `notes`, `case-export` (+ merge/timeline/inbound). Residual: menciones, `task_files`, live DB.
- 2026-11-08: `chatbot-llm` en apply. Dos jobs en la misma línea (`process_inbound` + `bot_reply`) para no romper Inspectoría. Confirmación antes de escribir campos del bot. Handoff ack una sola vez por episodio. Corpus admin + `bot_runs` visibles en el hilo.
- 2026-11-08: `chatbot-llm` archivado en `openspec/changes/archive/2026-11-08-chatbot-llm`. Specs vivas: `knowledge-base`, `bot-decision`, `bot-enrichment`, `bot-runs` (+ inbound/outbound/ownership/notes). Residual: embeddings, D6 write, PDF/STT real, live DB (`NO_DOCKER`).

## 7. Mesa de entrada — por qué las funciones son definer

El texto viejo del modelo de datos hablaba de security invoker. Si el invoker puede hacer UPDATE, cualquier operador que ve la fila puede escribirse como dueño. Si el invoker no puede hacer UPDATE, nadie puede tomar el hilo. Por eso las transiciones (`claim`, `delegate`, `accept`, `reject`, `move`, `resolve`, `set area`, `reopen`) son `SECURITY DEFINER` con `search_path = ''` y chequean `auth.uid()`, el rol y el área. El rol `authenticated` no inserta ni actualiza `conversations`, `messages` ni `conversation_events`.

`reopen_conversation` solo corre con service role, desde el webhook, y es idempotente por id de mensaje: un webhook duplicado no escribe un segundo `REOPENED`.

El SLA vive en SQL (`add_business_minutes` + trigger). El espejo de TypeScript sirve para los tests de calendario. Viernes 13:00 ART + 120 minutos hábiles (la ventana cierra a las 14:00) cae el lunes a las 09:00, no a las 10:00. Lunes 08:00 + 120 minutos sí es lunes 10:00.

## 8. Por qué el job de mascotas sigue

La línea compartida nace en Mesa de Entrada. Si `process_inbound` se apagara salvo cuando el área es Inspectoría, el registro de mascotas que ya está en producción dejaría de contestar. Cambiar el área a mano es una etiqueta humana. No cambia quién recibe el job.

## 9. Flujo de la cola

```text
Vecino → webhook → mensaje
  → si el hilo estaba resuelto: reopen (columna new, sin dueño)
  → igual se encola process_inbound
Operador → /inbox (orden SQL: sin dueño por entered_queue_at, después con dueño por último inbound)
  → tomar / delegar / aceptar / rechazar / mover / resolver / cambiar área
  → responder: ensure_owner_for_reply antes de persistir o llamar a Evolution
Soporte: lee toda la organización y no ve controles que mutan
```

## 10. Pobladores — DNI, guardia y unificación

El DNI no tiene una columna nueva. El registro de mascotas ya guarda el documento en `document_id`, y un segundo campo `dni` partiría el padrón en dos. En la pantalla la etiqueta es «DNI»; en la base sigue siendo `document_id`. El índice único es parcial: vale por organización cuando el documento no es null y la fila no fue unificada, así el registro que se descarta puede conservar el mismo número.

La guardia es un trigger `BEFORE UPDATE`. Si `field_sources` dice `manual` para una columna, cualquier escritor que no sea `update_citizen_profile` recupera el valor anterior. El worker de mascotas sigue mandando `full_name` y `document_id` con service role: si el campo está vacío, el trigger lo deja pasar; si un operador ya lo escribió, el valor manual queda. `whatsapp_push_name` no se copia a `full_name`.

Unificar no borra la fila. `merge_citizens` mueve teléfonos, conversaciones y mascotas a la ficha que se conserva, y deja `merged_into_id` en la otra. Borrar la fila rompería el historial y el índice de teléfonos. Una segunda unificación del mismo registro se rechaza. Soporte puede leer y buscar, y no puede guardar, registrar ni unificar.

## 11. Tareas y notas — por qué definer, externo y sello

Las transiciones de tarea repiten la lección del inbox: si `authenticated` puede hacer UPDATE, cualquiera que ve la fila se la puede asignar. Por eso `create_task`, `claim_task`, `delegate_task`, `complete_task` y el resto son `SECURITY DEFINER` con `search_path = ''` y `auth.uid()`. El historial es solo append.

Un teléfono de `external_contacts` no es un vecino. Si el webhook creara stub + conversación + `process_inbound`, el bot de mascotas le hablaría a un encargado municipal. Por eso se corta antes: comando de tarea, respuesta de ayuda o ack, y listo.

Las notas de auditoría se sellan (`sealed_at`, hash, método). Después de eso no hay UPDATE ni DELETE desde ningún rol de cliente: la prueba de lo que pasó tiene que sobrevivir a un operador curioso.
