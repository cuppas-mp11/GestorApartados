# Guía: crear el sistema de PRUEBAS de Data Vestimenta

**Para qué sirve.** Una copia completa del sistema, con su propia base de datos, donde puedes vender, apartar, cerrar el día y reiniciar todo sin tocar nada real. El sistema real no se modifica en ningún momento de esta guía.

**Cuánto tarda.** Unos 30 a 40 minutos la primera vez. Todo es gratis.

**Qué NO se copia.** La copia de pruebas nace **vacía**. Los datos reales (inventario, ventas, clientas) se quedan en el sistema real. Para tener inventario en la copia, se carga el Excel de inventario (Paso 6).

Vas a repetir lo que ya hiciste una vez para el sistema real, pero con un proyecto nuevo y **otros nombres**. Los pasos se apoyan en `GUIA_FIREBASE.md`; aquí solo se indica qué cambia.

---

## Paso 1: Crear el Firebase de pruebas

1. Entra a https://console.firebase.google.com con la misma cuenta de Google.
2. **Agregar proyecto** → nómbralo `data-vestimenta-pruebas`. Sin Google Analytics.
3. Repite el **Paso 2** de `GUIA_FIREBASE.md` (Firestore, modo producción, ubicación de EE. UU.).
4. Repite el **Paso 3** (Authentication → Correo/contraseña). Crea 2 usuarios de prueba, por ejemplo:
   - `admin.pruebas@gmail.com` (te sirve para probar como administradora)
   - `vendedora.pruebas@gmail.com` (para probar como vendedora)
   Pueden ser correos inventados: no necesitan existir.

## Paso 2: Copiar las reglas del sistema real

Las reglas ya acumulan todos los pasos (15, 16, etc.). La forma más segura es **copiarlas del real**:

1. Abre el Firebase del sistema **real** → Firestore Database → pestaña **Reglas**.
2. Selecciona todo el texto (Ctrl + A) y cópialo (Ctrl + C). **No cambies nada ahí.**
3. Abre el Firebase de **pruebas** → Firestore Database → pestaña **Reglas**.
4. Borra lo que haya, pega (Ctrl + V) y pulsa **Publicar**.

## Paso 3: Dar roles a tus usuarios de prueba

Igual que el **Paso 7** de `GUIA_FIREBASE.md`, pero en el Firebase de pruebas:

1. Authentication → Users: copia el **UID** de cada usuario de prueba.
2. Firestore → Datos → crea la colección `roles`.
3. Un documento por usuario: ID = su UID, con los campos `role` (`admin` para el de administradora, `employee` para el de vendedora) y `email`.

## Paso 4: Obtener las llaves de este Firebase

Igual que el **Paso 4** de `GUIA_FIREBASE.md`: Configuración del proyecto → Tus apps → agrega una app web y copia los 6 valores. Serán **diferentes** a los del sistema real.

## Paso 5: Publicar la copia en Vercel

1. En https://vercel.com → **Add New Project** → selecciona el **mismo repositorio** de GitHub que ya usas. Vercel permite varios proyectos del mismo repositorio.
2. Ponle otro nombre, por ejemplo `data-vestimenta-pruebas`.
3. En **Environment Variables** agrega estas 7 variables (las 6 llaves del Paso 4 y la franja):

   | Nombre | Valor |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | (la del Firebase de pruebas) |
   | `VITE_FIREBASE_AUTH_DOMAIN` | (la del Firebase de pruebas) |
   | `VITE_FIREBASE_PROJECT_ID` | (la del Firebase de pruebas) |
   | `VITE_FIREBASE_STORAGE_BUCKET` | (la del Firebase de pruebas) |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | (la del Firebase de pruebas) |
   | `VITE_FIREBASE_APP_ID` | (la del Firebase de pruebas) |
   | `VITE_ENV_LABEL` | `ENTORNO DE PRUEBAS` |

   La última (`VITE_ENV_LABEL`) es la que hace aparecer la **franja amarilla** y una etiqueta fija abajo a la derecha. **Nunca la pongas en el sistema real.**
4. Pulsa **Deploy**. Vercel te da un link propio. Guárdalo como favorito con el nombre "PRUEBAS".
5. Firebase de pruebas → Authentication → Settings → **Authorized domains** → agrega ese dominio de Vercel, para que el inicio de sesión funcione.

> Cada vez que subas código nuevo a GitHub, Vercel actualiza **los dos** proyectos (real y pruebas) a la vez. Si quieres probar primero y subir al real después, dime y te explico cómo separarlos con una rama de GitHub.

## Paso 6: Cargar inventario de prueba

1. Entra al link de pruebas con el usuario de administradora de prueba.
2. Ajustes → **Carga inicial de inventario** → elige el Excel de inventario. Puedes usar el mismo que usarás en el real, o una versión más corta.
3. Revisa la vista previa e importa.

## Paso 7: Qué probar

Haz estas pruebas ahí, nunca en el real:
- Venta Nueva con una prenda de color, con una Oferta (debe salir sin descuento) y con una joya.
- Apartado con abono; luego, para probar vencimientos, cambia la fecha del apartado desde Firebase (campo `date`) y libéralo.
- "Cerrar el día" con compras de caja chica.
- Cambiar el porcentaje de descuento en Inventario → Lotes por color.
- Reiniciar datos desde Ajustes **solo en el sistema de pruebas**.

## Cómo no confundirte

- La copia de pruebas siempre muestra la **franja amarilla** arriba y "ENTORNO DE PRUEBAS" abajo a la derecha. Si no la ves, estás en el real.
- Usa correos distintos para cada sistema.
- Antes de pulsar **Reiniciar datos**, confirma que ves la franja amarilla.
