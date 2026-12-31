# Contexto del proyecto: Data Vestimenta GT

Pega este documento al inicio de un chat nuevo, junto con el `.zip` más reciente del proyecto y el Excel `Panorama_Data_Vestimenta.xlsx`, para que Claude retome el trabajo sin tener que releer conversaciones anteriores.

## Sobre el negocio

Tienda de ropa de **segunda mano / retorno, premium, exclusivamente para mujer**, llamada **Vestimenta GT**. Las prendas son únicas (no hay múltiples unidades idénticas), y se agrupan en el sistema por **categoría + precio** (ej. código `BLUSA25` = "todas las blusas que se venden a Q25", sin importar que cada una sea distinta físicamente). Llega mercadería nueva aproximadamente una vez por semana.

## Sobre el sistema (Data Vestimenta)

- **Nombre del proyecto**: "Data Vestimenta" (antes se llamaba "Gestor de Apartados", que era su función original).
- **Stack técnico**: React + TypeScript + Vite, estilos con Tailwind (vía CDN en `index.html`, sin build de Tailwind). Reportes con `jspdf` + `jspdf-autotable` (PDF) y `xlsx` (Excel), todo en el navegador, sin servidor.
- **Base de datos**: Firebase Firestore (tiempo real).
- **Autenticación**: Firebase Auth (correo + contraseña).
- **Hosting**: Vercel, conectado a un repositorio de GitHub.
- **Flujo de actualización**: editar archivos localmente → GitHub Desktop (Commit → Push) → Vercel republica solo.
- **3 usuarios**: 1 dueña/administradora (rol `admin`) + empleada(s) de tienda (rol `employee`). Cada usuario puede tener un **alias** corto (ej. "Ana") en vez de mostrarse su correo completo en todo el sistema.
- Hay un `ErrorBoundary` general: si algo llegara a fallar en cualquier pantalla, se muestra un aviso con botón de recargar en vez de pantalla en blanco.

## Colecciones de Firestore actuales

- `reservations` — Apartados de clientes. Estado PENDING/PAID/CANCELLED/DELETED (soft-delete). Guarda `stockAllocations` (de qué lote se descontó el stock) y, desde Fase 2.5, `creditIssued`/`creditAmount` si al liberarse (por vencido) generó saldo a favor.
- `sales` — Ventas (tanto "Venta del día" rápida como "Venta detallada"). Cada venta: `items[]` (con descuento opcional por desperfecto), `payments[]` (**lista** de pagos — una venta puede combinar varios métodos: efectivo, tarjeta, transferencia, otro, o **saldo a favor**, este último ligado a un `customerId` real de la libreta), `quickEntry` (si vino del modo rápido), `stockAllocations`, estado COMPLETED/CANCELLED, y rastro de edición (`editedAt`/`editedByEmail`) si un admin la corrigió.
- `creditLedger` — **(Fase 2.5)** Bitácora inmutable de saldo a favor: cada vez que una clienta gana saldo (apartado vencido liberado) o lo usa (pagó una venta con saldo), o un admin hace un ajuste manual, queda un registro aquí. Nunca se edita ni se borra, solo se agregan filas.
- `inventory` — Catálogo de prendas: código, nombre del grupo, categoría (opcional), precio de venta. No guarda cantidad — el stock se calcula sumando los lotes.
- `customers` — Libreta de clientes (nombre + teléfono + código). Desde Fase 2.5 incluye `creditBalance` (saldo a favor disponible).
- `lots` — Lotes de mercadería recibida (código, etiqueta, fecha de entrada, cantidad ingresada/restante, verificación cruzada, y desde el **sistema de lotes por color**, `color?` — el color del ciclo asignado al registrar la entrega, ej. "ROSADO"; los lotes de antes de este sistema no lo tienen y siguen vendiéndose a precio normal).
- `lotColorSettings` — Documento único (ID `config`) con la configuración del **sistema de lotes por color**: `firstLotDate` (ancla el ciclo), `colors[]` (6 en uso + 2 de reserva, ej. ROSADO/ROJO/AMARILLO/PLATEADO/VERDE/AZUL), `daysToFirstDiscount`/`daysToFinalDiscount`/`daysToPullout` (días en tienda para cada etapa: normal → rebajado -15% → última oportunidad -30% → sacar de estantes), `roundTo`/`priceFloor` (redondeo a Q5, piso de Q35), `manualExceptions[]` (casos donde el redondeo normal no cuadra, ej. Q35 y Q40), `wholesalePrice`. **Cualquier usuario autenticado la puede leer** (la vendedora la necesita para que el precio con descuento salga automático al vender), pero solo `admin` puede cambiarla.
- `roles` — Un documento por usuario (ID = su UID de Firebase Auth): `role` (admin/employee), `email`, y opcionalmente `alias`. Solo editable manualmente desde la consola de Firebase.
- `editLogs` — Historial de correcciones a datos de apartados.
- `settings/garmentPrice` — **(visible SOLO para admin, dentro de la colección `settings`; no requiere reglas nuevas)** Historial de **Precio por prenda**: `entries[]` con `{id, price, effectiveDate, note?, createdByEmail, createdAt}`. Es UN precio general para todas las prendas; cada cambio se **agrega** como entrada nueva (nunca se edita ni borra). El costo de una venta usa el precio vigente en la fecha de esa venta (la entrada más reciente con `effectiveDate` ≤ fecha; si la venta es anterior a todas, se usa la más antigua).
- `expenseCategories` — **(Fase 3, visible SOLO para admin)** Catálogo de categorías de gasto, totalmente personalizable (ya no es una lista fija) — la usuaria puede crear una categoría nueva (ej. "Sticker") directamente desde el formulario de gastos, igual que se agrega una prenda nueva al inventario.
- `expenseTemplates` — **(Fase 3, visible SOLO para admin)** Plantillas de gastos recurrentes (ej. "Renta" todos los meses por un monto fijo). Cada mes el sistema muestra un botón **"Confirmar mes"** para registrar ese gasto con su monto (editable) y fecha, en vez de que se repita solo sin avisar o que se le olvide registrarlo a mano.
- `expenses` — **(Fase 3, visible SOLO para admin)** Gastos fijos/variables del negocio: `categoryId` (referencia a `expenseCategories`), `frequency` (fixed/variable), `amount`, `date`, `note?`, `templateId?` (si vino de confirmar una plantilla). Se pueden **editar** después de creados, no solo borrar y volver a crear.
- `settings` — **(Fase 3, visible SOLO para admin)** Un solo documento (ID `finance`) con: `cardCommissionPercent` (% del procesador de tarjeta, ej. Visa, solo aplica a tarjeta), `invoiceTaxPercent` (% de IVA de factura, aplica a tarjeta Y transferencia/depósito), `vendorCommissionPercent` (% que recibe la vendedora sobre la ganancia neta del periodo), y `unitCosts[]` (lista editable de costos por cada prenda vendida, ej. Planchado Q5.00, Empaque Q0.08 — no son gasto mensual, se multiplican por la cantidad de prendas vendidas). Todo editable en cualquier momento.

## Reglas de seguridad ya configuradas

Solo `admin` puede: eliminar apartados (soft-delete), eliminar lotes, corregir cantidades de lotes reportados con problema, **anular una venta**, y **editar una venta ya guardada**. Cualquier usuario autenticado puede: crear/editar apartados, registrar ventas, agregar prendas al catálogo, verificar/reportar lotes, editar su libreta de clientes.

**`expenseCategories`, `expenseTemplates`, `expenses` y `settings` (Fase 3) son de acceso exclusivo para `admin`** — a diferencia de las demás colecciones (que cualquier usuario autenticado puede leer), estas tienen `allow read, write` condicionado a `role == 'admin'`, para que una empleada no pueda ver costos, gastos ni rentabilidad, ni por pantalla ni forzando la base de datos por fuera.

`lotColorSettings` es la única colección "mixta": lectura abierta a cualquier usuario autenticado, escritura solo para `admin` — porque el precio con descuento se aplica también cuando vende la empleada.

Las reglas completas están en `GUIA_FIREBASE.md` dentro del proyecto (**Paso 14** tiene el bloque completo y más actualizado, con todas las colecciones hasta la fecha, incluyendo `lotColorSettings`; reemplaza la colección anterior `baleCosts`, que ya no se usa).

## Sistema de stock (descuento real, FIFO)

El stock se descuenta de verdad en cada apartado y cada venta, tomando primero el lote más antiguo de esa prenda (FIFO), dentro de una transacción de Firestore (evita que dos ventas simultáneas "vendan" la misma prenda dos veces, y valida que haya stock suficiente antes de guardar). Se devuelve automáticamente si se libera un apartado pendiente, se elimina uno que seguía pendiente, se anula una venta, o un admin edita una venta cambiando las prendas.

## Saldo a favor (Fase 2.5)

- Se genera **solo** cuando un apartado **vencido** (más de 15 días) se libera y ya tenía abono — ese abono no se devuelve en efectivo, se acredita como saldo a favor de la clienta. Si se libera antes de vencer, no genera saldo.
- Para pagar con "Saldo a Favor" en una venta, la clienta **debe** ya estar en la libreta (se busca por nombre/código en un panel lateral que muestra su saldo disponible).
- El saldo y su bitácora de movimientos se ven en la pantalla de **Clientes**; un admin puede hacer ajustes manuales ahí mismo.
- Si un admin anula o edita una venta que se pagó con saldo, ese saldo se le devuelve a la clienta.

## Pantalla de Ventas

Dos pestañas:
- **"Venta del día" (modo rápido, la que abre por defecto)**: una fila por prenda vendida (prenda, cantidad, método de pago, descuento opcional), sin necesidad de cliente. Cada fila se guarda sola en cuanto se completa. Incluye botón **"Pago combinado"** (aparte de los métodos sueltos y de "Saldo a favor") para dividir el pago de una línea entre varios métodos a la vez — no deja continuar hasta que la suma cuadre exacto con el total. Filtros de un clic arriba de la tabla: Todos / Efectivo / Tarjeta / Depósito / Otro / Saldo / Con descuento. La numeración de la columna "#" **reinicia en 1 cada día** (aunque por dentro cada venta sigue teniendo su propio correlativo global único), y las filas se muestran en orden ascendente (la más vieja del día arriba).
- **Historial de ventas** (antes "Venta detallada"): el formulario detallado se eliminó — ya no se registra el nombre de clienta en ventas de mostrador (solo en Apartados). Esa pestaña ahora es el historial completo, con filtro por rango de fechas (Desde/Hasta + atajos Hoy, Ayer, Esta semana, Este mes), total del rango y descarga a Excel. Editar/Anular sigue solo para admin.

Ambas pestañas permiten a un **admin editar o anular** cualquier venta ya guardada (ajustando stock y saldo automáticamente al editar).

## Reportes descargables (botón "Descargar Reporte" en Ventas)

- **Reporte del día**: PDF o Excel con cada venta del día — columnas separadas de Prenda, **Precio** (informativo, sin suma), Cantidad, Método(s), Descuento, Total, Vendió (con alias si existe). Al final hay una fila de totales alineada bajo cada columna (ej. "31 prenda(s)" bajo Cantidad), y arriba un resumen por método de pago que también cierra con su total.
- **Elegir días**: Excel con una fila resumen por cada día del rango elegido (fecha, # ventas, efectivo, tarjeta, depósito, saldo, descuentos, total), más fila de totales del rango.

## ⚠️ Corrección importante: zona horaria

Todo el sistema calculaba "hoy" usando la hora UTC en vez de la hora de Guatemala (UTC-6). Como consecuencia, las ventas hechas después de las 6:00pm quedaban fechadas como si fueran el día siguiente, y se mezclaban entre días en "Venta del día", el historial, y los reportes. **Ya está corregido en todo el sistema** (se agregó `getLocalDateStr()`/`isSameLocalDay()` en `utils.ts`, usado en vez de `toISOString()` en cualquier lugar donde se agrupa o filtra "por día"). Si en el futuro se agrega alguna pantalla nueva que filtre por día, hay que usar esas funciones y no `toISOString().split('T')[0]`.

## Paleta de colores

- Verde menta (principal): `#2bb297` / oscuro `#1a8a72`
- Fondo claro: `#e8f7f2`
- Dorado (acentos): `#c9a876`
- Vino/borgoña (alertas, eliminar): `#8c3a4b`
- Texto oscuro: `#2c3e42`

✅ Aplicada en todo el sistema. Nada pendiente aquí.

## Fases del proyecto

- ✅ **Fase 0**: Apartados (sistema original).
- ✅ **Fase 1**: Inventario + Lotes + rotación + verificación cruzada + libreta de clientes + menú lateral.
- ✅ **Fase 2**: Ventas directas + métodos de pago + descuentos por desperfecto + descuento real de stock (FIFO, transaccional).
- ✅ **Fase 2.5**: Saldo a favor por apartados vencidos, pagos combinados, "Venta del día" (modo rápido), editar/anular ventas (admin), reportes descargables (PDF/Excel), alias de usuario, y corrección de zona horaria.
- ✅ **Paleta de colores**: aplicada en todo el sistema.
- ✅ **Fase 3**: Costos + gastos fijos/variables + rentabilidad — pantalla nueva **"Finanzas"**, visible solo para `admin` (no aparece en el menú de una empleada). Incluye:
  - **Precio por prenda (reemplaza al catálogo de pacas y al costeo por sticker)**: el admin registra un precio general por prenda con la fecha desde la que rige; cada cambio queda en un historial (precio, fecha, quién, nota). El Resumen de rentabilidad multiplica ese precio por las prendas vendidas, usando el precio vigente el día de cada venta. Si aún no hay precio, el resumen avisa y no descuenta costo. Las colecciones antiguas `pacas` y `pacaReconciliations` ya no se leen (los datos viejos quedan en Firebase, se pueden borrar desde Ajustes).
  - **Gastos con categorías personalizables**: ya no hay una lista fija de categorías — se puede crear una categoría nueva (ej. "Sticker") directamente desde el formulario de gastos, igual que se agrega una prenda nueva al inventario. Cada gasto se marca como fijo o variable, y **se puede editar** después de creado (antes solo se podía borrar y volver a capturar).
  - **Plantillas de gastos recurrentes**: para gastos que se repiten cada mes (ej. Renta), se crea una plantilla una sola vez; cada mes aparece un botón **"Confirmar mes"** que registra ese gasto con su monto (editable, por si cambia) y la fecha — evita que se le olvide registrarlo o que se duplique solo sin que la usuaria se dé cuenta.
  - **Comisión de tarjeta**: % configurable en cualquier momento, oculto a empleada/clienta, usado solo para el cálculo interno de ganancia real.
  - **Preparación y empaque por prenda vendida** (Planchado, Empaque, Plástico/Etiqueta, etc.): se configuran como un monto Q por cada prenda vendida (no un gasto mensual suelto), editable cuando cambien de precio — el sistema los multiplica solo por la cantidad de prendas vendidas en el rango.
  - **IVA de factura**: % separado de la comisión de tarjeta, porque aplica tanto a pagos con tarjeta como con transferencia/depósito (ambos generan factura), mientras que la comisión de tarjeta solo aplica a tarjeta.
  - **Comisión de vendedora**: % editable (puede cambiar cada mes) que se calcula sobre la **ganancia neta** del periodo (ya descontados precio por prenda, costos por prenda, comisión de tarjeta e IVA). Nunca es negativa — si el periodo cierra en pérdida, la comisión es Q0.00. Se calcula **por separado para cada vendedora** según lo que ella vendió (usa `soldByEmail`/alias de cada venta), para cuando haya más de una.
  - **Resumen de rentabilidad** por rango de fechas, con la cadena completa: Ingresos → costo de la ropa (precio por prenda vigente × prendas vendidas) → preparación y empaque por prenda → comisión de tarjeta → IVA de factura → Ganancia neta → comisión de vendedora → gastos del periodo → Ganancia final. Incluye el desglose de comisión por cada vendedora. Todo descargable en Excel.
  - Este diseño nació de analizar el Excel manual que ya usaban (`EJEMPLO_GANANCIAS_Y_COMISION_VENDEDORA`), que calculaba lo mismo pero a mano, fila por fila, por "modalidad de pago", recontando artículos vendidos cada mes — y de una segunda vuelta de análisis sobre cómo se mezclan pacas distintas en un mismo lote semanal (identificadas con stickers de colores en la etiqueta física), que llevó a reemplazar la idea inicial de un solo "costo vigente" por el catálogo de pacas + costeo manual por rango de fechas descrito arriba. Queda pendiente, a futuro, automatizar este costeo con lector de código de barras (no es parte de esta fase).
- ✅ **Ajustes (reinicio de datos de prueba)**: pantalla nueva **"Ajustes"**, visible solo para `admin`, con un botón para borrar de un solo paso la información de movimiento (ventas, apartados, lotes, gastos, pacas, costeos por sticker, bitácora de saldo a favor, historial de ediciones, y opcionalmente clientas) sin tener que entrar a la consola de Firebase. Nunca ofrece borrar el catálogo de inventario, los usuarios/roles, ni la configuración financiera (settings, categorías/plantillas de gasto) — esas colecciones ni aparecen como opción. Pide escribir "BORRAR" más una confirmación extra antes de ejecutar. Pensado para repetirse: una vez al pasar de datos ficticios a un mes real de prueba, y otra vez al pasar de esa prueba a uso diario real. **Sí requirió actualizar las reglas de Firebase** (Paso 13 en `GUIA_FIREBASE.md`): `reservations`, `sales`, `editLogs` y `creditLedger` tenían `allow delete: if false` a propósito (para que nadie borrara una venta/apartado sin pasar por "anular"), así que se amplió a "false para todos, excepto admin" — el botón de Ajustes es, en la práctica, el único que usa ese permiso nuevo.
- ✅ **Lotes por color (rebajas automáticas por ciclo de colores)**: armado junto con la administradora en otra conversación de Claude, usando un Excel propio (`descuentos_tienda_final.xlsx`) como fuente de verdad del diseño. Reemplaza el viejo etiquetado "ENE03" por un ciclo de 6 colores (ROSADO, ROJO, AMARILLO, PLATEADO, VERDE, AZUL — con 2 espacios de reserva para el futuro) asignado automáticamente según la fecha de entrega. Cada lote pasa por 4 etapas según cuántos días lleva en tienda: normal (días 0-20) → "Precio rebajado" -15% (día 21) → "Última oportunidad" -30% (día 35) → "Sacar de los estantes" (día 42, solo un aviso visual — el admin decide a mano qué hacer con lo que sobra: mayorista, liquidación o donación). Los precios se redondean a múltiplos de Q5, nunca bajan de un piso de Q35, y hay excepciones manuales para los casos donde ese redondeo no cuadra (Q35 y Q40) — la tabla completa de precios (Q35 a Q200) del Excel de la administradora se verificó contra la lógica del sistema y coincide exactamente. En "Venta detallada" el precio con descuento se sigue aplicando **automático** (FIFO: el lote más antiguo con stock). En "Venta Nueva" (venta rápida) pasó a ser **manual** — ver el bullet de "Selección manual de lote" más abajo. Pantalla de configuración "Lotes por color" dentro de Inventario, solo para admin. Los lotes de antes de esta función no tienen color asignado y se siguen vendiendo a precio normal (sin rebaja automática) hasta que se registren de nuevo. **Sí requirió actualizar las reglas de Firebase** (Paso 14 en `GUIA_FIREBASE.md`): la colección nueva `lotColorSettings` es de lectura abierta a cualquier usuario autenticado (la vendedora la necesita para vender al precio correcto) pero de escritura exclusiva para admin — el único caso "mixto" entre todas las reglas del sistema.
- ✅ **Selección manual de lote en "Venta Nueva"**: en vez de que el sistema adivine por FIFO cuál lote se está vendiendo (lo cual puede no coincidir con la prenda física real, si hay lotes revueltos en el estante), ahora la vendedora elige a mano el lote/etiqueta de cada prenda (ej. "ROSADO 23/10"), comparándolo con la etiqueta física. Si el código solo tiene un lote con stock, se auto-selecciona solo (no le pide elegir algo obvio); si tiene varios, debe elegir uno antes de poder guardar la venta. El precio y el descuento automático se calculan según los días que lleve ESE lote elegido (no el más antiguo del sistema). El descuento automático del lote se muestra aparte del "Descuento adicional" manual (para desperfectos u otros casos), para no confundirlos ni borrar uno sin querer. El stock se descuenta exactamente del lote elegido, no por FIFO — `SaleItem` ahora tiene un campo opcional `lotId`; si no viene (ventas viejas o "Venta detallada", que sigue sin pedir lote), el descuento de stock sigue siendo FIFO como siempre. No requirió cambios en las reglas de Firebase (es un campo nuevo dentro de un documento que ya se podía escribir).
- ✅ **Mejoras de ventas y apartados (nov 2026)**:
  - **Venta Nueva**: el botón muestra un puntito "N pendiente(s)" si hay una venta a medias, y la ventana tiene "Descartar venta" (con confirmación). El Resumen muestra la fecha de hoy bajo "Ventas de Hoy" (ej. "Miércoles 25-Nov-26").
  - **Apartados con lote y precio congelado**: igual que en Venta Nueva, se elige el lote (automático si hay uno solo) y el precio se calcula con el descuento que tenga ese lote ESE día y se guarda en el apartado (`ReservationItem.pricePerUnit`, más `lotId`, `lotLabel`, `lotColor`, `basePrice`, `priceNote`). No se recalcula nunca: si el lote entra en descuento después, la clienta paga el precio congelado. El stock se descuenta del lote exacto y, si el apartado se libera, vuelve a ese mismo lote. Apartados viejos (sin lote) no se tocan. El admin puede corregir el precio congelado de un apartado pendiente ("✎ precio"); queda en `editLogs` con precio anterior y nuevo. No requiere cambios en reglas de Firebase.
  - **Menú**: orden Inicio, Ventas, Apartados, Inventario, Clientes (+ Finanzas y Ajustes para admin). La etiqueta Admin/Tienda pasó a la barra superior, junto a "Cerrar sesión".
- ⏳ **Pendiente transversal**: subir el logo real de la tienda a `public/logo.png` (hoy hay un ícono de respaldo tipo "bolsa").

## Cómo prefiere trabajar la usuaria

- No tiene experiencia previa en programación — instrucciones paso a paso, asumiendo que no sabe qué es una terminal, git, etc.
- Prefiere que Claude proponga y construya directamente, explicando el resultado, en vez de preguntar demasiado (salvo decisiones de negocio genuinamente ambiguas, donde sí vale la pena confirmar antes de construir).
- Cada entrega de código debe venir como un `.zip` completo del proyecto (no archivos sueltos), con instrucciones claras de qué reemplazar y si hay que tocar las reglas de Firebase.
- Reporta bugs probando el sistema real ya en producción (Vercel) — conviene siempre verificar que el build compile limpio antes de entregar.

- ✅ **Excel con estilo (nov 2026)**: todos los Excel (reporte del día con hojas "Resumen" y "Detalle", reporte por rango, historial de ventas, rentabilidad con hojas por vendedora y gastos, apartados) se generan con una plantilla compartida en `excelStyle.ts` (librería ExcelJS, descargada solo al pedir un Excel): logo `public/logo.png` arriba a la izquierda, título en 3 niveles, encabezados verdes, filas alternadas, total en verde claro, montos con formato Q (numéricos). Para cambiar colores o tamaño del logo se edita solo ese archivo. La importación de inventario sigue usando la librería `xlsx` (solo lectura).

- ✅ **Cierre del día + caja corriente (nov 2026)**: botón "Cerrar el día" en Ventas (junto a Venta Nueva). Se lleva una caja corriente: efectivo esperado = `openingCash` (lo que quedó en caja en el cierre anterior, `keptInBox`) + `cashSales` (pagos `cash` de ventas completadas desde el cierre anterior, aunque haya días sin cierre). La vendedora cuenta (`countedCash`), el sistema muestra Cuadra/Sobran/Faltan, y ella indica `sentToAdmin` (efectivo separado para enviar a la admin, ej. cada viernes; hay atajo "dejar el fondo y enviar el resto"); `keptInBox = countedCash - sentToAdmin` es la apertura del siguiente cierre. El primer cierre pide la apertura a mano. Se guarda en la colección `dailyClosings` (un doc por día, id = fecha `YYYY-MM-DD`; tipo `DailyClosing`; se puede actualizar el mismo día). Admin: panel "Cierres del día" en Ventas → Resumen (en caja, enviado en 30 días, NUEVO/visto, PDF por cierre) + globito rojo en el menú Ventas. El PDF del reporte del día vive en `reportPdf.ts` (`buildDayReportPdf`, `downloadPdf`, `sharePdf` con menú de compartir del celular y descarga como respaldo) y, si hay cierre, incluye el cuadre de caja al FINAL del PDF (con colores y líneas gruesas que separan los grupos de datos). **Requiere reglas nuevas** (Paso 15 de `GUIA_FIREBASE.md`). El reinicio de datos (Ajustes) también puede borrar los cierres.

- ✅ **Caja chica + Compras (nov 2026)**: "efectivo de apertura" se renombró a **Caja chica**. Nueva página `compras` (`PurchasesPanel.tsx`, colección `cashPurchases`, tipo `CashPurchase`; se anulan, no se borran). Caja esperada del cierre = `openingCash + cashSales − purchasesTotal` (`getPurchasesSince`, `getPettyCashSnapshot` en utils; `DailyClosing.purchasesTotal`). Finanzas suma las compras activas del periodo como gasto. **Requiere reglas nuevas** (Paso 16). El reinicio de datos también borra compras.

- ✅ **Apartados vencidos + abonos (nov 2026)**: abonos de apartados (`Reservation.payments`, siempre efectivo) suman a la caja del cierre (`DailyClosing.reservationCash`, `getReservationCashSince`). Al liberar un apartado VENCIDO (`releaseReservation` en App.tsx) las prendas pasan al lote más reciente (`getLatestColorDelivery`): se mueve `quantityRemaining` y `quantityIn` entre lotes y se guarda `Reservation.renewal` (lote nuevo, etapa, líneas con precio nuevo, `labelsDone`). `RenewalNotice` avisa al liberar; `RenewedItemsPanel` (Inventario) es el registro; `ReservationAlerts` (Inicio) + globitos en Apartados/Inventario. Finanzas: `AbonosApartadosCard` y `writeOffCredit` (ledger `WRITTEN_OFF`, cuenta como ingreso "Abonos no reclamados" en `ProfitabilitySummary`). Sin reglas nuevas.

- ✅ **Carga inicial de inventario (nov 2026)**: `InitialLoadPanel` (Ajustes) importa `Inventario_Inicial_Vestimenta.xlsx` (hojas Catálogo: Código/Nombre/Categoría/Precio; Lotes: Lote/Fecha de entrada/Código/Cantidad recibida/Cantidad actual/Nota). Lote "ANTERIOR" = sin color (stock del Excel del 21/10/26); los demás usan el color del ciclo. Productos = nombre + precio (código tipo `BLU-40`; joyas `A7`, y `A7-60` si la misma A tiene varios precios). Docs con `importId` para deshacer. El descuento por lote ya nunca sube un precio (Oferta Q15). Pendiente: ajustar "Cantidad actual" con lo vendido (se descuenta del lote más antiguo) y reimportar.

- ✅ **Interruptor de descuentos (nov 2026)**: `LotColorSettings.discountsStartDate` (Finanzas/Inventario → Lotes por color → Editar). Antes de esa fecha `getLotStage` devuelve siempre 'normal' (todo a precio normal, también oculta etapas de sacar/liquidar); desde esa fecha cada lote cuenta con su fecha real de entrada. Vacío = descuentos activos. `areLotDiscountsActive(settings)` en utils. Pestaña "Buscar por lote" en Inventario y cambio de precio de prendas (solo admin) en "Gestionar Base de Datos de Prendas".

- ✅ **Prendas sin color (nov 2026)**: **Oferta*, Pieza verano y Joyas (A#)** nunca llevan color ni descuento (`isNoColorItem`, `registerNoColorCodes`, `isNoColorCode` en utils). Al registrar mercadería (`StockEntryForm`) esas líneas van a un lote aparte **"SIN COLOR dd/mm"** (sin `color`); el precio (`getEffectivePriceForLot/Code`) las ignora aunque estén en un lote de color; el importador las pasa a "ANTERIOR" con aviso. "Pieza Q15" se fusionó con "Oferta Q15" (Pieza verano Q10 sigue aparte). **Corrección en apartados vencidos**: antes todas las prendas pasaban a UN solo lote (el más reciente de cualquier código); ahora cada prenda pasa al lote **de su mismo código** en la entrega de color más reciente (si ese código no tiene lote ahí, se crea uno nuevo con la misma etiqueta/fecha/color) y las prendas sin color vuelven a su lote. Sin reglas nuevas.

- ✅ **Descuento final 25% (dic 2026)**: el Excel de precios de la tienda (`descuentos_tienda_final_2.xlsx`, hoja Parametros B10) pasó el descuento final de 30% a 25%. El valor de fábrica `DEFAULT_LOT_COLOR_SETTINGS.finalDiscountPercent` es ahora 0.25 (primer descuento 15%, piso Q35, redondeo Q5, excepciones Q35→30/30 y Q40→35/30; se verificó que las 20 filas de la hoja Precios coinciden con el sistema). Si ya existe una configuración guardada en Firestore, conserva su valor hasta que la administradora lo cambie en Inventario → Lotes por color → Editar ("% descuento final"). Las etiquetas "Precio rebajado (-15%)" / "Última oportunidad (-25%)" (`getStageInfo(stage, settings)`) ahora salen de la configuración, no del texto fijo.

- ✅ **Entorno de pruebas (dic 2026)**: la usuaria ya tiene datos reales, así que las pruebas se hacen en una COPIA con su propio Firebase y su propio proyecto en Vercel (`GUIA_AMBIENTE_PRUEBAS.md`). Nace vacía; se llena con la carga inicial de Excel. Franja amarilla "ENTORNO DE PRUEBAS" (`components/EnvBanner.tsx`) que aparece solo si existe la variable `VITE_ENV_LABEL` (nunca se pone en el sistema real). Se agregó `vite-env.d.ts`. Sin reglas nuevas.

- ✅ **Orden por columnas y búsqueda por precio (dic 2026)**: en `InventoryCatalogTable` (Catálogo completo y Buscar por lote) cada título de columna se puede pulsar: ▲ menor a mayor → ▼ mayor a menor → orden normal. El orden normal por código ahora es "natural" (A1, A2, A10, A100). El buscador acepta precios (40, 40.00, Q40) y compara el precio exacto, además del texto en código/nombre/categoría; en un lote también compara el precio de hoy del lote. Probado con Playwright. Sin reglas nuevas.

## v27 – Ajustes para celular
- Inicio: accesos rápidos en orden Venta nueva, Cerrar el día, Ventas, Apartados…
- Selector de lote propio (LotPicker) con los colores de cada lote (el selector nativo del celular no los muestra).
- Búsquedas ignoran tildes (normalizeText en utils.ts).
- Clientes: botón "Agregar clienta" (nombre + teléfono de 8 dígitos) sin necesidad de apartado.
- Inventario cabe en el ancho del celular sin scroll horizontal (columnas con encabezados cortos en móvil).
- Cantidad en ventas/apartados: QtyStepper (se selecciona al tocar, botones − y +, tope por stock).
- Icono de la app: public/icon-*.png, apple-touch-icon.png y manifest.webmanifest (fondo verde #2bb297, logo negro). Para verlo hay que borrar y volver a agregar el acceso directo en el celular.

## v28
- Buscador del inventario: botón X para borrar; contador "N de M prendas" con N en negrilla.
- Saldos pendientes (Clientes): cada clienta se despliega y muestra sus apartados (prendas, lote, total, abonado, debe).
- Encabezado: botón de casa (Inicio) siempre visible junto a la insignia Tienda/Admin; "Cerrar sesión" pasó al final del menú lateral.
- App instalada: theme_color negro (barra superior/inferior); iconos "any" con M transparente (sin cuadro en la pantalla de carga); iconos maskable conservan fondo verde.
- v29: en Saldos pendientes el lote se muestra con su color (igual que en Apartados).
- v30: en el sitio de pruebas (VITE_ENV_LABEL) la app instalada se llama 'DV PRUEBAS' y tiene ícono amarillo (archivos en public-pruebas/, aplicados en vite.config.ts al compilar).
- v31: accesos rápidos de Inicio como mosaicos (2 por fila en celular, 3 en tablet, 6 en pantalla grande).

## v32 – Devoluciones (excepción a la política de no devoluciones)
- Nueva página "Devoluciones" (colección `returns`, regla en GUIA_FIREBASE Paso 20). La administradora la autoriza por llamada y la vendedora la registra directo (sin aprobación en el sistema; queda el campo 'quién autorizó'): clienta (existente o nueva con nombre + 8 dígitos), prenda, lote de origen, cantidad, lo que pagó c/u y motivo/quién autorizó.
- Al registrar: suma saldo a favor a la clienta (mismo `creditBalance`; método de pago "Saldo" ya existente, funciona en pago combinado), movimiento `EARNED_RETURN` en la bitácora y la prenda queda PENDING_REVIEW (no entra al stock).
- Administradora decide por prenda: volver a su lote (suma a quantityRemaining), lote nuevo hoy (color según fecha, o "SIN COLOR dd/mm" si es sin color) o desechar (con motivo).
- Cierre del día: línea "Devoluciones (saldo a favor)" y "Ventas netas"; no mueve la caja. Se guarda `returnsTotal` en el cierre.
- Finanzas: las devoluciones restan de ingresos; las prendas reingresadas recuperan su costo; las desechadas quedan como pérdida (costo ya contado). Pendiente: el Excel/PDF de rentabilidad todavía no incluye esas dos filas.
- Pendiente de decidir: si el saldo a favor vence (hoy no vence).

## v33 – Prendas dañadas sin clienta
- En Devoluciones, botón "Prenda dañada": sin clienta ni saldo; elige prenda, lote, cantidad (tope = lo que queda en el lote) y qué tiene dañada. Al reportar SALE del stock de su lote (quantityRemaining baja) y queda PENDING_REVIEW (ReturnRecord.kind = 'DAMAGE').
- Administradora: volver a su lote (suma de nuevo; sirve también para dejarla a la venta con "descuento adicional"), lote nuevo o desechar. Si desecha, Finanzas muestra "Pérdida por prendas dañadas" (costo por prenda + costos unitarios).
- Devoluciones de clienta piden "¿Quién autorizó?" (authorizedBy).

## v34
- Devolución de una prenda sin lotes (agotada, de antes de los colores): se ofrece "ANTERIOR" y al registrar se crea un lote ANTERIOR vacío (quantityIn 0) al que puede volver si se reingresa.
- Prenda dañada: solo se ofrecen prendas/lotes con unidades en el estante.
- Inicio: mosaico "Devoluciones" (con globito de pendientes para admin); resumen de apartados (Stats) compacto en una línea.
- v35: los lotes creados por devoluciones (ANTERIOR vacío y reingreso a lote nuevo) nacen ya verificados para no aparecer en 'Registro de Mercadería Recibida'.

## v36
- Clientes: ficha "Saldos a favor" (CustomerCreditCard) junto a "Saldos pendientes": clientas con creditBalance > 0, total, y al tocar cada una el detalle de movimientos (devoluciones con prenda y lote, usos en ventas, etc.). El botón "Gestionar Clientes" ya no se estira a lo alto (items-start).
- Todas las ventanas emergentes (cierre del día, editar venta, gestionar clientes, catálogo, mercadería, lotes, aviso de etiquetas, ver cierre) se cierran también al tocar fuera (onMouseDown sobre el fondo, igual que "Venta nueva"). Los diálogos de confirmación ya lo hacían.

## v37
- Nueva entrega de mercadería: el selector de prenda ahora es el GarmentPicker (buscador, orden alfabético, Joyas agrupadas al final y plegadas; hideStock porque ahí no importa el stock actual). La cantidad quedó en una segunda línea para que la lista abierta tenga todo el ancho.

## v38 — Ventas con fecha anterior + carga de ventas pasadas
- QuickSaleForm: "¿Es una venta de otro día?" (vendedora: ayer; admin: cualquier día pasado), motivo obligatorio, precios/etapa del lote calculados a esa fecha (parámetro `asOf` en utils), lotes que aún no habían llegado se excluyen. Sale.lateEntry {reason, registeredAt, registeredByEmail}.
- addSale: si ya existe cierre de ese día, se anota lateSalesCount/Total/Cash (increment) y se borra seenAt para que la admin lo vea. El cierre original no cambia; el efectivo tardío explica el sobrante de caja.
- PastSalesImportPanel (admin, sección Ventas): hoja "Ventas" del Excel, vista previa con errores por fila, importId + "Deshacer carga" (anula las ventas). Las cargas NO tocan los cierres.
- Plantilla: Plantilla_ventas_pasadas.xlsx. Sin reglas Firebase nuevas.

## v39 — Calendario de colores
- components/ColorCalendar.tsx: botón sobre "Lotes" en Inventario ("sigue ROJO 25/12") y ventana con las próximas 12 semanas (color, rango, fecha límite para tener etiquetas listas = 7 días antes). Usa la misma regla que getLotColorForDate (bloques de 7 días desde firstLotDate).

## v40 — Entrega en jueves que reemplaza la del viernes
- StockEntryForm: si la fecha es el último día del bloque de color (jueves), casilla "Esta entrega reemplaza la del viernes": color, etiqueta y entryDate (días en estante) pasan al viernes siguiente; Lot.receivedDate guarda la fecha real. `getNextColorBlockStart` en utils. Venta tardía/Excel usan receivedDate para saber si el lote ya había llegado. getWeeksInStore ya no da negativos.

## v41 — Joyas al final del catálogo
- InventoryCatalogTable: joyas (isJewelry) siempre al final del listado, también con orden por columna; se ven si se busca su código.

## v42 — Ventas web (solo admin)
- Colecciones webSales / webItems / webSettings (reglas admin-only, Paso 21). Listeners solo con role==='admin' (efecto de Fase 3). Página 'web' en Sidebar (sección Administradora).
- components/WebSalesPage.tsx: pestañas Ventas (formulario con prendas del catálogo web, envío none/included, pago combinado, datos de clienta opcionales sin guardar como clienta), Catálogo web (códigos terminan en "w", costo opcional), Costos web (por prenda, por pedido, comisión vendedora web 0%).
- utils: calculateWebProfitability (costo prenda = item.cost o Precio por prenda de tienda; tarjeta/IVA con FinanceSettings), getWebSaleTotal.
- Finanzas: fila "Ventas en línea" y suma a GANANCIA FINAL; Excel con 4 filas web. ClosingView (solo admin vía ClosingsPanel): bloque "Ventas en línea" y "Tienda + web". NO se agrega a dailyClosings ni al PDF (la vendedora los lee/genera).
- Sin descuento de inventario de tienda.

- v43: Ventas web: envío con textos claros (la clienta paga X, la mensajería cobra Y; total = prendas + envío) y selector de pago igual al de tienda (EF/TC/DEP + Pago combinado).

- v44: Ventas web: envío con un solo campo (lo que cobra la mensajería = suma al total); pestaña "Saldos a favor" web (coleccion webCredits, regla nueva en Paso 21), método "Saldo a favor" en venta web (único y combinado, transacción en addWebSale; anular restaura); tarjeta roja "Venta web" en Inicio solo admin que abre el formulario.

- v45: Filtros por método de pago (+Con descuento) en Historial de ventas; "Ventas en línea" renombrado a "Ventas web"; botones y icono de Ventas web en color vino como la tarjeta de Inicio.

- v46: Catálogo: aviso/bloqueo de código repetido (formulario y Excel), código sugerido (PREFIJO-PRECIO según la categoría; joyas A+siguiente número), nombre se completa con la categoría, lista de categorías existentes.

- v47: Catálogo: el código se crea automático (3 letras del nombre + precio; joyas A+siguiente), editable a mano con "Volver al automático"; label "Nombre de la prenda"; joyas sin nombre usan su código como nombre.

- v48: Código automático por palabra (3 letras por palabra: BLUDEP, SALBAN), usa el prefijo existente si el nombre ya está en el catálogo, y alternativa de consonantes (PNL) si el prefijo ya es de otra prenda.

- v49: Pago combinado muestra "faltan/sobran Q" (tienda y web); lote sin elegir se resalta en dorado con "Elige el lote para continuar" y aviso sobre el botón Guardar con los códigos que faltan.

- v50: Pago combinado: solo la casilla y su nombre activan el método (el resto de la fila ya no); "Suma actual" en texto normal y solo "faltan/sobran" en negrita (tienda y web).

- v51: Entrega de mercadería: casilla "Liquidación" por prenda -> lote sin color ("LIQUIDACIÓN dd/mm"), sin descuentos por días, precio fijo del código (ej. SUE-30).

- v52: Entrega de mercadería: contador de prendas en el título (suma de cantidades de las filas con prenda elegida).

- v53: Liquidación como "canasto": casilla Liquidación pide precio y crea/usa el código LIQ<PRENDA>-<precio> (nombre/categoría "Liquidación <prenda>"); los lotes de código sin color ya no se eligen al vender (venta sale del canasto, FIFO interno por addSale). Aplica también a Oferta/Joyas/Pieza verano. isNoColorItem incluye "liquidacion".

## v54 — Oferta siempre como canasto
- QuickSaleForm: `basket` ahora es verdadero si el código es de prenda sin color (`isNoColorCode`: Oferta, Liquidación, Pieza verano, joyas) aunque tenga lotes viejos con color (ANTERIOR, ROJO 30/10…). No se pide lote; disponibles = suma de todos los lotes; la venta descuenta con FIFO.

## v55 — Catálogo web: código automático
- WebSalesPage (CatalogTab): el código ya no se escribe; se arma con nombre + precio web ("Blusa" Q60 → BLU-60w). Usa el prefijo de la tienda si el nombre ya existe allí (o en el catálogo web), `buildCodePrefix`/`buildAltCodePrefix` si es nombre nuevo. Se puede editar a mano y hay "Volver al código automático". "Partir de una prenda de la tienda" ahora solo copia el nombre (el precio web se escribe aparte).

## v56 — Exhibir la próxima semana (26/12/2026)
- StockEntryForm: la casilla de "entrega en jueves" ahora está disponible cualquier día: "Empezar a exhibir la próxima semana". Color, etiqueta y entryDate pasan al inicio del siguiente bloque; receivedDate guarda la fecha real. Las prendas sin color (oferta, liquidación, joyas) conservan la fecha real.
- getLatestColorDelivery ignora entregas que aún no se exhiben (para apartados vencidos).
- Inventario muestra "Se exhibe desde el …" en lotes programados. Sin reglas Firebase nuevas.

## v57 — Dos fondos de efectivo (28/12/2026)
- Regla de la administradora: caja chica = fondo fijo Q1,000 (`PETTY_CASH_FUND` en utils); el efectivo de ventas se guarda aparte. Las compras salen del efectivo de ventas; si no alcanza, lo presta la caja chica y las ventas lo reponen.
- El total no cambió (keptInBox anterior + efectivo + abonos − compras = expectedCash); `splitCash` lo reparte. La vendedora cuenta los dos fondos; solo puede enviar efectivo de ventas.
- DailyClosing: campos nuevos fundAmount/fundExpected/salesExpected/fundCounted/salesCounted/fundKept/salesKept. Cierres viejos se muestran como antes. Sin reglas Firebase nuevas.

## v58 — Cierre del día simplificado (28/12/2026)
- Tres preguntas: ¿está la caja chica? (Sí/No), efectivo de ventas acumulado sin enviar, ¿entregas hoy? El detalle queda en "Ver cómo se calcula". Los conteos nunca se rellenan al actualizar. El primer cierre parte del fondo de Q1,000.

## v59 — Paquetes web en tienda (28/12/2026)
- Venta web: casilla "Se recoge en la tienda" (Ya pagó / Paga al recoger). Crea un doc en `packages` (regla en GUIA_FIREBASE Paso 22).
- Flujo: por enviar (admin) → enviado → recibido (vendedora) → entregado (cobro con EF/TC/DEP/Saldo/combinado; el saldo es el de clientas de tienda). Página "Paquetes", mosaico en Inicio y aviso en Inventario.
- No toca inventario, colores, ventas de tienda ni comisión. Cierre: bloque aparte "Paquetes web"; el efectivo va en sobre aparte (packagesCashKept/Sent).
- Finanzas: las ventas web "paga al recoger" cuentan al cobrarse (`getPaidWebSales`).

## v60 — Cerrar semana (28/12/2026)
- Se quitó del cierre del día la pregunta de entrega (y la casilla del sobre de paquetes).
- "Cerrar semana" (WeekCloseButton): rango de fechas, resumen por día (efectivo, compras, a enviar), sobre de paquetes, "Registrar envío". Colección `cashDeliveries` (regla Paso 23); admin puede anular. Lo enviado se resta por día (no se suma dos veces) y del siguiente cierre diario (`getDeliveredSince`, por fecha y hora).

## v61 — Iconos (29/12/2026)
- Paquetes y Cerrar semana usan iconos de línea (SVG) como el resto; sin emojis.

## Pendiente acordado (aún NO construido): costos por prenda
- La administradora pondrá costo c/u y casillas de gastos (planchado, empaque...) en cada prenda al registrar mercadería; joyas y oferta sin planchado. Costos guardados aparte (la vendedora no los ve), por lote; mismo código con costos distintos = promedio (provisional, a futuro código de barras). El costo debe seguir a la prenda al cambiar de lote.
- Comisiones: se pagan cada mes o 15 días y habrá que hacer "cierres de comisiones". Sin fecha de inicio: la usuaria avisará. Falta definir qué hacer con la mercadería ya cargada sin costo (precio general de respaldo o completar costos).

## v62 — Costos por prenda (29/12/2026) — reemplaza el "Pendiente acordado" de v61
- Al registrar mercadería: costo c/u obligatorio y casillas de gastos (de Finanzas). Por defecto: joyas ninguno; oferta/liquidación/Pieza verano sin planchado; ropa todos. Mismo código repetido en una entrega = un lote con promedio.
- Colección `lotCosts` (solo admin, Paso 24). `Lot.costLotId` hace que el costo siga a la prenda (renovación/devolución).
- Finanzas usa el costo del lote de cada venta (stockAllocations); sin costo, respaldo: precio por prenda + todos los gastos (como antes). Ventas web sin cambios. Tarjeta para corregir costos en Finanzas.
- Comisiones: aún sin fecha de inicio ni cierres.

## v63 — Orden de accesos rápidos (29/12/2026)
- Venta nueva, (Venta web admin), Cerrar el día, Cerrar semana, Ventas, Apartados, Inventario, Clientes, Devoluciones, Paquetes (icono corinto, fondo rosado).

## v64 — Sección "Cierres" (30/12/2026)
- Ventas → Resumen (admin): título "Cierres", tarjetas caja chica / enviado, y una sola lista con cierres de semana y del día, una línea cada uno (tocar para ver detalle). 7 visibles + "Ver todos" (los NUEVO nunca se ocultan).
- En la ventana "Cerrar semana" el historial se llama "Cierres de semana".
- v65: la vendedora también ve "Cierres" (solo consulta y PDF), dentro de Ventas → "Ver resumen del día".
- Pendiente de decidir: aviso NUEVO / "Marcar visto" para cierres de semana.

## v66 — Ojito en cierre de semana (30/12/2026)
- El detalle del cierre de semana tiene ojito (vista en pantalla), PDF y Anular (admin), igual estilo que el cierre del día.
