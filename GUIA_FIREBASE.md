# Guía: migrar el Gestor de Apartados a Firebase

Esta guía cubre la parte que solo tú puedes hacer (crear el proyecto en Firebase, activar la base de datos y crear los usuarios). Después de esto, copias los archivos de código que te dejo junto a esta guía.

---

## Paso 1: Crear el proyecto en Firebase

1. Entra a **https://console.firebase.google.com** con tu cuenta de Google.
2. Clic en **"Agregar proyecto"**.
3. Ponle un nombre, por ejemplo `gestor-apartados-boutique`.
4. Puedes desactivar Google Analytics (no lo necesitas para esto). Clic en **"Crear proyecto"**.

## Paso 2: Activar Firestore (la base de datos)

1. En el menú izquierdo, ve a **Compilación (Build) → Firestore Database**.
2. Clic en **"Crear base de datos"**.
3. Selecciona **"Iniciar en modo de producción"**.
4. Elige la ubicación del servidor. Cualquiera de EE.UU. (`us-central`, `us-east`) funciona bien y es la más cercana/rápida para Guatemala.
5. Cuando termine de crearse, ve a la pestaña **"Reglas"** (Rules) y reemplaza el contenido por esto (permite acceso solo a usuarios que iniciaron sesión):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

Clic en **"Publicar"**.

## Paso 3: Activar el login (Authentication)

1. En el menú izquierdo: **Compilación → Authentication**.
2. Clic en **"Comenzar"**.
3. En la lista de proveedores, elige **"Correo electrónico/contraseña"** y actívalo (el primer interruptor). Guardar.
4. Ve a la pestaña **"Users"** (Usuarios) y clic en **"Agregar usuario"**.
   - Crea un usuario para la administradora (ej. `administradora@tunegocio.com` + una contraseña).
   - Crea otro usuario para la dueña (ej. `duena@tunegocio.com` + otra contraseña).
   - Ambos podrán entrar al sistema; los dos ven y pueden usar la app (no hay roles distintos en esta primera versión — lo puedes agregar después si quieres que la dueña solo pueda "ver").

## Paso 4: Obtener las llaves de configuración

1. Clic en el ícono de engranaje (arriba, junto a "Project Overview") → **"Configuración del proyecto"**.
2. Baja hasta **"Tus apps"** y clic en el ícono `</>` (Web).
3. Ponle un apodo (ej. "gestor-web") y clic en **"Registrar app"**. NO marques "Firebase Hosting" (usaremos Vercel).
4. Te va a mostrar un bloque de código con valores como `apiKey`, `authDomain`, etc. **Cópialos**, los vas a necesitar en el Paso 5.

## Paso 5: Configurar tu proyecto local

1. Instala el paquete de Firebase en tu proyecto (en la terminal, dentro de la carpeta del proyecto):
   ```
   npm install firebase
   ```
2. Abre tu archivo `.env.local` y agrega estas líneas, reemplazando cada valor con lo que copiaste en el Paso 4:
   ```
   VITE_FIREBASE_API_KEY=tu_api_key_aqui
   VITE_FIREBASE_AUTH_DOMAIN=tu_proyecto.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=tu_proyecto_id
   VITE_FIREBASE_STORAGE_BUCKET=tu_proyecto.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
   VITE_FIREBASE_APP_ID=tu_app_id
   ```
   ⚠️ Este archivo nunca se debe compartir ni subir a GitHub (ya está en tu `.gitignore`, revisa que siga ahí).

3. Copia los archivos de código que te dejé:
   - `firebase.ts` → colócalo en la raíz de tu proyecto (junto a `App.tsx`)
   - `Login.tsx` → colócalo dentro de `components/`
   - `App.tsx` (el nuevo) → **reemplaza** tu `App.tsx` actual

4. Corre tu proyecto normalmente (`npm run dev`) y prueba iniciar sesión con uno de los usuarios que creaste en el Paso 3.

## Paso 6: Publicarlo gratis en internet (Vercel)

1. Sube tu proyecto a GitHub (si no sabes cómo, dime y te explico ese paso también).
2. Entra a **https://vercel.com**, crea cuenta gratis con tu GitHub.
3. Clic en **"Add New Project"**, selecciona tu repositorio.
4. En **"Environment Variables"**, agrega las mismas 6 variables del Paso 5 (las de `VITE_FIREBASE_...`).
5. Clic en **"Deploy"**. En un par de minutos te da un link tipo `gestor-apartados.vercel.app` que puedes compartir con la dueña.

---

Cuando tengas listo el Paso 1-4, avísame y revisamos juntos que todo esté conectado antes de publicarlo.

---

## Paso 7: Asignar roles (administrador / empleada) a tus 3 correos

Esto controla quién puede eliminar registros. Se hace directo en Firebase, sin tocar código.

1. Ve a **Firestore Database → pestaña "Reglas"** y reemplaza TODO el contenido por esto:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /roles/{uid} {
      allow read: if request.auth != null;
      allow write: if false;
    }
    match /reservations/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        request.resource.data.status != 'DELETED' ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin'
      );
      allow delete: if false;
    }
    match /inventory/{id} {
      allow read, write: if request.auth != null;
    }
    match /customers/{id} {
      allow read, write: if request.auth != null;
    }
    match /lots/{id} {
      allow read, create: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null;
    }
    match /editLogs/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if false;
    }
    match /sales/{id} {
      allow read, create: if request.auth != null;
      // Solo un admin puede anular una venta (equivalente a "eliminar" en apartados)
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if false;
    }
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if false;
    }
  }
}
```

Clic en **"Publicar"**. Esta regla es la que de verdad protege el sistema: aunque alguien intente forzar la eliminación desde fuera de la pantalla, Firebase lo rechazará si su correo no tiene rol "admin".

---

## Paso 8: Fase 2 — Ventas directas (colección `sales`)

Con la Fase 2 se agregó una colección nueva, `sales`, para las ventas de mostrador (las que no pasan por un apartado). **Ya está incluida en las reglas del Paso 7 de arriba** — si copiaste esas reglas completas, no necesitas hacer nada más aquí.

Si ya tenías las reglas del Paso 7 publicadas de antes y solo quieres agregar la parte nueva, entra a **Firestore Database → Reglas** y agrega este bloque dentro de `match /databases/{database}/documents { ... }` (junto a los demás `match`):

```
    match /sales/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if false;
    }
```

**Qué cambió en el sistema con la Fase 2:**

- Ahora **tanto los apartados como las ventas directas descuentan stock real** de los lotes de mercadería (antes, en Fase 1, el stock nunca se restaba automáticamente). El descuento toma primero los lotes más antiguos de esa prenda (FIFO), respetando el orden de rotación.
- Si liberas un apartado (o lo eliminas mientras seguía pendiente), el stock que se había descontado se devuelve automáticamente.
- Si un admin anula una venta desde la pantalla de Ventas, también se devuelve el stock vendido.
- ⚠️ Los apartados que ya existían **antes** de este cambio nunca descontaron stock, así que no tienen nada que "devolver" — esto no rompe nada, pero significa que el conteo de stock empieza a ser exacto desde que actualices el código, no retroactivamente.

2. Ve a **Authentication → Users** y copia el **UID** de cada uno de tus 3 usuarios (es un código largo de letras y números, aparece en la columna "User UID").

3. Ve a **Firestore Database → pestaña "Datos"** y crea una colección nueva llamada exactamente `roles`.

4. Por cada uno de tus 3 correos, crea un documento dentro de esa colección:
   - **ID del documento**: pega ahí el UID de ese usuario (el que copiaste en el paso 2).
   - Agrega dos campos:
     - `role` (tipo string): escribe `admin` para la dueña o quien deba poder eliminar, o `employee` para la persona que solo debe poder corregir datos, sin eliminar.
     - `email` (tipo string): el correo de esa persona (solo como referencia, para identificarlo fácil).
     - `alias` (tipo string, **opcional**): un nombre corto para esa persona (ej. "Ana"). Si lo agregas, en todo el sistema (ventas, apartados, lotes) se mostrará ese alias en vez del correo completo — por ejemplo "Vendió: Ana" en vez de "Vendió: vestimentagt@gmail.com". Si no agregas este campo, simplemente se sigue mostrando el correo.
   - Guarda.

5. Repite para los 3 usuarios. Ejemplo: si la dueña debe poder eliminar, su documento lleva `role: admin`. El de la administradora que solo corrige datos, `role: employee`.

Con esto, cualquiera que corrija un nombre o teléfono mal escrito quedará registrado (verás la nota "✎ Corregido por [correo]" en la tabla), pero solo quien tenga `role: admin` podrá ver el botón de "Eliminar" y que realmente funcione.

---

## Paso 9: Fase 2.5 — Saldo a favor, pagos combinados y "Venta del día"

Se agregó una colección nueva, `creditLedger` (la bitácora de saldos: registra cada vez que una clienta gana o usa saldo a favor). **Ya está incluida en las reglas del Paso 7 de arriba.** Si ya tenías el Paso 7 publicado de antes y solo quieres agregar lo nuevo, pega este bloque junto a los demás `match`:

```
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if false;
    }
```

**Qué cambió en el sistema con esta actualización:**

- **Apartados vencidos → saldo a favor.** Cuando se libera un apartado que ya venció (más de 15 días) y la clienta ya había dejado un abono, ese abono ya NO se pierde: se acredita automáticamente como saldo a favor en su perfil de la libreta de clientes, para usarlo en una compra futura. Si se libera un apartado que **no** está vencido (la vendedora simplemente decide cancelarlo antes de tiempo), no se genera saldo — eso se asume como una corrección normal, no como dinero que se quedó la tienda.
- **Nuevo método de pago: "Saldo a Favor".** Al registrar una venta, además de Efectivo/Tarjeta/Transferencia, aparece la opción "Saldo". Para usarla, la clienta debe ya estar registrada en la libreta — se busca por nombre, se ve cuánto tiene disponible, y ese monto se descuenta de su saldo al guardar la venta.
- **Pagos combinados.** Una venta ya no tiene un solo método de pago: se puede dividir el total entre varios (ej. Q50 en efectivo + Q25 con tarjeta), incluyendo combinarlo con saldo a favor.
- **"Venta del día" (modo rápido).** Es ahora la forma principal de registrar ventas en la pantalla de Ventas: una fila por cada prenda vendida (prenda, cantidad, método de pago, descuento opcional), sin necesidad de capturar cliente — pensado para que la vendedora registre todo al final del día, prenda por prenda, de forma rápida. Cada fila se guarda sola en cuanto se completa. La forma anterior (con datos de clienta y varias prendas en una sola venta) se mantiene disponible como "Venta detallada", para cuando sí se necesite ligar la venta a una clienta específica (por ejemplo, para pagar con saldo).
- El saldo de cada clienta y su bitácora de movimientos se pueden ver en la pantalla de **Clientes**.
- Si un admin anula una venta que se había pagado con saldo, ese saldo se le devuelve a la clienta automáticamente.

---

## Paso 10: Fase 3 — Costos, gastos y rentabilidad (⚠️ requiere actualizar las reglas)

Se agregaron **tres colecciones nuevas**: `baleCosts` (cálculos de costo por paca), `expenses` (gastos fijos/variables) y `settings` (guarda la comisión de tarjeta, en un documento con ID `finance`). A diferencia de todo lo anterior, **estas tres colecciones son visibles SOLO para quien tenga `role: admin`** — ni siquiera se puede leer desde la cuenta de una empleada, ni desde la pantalla ni intentando forzarlo por fuera del sistema. Por eso es indispensable actualizar las reglas; si no lo haces, la nueva pantalla de "Finanzas" no va a poder leer ni guardar nada para el admin.

Ve a **Firestore Database → pestaña "Reglas"** y agrega estos tres bloques nuevos junto a los demás `match` (o reemplaza todo el archivo por el bloque completo más abajo):

```
    match /baleCosts/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenses/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /settings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
```

Si prefieres reemplazar TODO el archivo de reglas de una vez (recomendado, para evitar dejar algo desactualizado), usa este bloque completo, que junta todo lo de los Pasos 7-10:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /roles/{uid} {
      allow read: if request.auth != null;
      allow write: if false;
    }
    match /reservations/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        request.resource.data.status != 'DELETED' ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin'
      );
      allow delete: if false;
    }
    match /inventory/{id} {
      allow read, write: if request.auth != null;
    }
    match /customers/{id} {
      allow read, write: if request.auth != null;
    }
    match /lots/{id} {
      allow read, create: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null;
    }
    match /editLogs/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if false;
    }
    match /sales/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if false;
    }
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if false;
    }
    match /baleCosts/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenses/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /settings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
  }
}
```

Clic en **"Publicar"**.

**Qué se agregó al sistema con esta actualización:**

- **Pantalla nueva "Finanzas"** en el menú lateral, que **solo aparece si iniciaste sesión como admin** (la dueña). Una empleada nunca la ve, ni en el menú ni en la URL directa.
- **Cálculo de costo por paca.** Como compran la mercadería por "paca" (paquete) y no por prenda individual, se agregó un formulario donde se ingresa el **"Precio de paca"** y la **cantidad de prendas** que trajo esa paca; el sistema calcula solo el costo unitario (precio ÷ cantidad) y lo guarda con la fecha. Cada cálculo queda en un **historial** para ver cómo ha variado el costo con el tiempo. El cálculo **más reciente** es el que el sistema usa como "costo vigente" para estimar cuánto cuesta la mercadería que se ha vendido — mientras más seguido lo actualices, más exacto será el número de ganancia real.
- **Gastos fijos y variables.** Un formulario para registrar gastos (Renta, Planilla, Servicios, Empaque, u Otro con nota obligatoria), marcando si son fijos (recurrentes, ej. renta mensual) o variables (puntuales). Estos **no se repiten solos** cada mes — hay que registrar cada uno cuando ocurre.
- **Comisión de tarjeta configurable.** Un campo donde se define el % que cobra el banco/datáfono por cada pago con tarjeta (se puede cambiar cuando quieras). Este dato **nunca se muestra** en los reportes normales de Ventas ni a la empleada — solo se usa por dentro para calcular la ganancia real del admin.
- **Resumen de rentabilidad**, con selector de rango de fechas: Ingresos por ventas, Costo estimado de mercadería vendida, Comisión de tarjeta, Gastos del periodo, y **Ganancia neta estimada**. Se puede descargar como Excel.
- El costo de mercadería vendida es un **estimado** (costo unitario vigente × cantidad de prendas vendidas), no el costo exacto de cada prenda individual — es la misma lógica de "costo promedio por paca" que ya usan para decidir precios, aplicada ahora también para medir ganancia.

---

## Paso 11: Comisión de vendedora y costos por prenda (✅ no requiere cambios de reglas)

Esta actualización **no agrega colecciones nuevas** — todo vive dentro del mismo documento `settings/finance` que ya tenías de la Fase 3, así que **no hay que tocar las reglas de Firebase para esto**. Si ya publicaste las reglas del Paso 10, no necesitas hacer nada aquí.

**Qué se agregó:**

- **Costos por prenda vendida.** En vez de registrar planchado, bolsas, plástico y etiquetas como un gasto mensual suelto, ahora se configuran como un monto fijo **por cada prenda vendida** (ej. "Planchado: Q5.00", "Empaque: Q0.08"), editable cuando cambien de precio. El sistema los multiplica automáticamente por la cantidad de prendas vendidas en el rango que estés revisando — no hay que llevar la cuenta a mano.
- **IVA de factura**, separado de la comisión de tarjeta: un % que aplica tanto a lo pagado con tarjeta como a lo pagado por transferencia/depósito (ambos generan factura), mientras que la comisión de tarjeta (el cobro del procesador, ej. Visa) solo aplica a lo pagado con tarjeta.
- **Comisión de vendedora**, un % editable (puede cambiar cada mes) que se calcula sobre la **ganancia neta** del periodo — es decir, después de restar el costo de paca, los costos por prenda, la comisión de tarjeta y el IVA. Si el periodo cierra en pérdida, la comisión es Q0.00, nunca un número negativo.
- **Comisión por vendedora**, calculada por separado para cada quien según lo que ella vendió (usando el correo/alias que ya queda registrado en cada venta) — si en el futuro hay más de una vendedora, cada una ve su propio desglose y su propia comisión, sin que alguien tenga que separar las ventas a mano.
- El resumen de rentabilidad ahora muestra la cadena completa: Ingresos → costo de paca → costos por prenda → comisión de tarjeta → IVA de factura → **Ganancia neta** → comisión de vendedora → gastos del periodo → **Ganancia final**. Todo descargable en el mismo Excel.

---

## Paso 12: Catálogo de pacas + costeo manual por sticker + gastos desglosados (⚠️ requiere actualizar las reglas)

Esta actualización **reemplaza** la forma de calcular el costo de la mercadería vendida. Antes se usaba un solo "costo vigente" (el de la última paca calculada) aplicado a todo lo vendido — pero como el lote de la semana casi siempre mezcla prendas de pacas con precios distintos, ese número podía salir mal para cualquier lado. Ahora el costo se asigna a mano, prenda por prenda, usando el sticker de color que ya usan para diferenciar de qué paca salió cada una — exactamente como lo manejan hoy en papel, solo que ahora queda guardado en el sistema.

**La colección `baleCosts` de la Fase 3 original queda reemplazada por `pacas` y `pacaReconciliations`.** Si ya la usabas, esos documentos viejos simplemente dejan de leerse (no hace falta borrarlos a mano, pero puedes hacerlo desde la consola de Firebase si quieres dejar todo limpio). También se agregan `expenseCategories` y `expenseTemplates` para los gastos. La colección `expenses` cambia de forma (ahora usa `categoryId` en vez de una lista fija de categorías) pero mantiene el mismo nombre.

Ve a **Firestore Database → pestaña "Reglas"** y reemplaza TODO el contenido por este bloque (junta todo lo de los Pasos 7 a 12 en un solo lugar actualizado):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /roles/{uid} {
      allow read: if request.auth != null;
      allow write: if false;
    }
    match /reservations/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        request.resource.data.status != 'DELETED' ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin'
      );
      allow delete: if false;
    }
    match /inventory/{id} {
      allow read, write: if request.auth != null;
    }
    match /customers/{id} {
      allow read, write: if request.auth != null;
    }
    match /lots/{id} {
      allow read, create: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null;
    }
    match /editLogs/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if false;
    }
    match /sales/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if false;
    }
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if false;
    }
    match /pacas/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacaReconciliations/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseCategories/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseTemplates/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenses/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /settings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
  }
}
```

Clic en **"Publicar"**.

**Qué se agregó con esta actualización:**

- **Catálogo de Pacas** (dentro de Finanzas). Cada vez que compras una paca, registras su precio y cuántas prendas trajo — si ya existe una paca con el **mismo precio y la misma cantidad**, no se crea un código nuevo, se le agrega esa fecha a su historial (ej. "volviste a comprar la PACA003"). Si las características son distintas, se genera un código nuevo (PACA001, PACA002...).
- **"Costear ventas por sticker"**. Eliges una prenda (ej. PNT100) y el rango de fechas que te reportó la vendedora (normalmente la semana), el sistema te muestra cuántas se vendieron en ese rango, y repartes esa cantidad entre las pacas correspondientes — igual que un pago combinado, no te deja guardar hasta que la suma cuadre exacto. Esto reemplaza al "costo vigente" único: ahora cada prenda vendida tiene el costo real de la paca de la que salió, aunque esa semana se hayan mezclado varias pacas distintas.
- **Prendas pendientes de costear.** Mientras no le asignes paca a una venta, el Resumen de Rentabilidad la deja fuera del cálculo y te avisa cuántas prendas siguen pendientes — así nunca ves un número "inflado" por una estimación, solo lo que ya se costeó de verdad.
- **Categorías de gasto personalizables.** Ya no hay una lista fija de categorías — puedes crear la que necesites (ej. "Luz", "Internet", "Sticker") directamente al registrar un gasto, igual que se agrega una prenda nueva al catálogo de Inventario.
- **Plantillas de gastos recurrentes.** Para gastos que se repiten cada mes (Renta, Planilla, Internet...), creas la plantilla una sola vez con su monto, y cada mes solo le das "Confirmar mes" (pudiendo ajustar el monto si cambió) en vez de volver a escribir categoría + monto + fecha desde cero. El sistema te muestra cuáles plantillas siguen sin confirmar en el mes actual.
- **Editar un gasto ya guardado** — antes solo se podía eliminar y volver a crear.

---

## Paso 13: Pantalla "Ajustes" — reiniciar datos de prueba (⚠️ requiere actualizar las reglas)

Se agregó una pantalla nueva **"Ajustes"**, visible solo para `admin` en el menú lateral, con un botón para **borrar de un solo paso** la información de movimiento (ventas, apartados, lotes, gastos, pacas, costeos, bitácora de saldo a favor, historial de ediciones, y opcionalmente clientas) — pensado para cuando quieras pasar de una etapa de pruebas a otra, o de pruebas a uso real, sin tener que entrar a la consola de Firebase a borrar a mano.

**Sí hay que actualizar las reglas esta vez.** Cuando armamos el sistema originalmente, dejamos a propósito bloqueado el borrado directo de `reservations`, `sales`, `editLogs` y `creditLedger` (`allow delete: if false`), para que nadie —ni una empleada, ni alguien forzando la base de datos desde fuera— pudiera borrar una venta o un apartado sin pasar por "anular". Ese bloqueo también le gana la partida al botón nuevo, aunque lo use un admin. La solución es permitir el borrado de esas 4 colecciones **únicamente cuando quien lo hace es admin**, sin abrirle la puerta a nadie más.

Ve a **Firestore Database → pestaña "Reglas"** y reemplaza TODO el contenido por este bloque (reemplaza también el del Paso 12 — este lo incluye completo, actualizado):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /roles/{uid} {
      allow read: if request.auth != null;
      allow write: if false;
    }
    match /reservations/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        request.resource.data.status != 'DELETED' ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin'
      );
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /inventory/{id} {
      allow read, write: if request.auth != null;
    }
    match /customers/{id} {
      allow read, write: if request.auth != null;
    }
    match /lots/{id} {
      allow read, create: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null;
    }
    match /editLogs/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /sales/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacas/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacaReconciliations/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseCategories/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseTemplates/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenses/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /settings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
  }
}
```

Clic en **"Publicar"**.

**Lo que cambió respecto a las reglas del Paso 12:** `reservations`, `editLogs`, `sales` y `creditLedger` ahora permiten `delete` cuando quien lo pide es admin (antes era `if false` para absolutamente todos). Una empleada sigue sin poder borrar nada de eso — solo gana ese permiso el admin, y solo lo usa en la práctica el botón de "Ajustes". El resto de las reglas queda exactamente igual.

**Qué SÍ protege siempre, pase lo que pase:** el botón de "Ajustes" nunca ofrece como opción borrar `inventory` (tu catálogo de prendas), `roles` (los usuarios), `settings`, `expenseCategories` ni `expenseTemplates` (tu configuración financiera ya armada) — ni por accidente se pueden marcar, porque ni siquiera aparecen en la lista.

**Cómo se usa:**
1. Entra a **Ajustes** en el menú lateral (solo visible si entraste como admin).
2. Marca qué quieres borrar (por defecto vienen marcadas todas menos "Clientas", por si ya tienes alguna real que quieras conservar).
3. Escribe la palabra **BORRAR** en el campo de confirmación.
4. Te aparece una última ventana de confirmación antes de ejecutar — una vez que aceptas, no se puede deshacer.

Úsalo ahora para limpiar los datos de prueba inicial y subir el mes real que vas a probar, y vuelve a usarlo más adelante cuando ese segundo ensayo termine y quieras arrancar en firme con información completamente limpia.

---

## Paso 14: Lotes por color (ciclo de 6 colores, rebajas automáticas) — ⚠️ requiere actualizar las reglas

Esta actualización conecta el sistema de "lotes por color" (el que armaste junto con la administradora, con el Excel `descuentos_tienda_final.xlsx`) con el resto del sistema:

- **Al registrar una entrega de mercadería**, el lote ya no se etiqueta como "ENE03" — se le asigna el color que le toca según el ciclo (ej. "ROSADO 23/10"), siguiendo exactamente tu calendario: color = lista[(semana−1) mod 6], semana 1 = la fecha que configures como "primer lote".
- **En Ventas, el precio se calcula solo.** Cuando una prenda ya está en "Precio rebajado" o "Última oportunidad" (según cuántos días lleva en tienda su lote más antiguo con stock), el sistema cobra ese precio automáticamente — ni tú ni la vendedora tienen que ir a ver la tarjeta de precios físicta. El cálculo (redondeo a Q5, piso de Q35, las excepciones de Q35/Q40) ya se verificó contra tu tarjeta de precios completa (de Q35 a Q200) y coincide en los 20 casos.
- **En Lotes, cada grupo muestra su etapa** ("Precio normal", "Precio rebajado (-15%)", "Última oportunidad (-30%)", o "Sacar de los estantes" al día 42) como una etiqueta de color, además de la alerta de rotación que ya existía.
- **Pantalla de configuración** ("Lotes por color", dentro de Inventario, solo para admin): ahí editas la fecha del primer lote, el ciclo de colores (6 en uso + 2 de reserva para el futuro), los días de cada etapa, los porcentajes, el redondeo, el piso de precio, el precio mayorista, y las excepciones de precio (Q35 y Q40).
- El día 42 ("sacar de los estantes") solo se muestra como aviso — tú decides a mano qué hacer con lo que sobra (mayorista, liquidación o donación); el sistema no hace nada automático con esos lotes.

**Sí hay que actualizar las reglas**, porque se agregó una colección nueva: `lotColorSettings`. A diferencia de `settings` (finanzas, solo admin), esta la necesita **leer cualquier usuaria autenticada** — la vendedora también tiene que recibir el precio con descuento correcto al vender — pero solo un admin puede cambiarla.

Ve a **Firestore Database → pestaña "Reglas"** y reemplaza TODO el contenido por este bloque (incluye todo lo de los Pasos 7 a 14 actualizado):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /roles/{uid} {
      allow read: if request.auth != null;
      allow write: if false;
    }
    match /reservations/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        request.resource.data.status != 'DELETED' ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin'
      );
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /inventory/{id} {
      allow read, write: if request.auth != null;
    }
    match /customers/{id} {
      allow read, write: if request.auth != null;
    }
    match /lots/{id} {
      allow read, create: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null;
    }
    match /editLogs/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /sales/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacas/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacaReconciliations/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseCategories/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseTemplates/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenses/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /settings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /lotColorSettings/{id} {
      allow read: if request.auth != null;
      allow write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
  }
}
```

Clic en **"Publicar"**.

**Antes de usarlo:** entra a **Inventario → Lotes por color → Editar** y confirma que la fecha del primer lote sea la correcta (el sistema trae 23/10/2026 por defecto, según tu documento — ajústala si al final usaron el 22/10 u otra fecha) y que los 6 colores estén en el orden correcto (ROSADO, ROJO, AMARILLO, PLATEADO, VERDE, AZUL). Los lotes que ya tienes registrados de antes de esta actualización no tienen color asignado — seguirán vendiéndose a precio normal (sin rebaja automática) hasta que registres de nuevo su entrega, o si prefieres, puedes borrarlos y volver a registrarlos con la fecha correcta para que les asigne el color que les toca.




---

## Paso 15: Cierre del día + compartir reporte — ⚠️ requiere actualizar las reglas

Novedades:

- **"Cerrar el día"** (botón junto a "Venta Nueva"): lleva una **caja corriente**. El sistema calcula el efectivo disponible = lo que quedó en caja en el cierre anterior + el efectivo cobrado desde entonces. La vendedora cuenta la caja, y al instante ve si **cuadra, sobra o falta**. Después escribe, si aplica, cuánto efectivo **se envía a la administradora** (ej. cada viernes); lo demás **se queda en caja** y es el efectivo de apertura del siguiente cierre. El primer cierre pide con cuánto efectivo se abrió la caja. Si hay más ventas después, puede actualizar el cierre del mismo día. Los viernes el sistema le recuerda separar el envío.
- **Para la administradora:** en Ventas → Resumen aparece el panel **"Cierres del día"** con cada cierre (total vendido, efectivo del sistema vs contado, nota, quién lo envió y a qué hora). Los nuevos salen marcados como NUEVO y el menú "Ventas" muestra un globito rojo con la cantidad sin revisar. Con "Marcar visto" se quita el aviso. Cada cierre tiene botón de **PDF**.
- **PDF y compartir:** después de enviar el cierre, la vendedora puede **descargar** el PDF o **compartirlo** (en el celular abre el menú de compartir: WhatsApp, correo, Drive…). El PDF de un día con cierre incluye el cuadre de efectivo.
- Solo el efectivo pasa por la caja (tarjeta, depósito y saldo a favor no). El panel de la administradora muestra cuánto hay **en caja** según el último cierre y cuánto se le **ha enviado en los últimos 30 días**.

**Sí hay que actualizar las reglas**, porque se agregó una colección nueva: `dailyClosings`. La vendedora crea/actualiza el cierre, cualquier usuaria autenticada puede leerlo y solo un admin puede borrarlo.

Ve a **Firestore Database → pestaña "Reglas"** y reemplaza TODO el contenido por este bloque (incluye todo lo anterior más la colección nueva):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /roles/{uid} {
      allow read: if request.auth != null;
      allow write: if false;
    }
    match /reservations/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        request.resource.data.status != 'DELETED' ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin'
      );
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /inventory/{id} {
      allow read, write: if request.auth != null;
    }
    match /customers/{id} {
      allow read, write: if request.auth != null;
    }
    match /lots/{id} {
      allow read, create: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null;
    }
    match /editLogs/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /sales/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacas/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacaReconciliations/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseCategories/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseTemplates/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenses/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /settings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /lotColorSettings/{id} {
      allow read: if request.auth != null;
      allow write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /dailyClosings/{id} {
      // Cierre del día: la vendedora lo crea/actualiza y la administradora lo marca como visto.
      allow read, create, update: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
  }
}
```

Clic en **"Publicar"**. Mientras no publiques las reglas, el botón "Cerrar el día" mostrará "No se pudo enviar el cierre".

---

## Paso 16: Caja chica + sección "Compras" — ⚠️ requiere actualizar las reglas

- **"Efectivo con que abrió la caja" ahora se llama "Caja chica"** en el cierre, el PDF y el panel de la administradora.
- Nueva sección **Compras** (menú, para vendedora y admin): se anota **qué se compró** y **cuánto se gastó** y se pulsa "Guardar compra". Queda un historial por día con total diario y filtro por fechas. La vendedora solo registra con la fecha de hoy y puede **anular** sus compras del mismo día; la admin puede registrar con otra fecha y anular cualquiera. Las compras anuladas no se borran, quedan tachadas.
- **Caja chica del sistema** = lo que quedó en el último cierre + efectivo cobrado − compras. El cierre del día ahora resta las compras, así que **cuadra** aunque se haya sacado dinero para el local.
- En **Finanzas**, las compras de caja chica cuentan como gasto del periodo (y salen en el Excel de gastos como "Caja chica"), sin tener que anotarlas dos veces.

**Publica las reglas ANTES de subir el código a GitHub.** Reemplaza TODO en Firestore → Reglas por:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /roles/{uid} {
      allow read: if request.auth != null;
      allow write: if false;
    }
    match /reservations/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        request.resource.data.status != 'DELETED' ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin'
      );
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /inventory/{id} {
      allow read, write: if request.auth != null;
    }
    match /customers/{id} {
      allow read, write: if request.auth != null;
    }
    match /lots/{id} {
      allow read, create: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null;
    }
    match /editLogs/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /sales/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /creditLedger/{id} {
      allow read, create: if request.auth != null;
      allow update: if false;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacas/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /pacaReconciliations/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseCategories/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenseTemplates/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /expenses/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /settings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /lotColorSettings/{id} {
      allow read: if request.auth != null;
      allow write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /dailyClosings/{id} {
      // Cierre del día: la vendedora lo crea/actualiza y la administradora lo marca como visto.
      allow read, create, update: if request.auth != null;
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /cashPurchases/{id} {
      // Compras de caja chica: cualquiera crea; anular (update) solo el admin o quien la registró; borrar solo admin.
      allow read, create: if request.auth != null;
      allow update: if request.auth != null && (
        resource.data.createdByUid == request.auth.uid ||
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin');
      allow delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
  }
}
```

Clic en **"Publicar"**. Sin estas reglas, la sección Compras no podrá guardar ni leer.


---

## Paso 17: Apartados vencidos → último lote, avisos y cuenta de abonos (✅ no requiere cambios de reglas)

- **Abonos de apartados = efectivo en caja chica.** El cierre del día suma una línea "+ Abonos de apartados (efectivo)" y el PDF/vista previa también la muestran.
- **Liberar un apartado vencido:** las prendas pasan al **lote más reciente** (al precio de ese lote). Sale un aviso con el lote nuevo, el precio y la etiqueta que hay que cambiar. Queda registrado en **Inventario → Prendas liberadas** hasta que se pulse "Ya cambié la etiqueta". Si el apartado no estaba vencido, la prenda vuelve a su lote de origen como antes.
- **Avisos:** globito rojo en el menú Apartados (vencidos) y en Inventario (etiquetas por cambiar); en Inicio, tarjetas de "vencidos", "por vencer (2 días)" y "etiquetas por cambiar".
- **Finanzas (admin) → Abonos de apartados:** abonos en apartados activos, saldo a favor pendiente, y botón "Dar de baja" para saldos que nunca se usan; lo dado de baja cuenta como ingreso "Abonos no reclamados" en el Resumen de rentabilidad.
- Usa colecciones que ya existen (`reservations`, `lots`, `customers`, `creditLedger`), por eso no hay que tocar las reglas.


---

## Paso 18: Carga inicial de inventario desde Excel (✅ no requiere cambios de reglas)

En **Ajustes → Carga inicial de inventario**: se elige el Excel (hojas "Catálogo" y "Lotes"), se ve una vista previa con avisos y recién ahí se importa. Se puede **deshacer** la última importación mientras no existan ventas o apartados con esas prendas. Para arrancar con datos reales: Ajustes → Reiniciar datos (marcar también "Catálogo de prendas") → importar el Excel. Las listas de prendas en Venta Nueva y Apartados ahora muestran solo prendas con stock.


## Paso 19: Prendas sin color y corrección de apartados vencidos (✅ no requiere cambios de reglas)

Oferta, Pieza verano y Joyas ya no llevan color ni descuento: al registrar mercadería quedan en un lote "SIN COLOR dd/mm". Además, al liberar un apartado vencido, cada prenda pasa ahora al lote de su mismo código en la entrega más reciente.

---

## Paso 20: Devoluciones (⚠️ requiere agregar una regla)

Para que la pantalla **Devoluciones** funcione hay que agregar una regla nueva en Firebase (en el sitio de pruebas primero y luego en el real):

1. Firebase → **Firestore Database** → pestaña **Reglas**.
2. Dentro de las reglas, junto a las demás (por ejemplo justo debajo de `match /creditLedger/{id} { ... }`), pega este bloque:

```
    match /returns/{id} {
      allow read, create: if request.auth != null;
      allow update: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow delete: if false;
    }
```

3. Toca **Publicar**.

Qué significa: cualquier persona con sesión puede ver y registrar devoluciones, pero solo la administradora puede decidir qué pasa con la prenda (volver al inventario o desecharla). Nadie puede borrarlas.

---

## Paso 21: Ventas web (⚠️ requiere agregar reglas — son CUATRO bloques: webSales, webItems, webCredits y webSettings)

Las ventas en línea son **solo para la administradora**: la vendedora no puede leerlas ni escribirlas. Para eso hay que agregar estas reglas en Firebase (sitio de pruebas primero y luego el real):

1. Firebase → **Firestore Database** → pestaña **Reglas**.
2. Junto a las demás (por ejemplo debajo de `match /returns/{id} { ... }`), pega este bloque:

```
    match /webSales/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /webItems/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /webCredits/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
    match /webSettings/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
```

3. Toca **Publicar**.

Qué significa: ventas web, catálogo web, saldos a favor web y costos web quedan bloqueados para cualquier cuenta que no sea administradora, aunque intente leerlos por otro medio.

---

## Paso 22: Paquetes web en tienda (⚠️ requiere agregar una regla)

Publícala en el sitio de **pruebas** y en el **real** antes de usar Paquetes.

1. Firebase → **Firestore Database** → pestaña **Reglas**.
2. Junto a las demás (por ejemplo debajo de `match /webSettings/{id} { ... }`), pega este bloque:

```
    match /packages/{id} {
      allow read: if request.auth != null;
      allow create, delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
      allow update: if request.auth != null && (
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin' ||
        request.resource.data.diff(resource.data).affectedKeys().hasOnly(
          ['status', 'receivedAt', 'receivedByEmail', 'deliveredAt', 'deliveredByEmail', 'payments']));
    }
```

3. Toca **Publicar**.

La vendedora puede ver los paquetes, marcarlos como recibidos y entregados y anotar el pago, pero no cambiar el monto a cobrar.

---

## Paso 23: Cerrar semana (⚠️ requiere agregar una regla)

Publícala en **pruebas** y en el **real**. Junto a las demás reglas:

```
    match /cashDeliveries/{id} {
      allow read, create: if request.auth != null;
      allow update, delete: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
```

La vendedora puede registrar y ver envíos; solo la administradora puede anularlos.

---

## Paso 24: Costos por lote (⚠️ requiere agregar una regla)

Publícala en **pruebas** y en el **real** antes de registrar mercadería. Junto a las demás reglas:

```
    match /lotCosts/{id} {
      allow read, write: if request.auth != null &&
        get(/databases/$(database)/documents/roles/$(request.auth.uid)).data.role == 'admin';
    }
```

Solo la administradora puede ver y escribir los costos.
