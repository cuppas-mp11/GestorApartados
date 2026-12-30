export enum ReservationStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  CANCELLED = 'CANCELLED',
  DELETED = 'DELETED' // Archivado (antes se borraba para siempre; ahora queda en el historial)
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string;
  // Saldo a favor (Fase 2.5): dinero de apartados vencidos que no se devuelve
  // en efectivo, sino que queda disponible para usarse como método de pago
  // en una venta futura. Si no existe el campo, se trata como 0.
  creditBalance?: number;
}

export type UserRole = 'admin' | 'employee';

export interface UserRoleDoc {
  role: UserRole;
  email: string;
  // Alias corto para mostrar en vez del correo completo (ej. "Vendió: Ana" en
  // vez de "Vendió: vestimentagt@gmail.com"). Se asigna a mano desde Firebase,
  // igual que el rol — ver GUIA_FIREBASE.md. Si no existe, se muestra el correo.
  alias?: string;
}

// Registro de correcciones a un apartado (quién cambió qué y cuándo)
export interface EditLogEntry {
  id: string;
  reservationId: string;
  field: string;
  oldValue: string;
  newValue: string;
  editedByEmail: string;
  editedAt: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  code: string;
  category?: string; // ej. "Blusas", "Pantalones" — opcional, para agrupar y reportar
  basePrice: number;
  importId?: string; // si vino de una carga inicial desde Excel (para poder deshacerla)
  // Rastro del último cambio de precio (solo admin puede cambiarlo)
  previousPrice?: number;
  priceChangedAt?: string;
  priceChangedByEmail?: string;
}

// Cada entrega de mercadería genera uno o más "lotes" (uno por cada prenda/código
// que llegó ese día). Varios lotes pueden compartir el mismo "label" si llegaron
// en la misma entrega (ej. "ENE03").
export interface Lot {
  id: string;
  code: string;
  // Si la mercancía llegó antes (ej. jueves) pero cuenta como la del viernes siguiente: la fecha real
  // de llegada. `entryDate` guarda la fecha que cuenta (color, etiqueta y días en estante).
  receivedDate?: string;
  label: string; // ej. "ENE03" (lotes viejos) o "ROSADO 23/10" (sistema de colores)
  entryDate: string; // ISO string
  quantityIn: number;
  quantityRemaining: number;
  note?: string;
  // Sistema de lotes por color (ver LotColorSettings más abajo): color asignado
  // en el momento de registrar la entrega, según el ciclo configurado. Se
  // guarda aquí (no se recalcula después) para que el historial nunca cambie
  // aunque más adelante se edite el orden de colores. Los lotes de antes de
  // este sistema no lo tienen (quedan sin color, como "normal" para precios).
  color?: string;
  // Verificación cruzada: la vendedora confirma o reporta un problema con lo que llegó
  verificationStatus?: 'confirmed' | 'flagged'; // sin definir = pendiente de revisar
  verificationNote?: string; // razón cuando se marca "flagged"
  verifiedByEmail?: string;
  verifiedAt?: string;
  importId?: string; // si vino de una carga inicial desde Excel (para poder deshacerla)
  costLotId?: string; // lote del que vienen estas prendas (renovación o devolución): de ahí se toma su costo
}

// ---- Sistema de lotes por color (reemplaza la alerta verde/ámbar/rojo) ----
//
// Cada "día de cambios" (normalmente el viernes) entra un lote nuevo con un
// color fijo que se repite en ciclo (ROSADO, ROJO, AMARILLO...). El precio de
// cada prenda baja solo según cuántos días lleva en tienda ese lote: precio
// normal → primer descuento → descuento final → se saca de los estantes
// (liquidación/mayorista). Todo esto es editable desde "Ajustes de colores"
// (solo admin); las empleadas solo lo ven, no lo editan.
export type LotStage = 'normal' | 'first_discount' | 'final_discount' | 'pullout';

// Excepción manual a la fórmula de redondeo/piso (ej. Q35 normal baja a
// Q30/Q30 en vez del redondeo "de libro"), para los casos donde el cálculo
// automático no da el número exacto que se quiere usar en la tienda.
export interface ManualPriceException {
  normalPrice: number;
  firstDiscountPrice: number;
  finalDiscountPrice: number;
}

export interface LotColorSettings {
  firstLotDate: string; // YYYY-MM-DD — fecha del primer lote con color (ancla el ciclo)
  // YYYY-MM-DD — desde cuándo se aplican los descuentos por lote. Antes de esa fecha todo se
  // vende a precio normal. Vacío/ausente = los descuentos ya están activos. Al llegar la fecha,
  // cada lote cuenta con su fecha REAL de entrada.
  discountsStartDate?: string;
  colors: string[]; // orden del ciclo, ej. ['ROSADO','ROJO','AMARILLO','PLATEADO','VERDE','AZUL']
  daysToFirstDiscount: number; // días en tienda para bajar al primer descuento (ej. 21)
  daysToFinalDiscount: number; // días en tienda para el descuento final (ej. 35)
  daysToPullout: number; // días en tienda para sacarlo de los estantes (ej. 42)
  firstDiscountPercent: number; // ej. 0.15
  finalDiscountPercent: number; // ej. 0.30
  roundTo: number; // redondear precios con descuento a múltiplos de esto (ej. 5)
  priceFloor: number; // ningún precio con descuento baja de aquí (ej. 35)
  manualExceptions: ManualPriceException[];
  // Precio plano (por prenda) al liquidar/vender por mayorista lo que sobra al
  // llegar a daysToPullout — no depende del precio normal de cada prenda.
  wholesalePrice: number;
  updatedByEmail?: string;
  updatedAt?: string;
}

export interface ReservationItem {
  id: string;
  garmentId: string;
  name: string;
  code: string;
  quantity: number;
  // Precio por unidad CONGELADO el día que se hizo el apartado (ya con el
  // descuento del lote de ese día, si lo había). No se recalcula nunca: aunque
  // el lote pase a descuento después, la clienta paga lo que quedó aquí.
  pricePerUnit: number;
  // Lote elegido al apartar (de ahí se descontó el stock y de ahí se devuelve si
  // el apartado se libera). Ausente en apartados viejos.
  lotId?: string;
  lotLabel?: string; // ej. "VERDE 23/11"
  lotColor?: string; // ej. "Verde" — para pintar la etiqueta de color
  basePrice?: number; // precio normal (sin descuento) al momento de apartar
  priceNote?: string; // ej. "Precio rebajado (-15%)" — la etapa del lote cuando se apartó
}

export interface Payment {
  id: string;
  date: string;
  amount: number;
  note?: string;
}

// Registro de qué lote(s) se descontaron para cubrir un apartado o una venta.
// Guardarlo permite devolver el stock exacto si el apartado se libera/elimina
// o si la venta se anula, sin tener que adivinar de qué lote salió.
export interface StockAllocation {
  lotId: string;
  code: string;
  quantity: number;
}

export interface Reservation {
  id: string;
  correlative: number;
  customerName: string;
  customerCode: string;
  phoneNumber: string;
  items: ReservationItem[];
  date: string;
  status: ReservationStatus;
  depositAmount: number;
  payments: Payment[];
  // Rastro de archivado (soft-delete)
  deletedAt?: string;
  deletedByEmail?: string;
  // Rastro de última corrección manual
  lastEditedAt?: string;
  lastEditedByEmail?: string;
  // De qué lote(s) se descontó el stock al crear este apartado (Fase 2).
  // Si está vacío/ausente, es un apartado viejo de antes de Fase 2 (nunca descontó stock).
  stockAllocations?: StockAllocation[];
  // Se marca true una vez que el stock ya fue devuelto (al liberar o eliminar),
  // para no devolverlo dos veces.
  stockRestored?: boolean;
  // Fase 2.5: si este apartado VENCIÓ y al liberarlo ya tenía abono, ese monto
  // se acreditó como saldo a favor de la clienta. Queda registrado aquí para
  // que se vea en la tabla (y no se vuelva a acreditar si algo se reintenta).
  creditIssued?: boolean;
  creditAmount?: number;
  // Si el apartado VENCIÓ y se liberó, las prendas pasan al lote más reciente
  // (segunda oportunidad desde cero). Aquí queda el registro de a dónde se fueron
  // y si ya se cambió la etiqueta física.
  renewal?: ReservationRenewal;
}

export interface ReservationRenewalLine {
  code: string;
  name: string;
  quantity: number;
  fromLotLabel?: string;
  newPrice?: number; // precio con el que sale ahora (según la etapa del lote nuevo)
}

export interface ReservationRenewal {
  at: string;
  byEmail: string;
  toLotId: string;
  toLotLabel: string;
  toLotColor?: string;
  toLotStageLabel: string; // ej. "Precio normal", "Precio rebajado (-15%)"
  toLotIsFresh: boolean; // false si el lote más reciente ya no está en precio normal
  lines: ReservationRenewalLine[];
  labelsDone?: boolean;
  labelsDoneAt?: string;
  labelsDoneByEmail?: string;
}

// ---- Fase 2: Ventas directas (mostrador) ----

// "balance" = pago con saldo a favor de una clienta (Fase 2.5)
export type PaymentMethod = 'cash' | 'transfer' | 'card' | 'other' | 'balance';

export enum SaleStatus {
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export interface SaleItem {
  id: string;
  garmentId: string;
  name: string;
  code: string;
  quantity: number;
  pricePerUnit: number;
  // Descuento en Quetzales aplicado a esta línea completa (ej. por desperfecto,
  // y/o el descuento automático del lote si se eligió uno — ver lotId).
  discount: number;
  // De qué lote/etiqueta específico es la prenda, cuando se eligió a mano
  // (Venta Nueva). Si no viene, el stock se descuenta por FIFO como antes
  // (ventas viejas y la venta detallada, que no pide elegir lote).
  lotId?: string;
  // true si la vendedora vendió esta prenda a precio normal aunque su lote ya tuviera
  // descuento (prenda muy buena que se quiere vender a su precio real).
  noLotDiscount?: boolean;
}

// Fase 2.5: una venta puede pagarse combinando varios métodos
// (ej. Q50 en efectivo + Q25 con tarjeta). La suma de amount debe
// igualar el total de la venta.
export interface SalePayment {
  id: string;
  method: PaymentMethod;
  amount: number;
  // Solo si method === 'balance': de qué clienta se está descontando el saldo.
  customerId?: string;
  customerName?: string;
}

export interface Sale {
  id: string;
  correlative: number;
  date: string; // ISO
  items: SaleItem[];
  payments: SalePayment[];
  customerName?: string;
  // Clienta ligada a la venta (necesario cuando se paga con saldo).
  customerId?: string;
  note?: string;
  soldByEmail: string;
  status: SaleStatus;
  stockAllocations: StockAllocation[];
  cancelledAt?: string;
  cancelledByEmail?: string;
  cancelReason?: string;
  // true si se registró desde el modo rápido "Venta del día" (por grupos)
  quickEntry?: boolean;
  // 'wholesale' = liquidación de un lote que llegó a su día de "sacar de los
  // estantes" (sistema de lotes por color), vendido en bloque a precio de
  // mayorista. Sin este campo (o 'retail') es una venta normal de mostrador.
  saleKind?: 'retail' | 'wholesale';
  // Venta registrada DESPUÉS de su día real (a la vendedora se le pasó, o la administradora
  // cargó ventas pasadas). `date` es el día real de la venta; esto guarda cuándo y quién la
  // registró y por qué, para poder auditarla sin distorsionar los cierres ya enviados.
  lateEntry?: { reason: string; registeredAt: string; registeredByEmail: string };
  // Si vino de una carga desde Excel de ventas pasadas (para poder deshacerla completa).
  importId?: string;
  // Rastro de corrección (solo admin puede editar una venta ya guardada)
  editedAt?: string;
  editedByEmail?: string;
}

// ---- Fase 2.5: Saldo a favor de clientas ----

export type CreditTransactionType =
  | 'EARNED_EXPIRED_RESERVATION' // se generó al liberar un apartado vencido
  | 'EARNED_RETURN'               // devolución aceptada (excepción a la política de no devoluciones)
  | 'USED_IN_SALE'                // se usó como método de pago en una venta
  | 'REFUND_CANCELLED_SALE'       // se devuelve porque se anuló una venta que lo usaba
  | 'MANUAL_ADJUSTMENT'           // admin corrige el saldo a mano
  | 'WRITTEN_OFF';                 // admin dio de baja un saldo que nunca se usó (pasa a ingreso)

// Bitácora de movimientos de saldo — inmutable, para poder auditar de dónde
// salió o a dónde se fue cada quetzal de crédito.
export interface CreditTransaction {
  id: string;
  customerId: string;
  customerName: string;
  type: CreditTransactionType;
  amount: number; // positivo = se abona saldo, negativo = se descuenta/usa
  date: string;
  reservationId?: string;
  saleId?: string;
  returnId?: string;
  note?: string;
  createdByEmail: string;
}

// ---- Fase 3: Costos, gastos y rentabilidad (visible SOLO para admin) ----

// Precio por prenda (costo promedio de cada prenda comprada) — un solo valor
// general para todas las prendas, que reemplaza al antiguo catálogo de pacas.
// Cada vez que cambia, se agrega una entrada NUEVA al historial (nunca se edita
// ni se borra una anterior): así queda el registro de qué precio se usó y desde
// cuándo, y las ventas viejas siguen calculándose con el precio que regía ese día.
export interface GarmentPriceEntry {
  id: string;
  price: number; // Q por prenda
  effectiveDate: string; // YYYY-MM-DD — desde cuándo rige este precio
  note?: string; // ej. "Subió el precio de las pacas"
  createdByEmail: string;
  createdAt: string;
}

// Categoría de gasto definida por la usuaria (no una lista fija) — igual que el
// catálogo de Inventario o el de Pacas, se va armando con el tiempo: "Luz",
// "Internet", "Sticker", lo que haga falta, sin quedar forzado a meter todo en
// "Otro".
export interface ExpenseCategoryItem {
  id: string;
  label: string; // ej. "Luz", "Renta", "Sticker"
  createdByEmail: string;
  createdAt: string;
}

// "fixed" = gasto fijo (se repite normalmente cada mes, ej. renta) — solo para
// categorizar/filtrar en los reportes. "variable" = gasto que no es recurrente.
export type ExpenseFrequency = 'fixed' | 'variable';

// Gasto fijo o variable del negocio (renta, luz, planilla, etc.), para poder
// calcular la ganancia real y no solo lo que entra por ventas.
export interface Expense {
  id: string;
  date: string; // YYYY-MM-DD — a qué día/mes corresponde el gasto
  categoryId: string; // referencia a ExpenseCategoryItem.id
  frequency: ExpenseFrequency;
  amount: number;
  note?: string;
  // Si este gasto se generó confirmando una plantilla recurrente, queda la
  // referencia — así el sistema sabe que ya quedó cubierto ese mes.
  templateId?: string;
  createdByEmail: string;
  createdAt: string;
  // Rastro de edición (ya se puede corregir un gasto guardado, no solo borrarlo)
  editedAt?: string;
  editedByEmail?: string;
}

// Gasto fijo que se repite mes a mes (renta, planilla, internet...). No crea el
// gasto solo: cada mes aparece como "pendiente de confirmar" hasta que un admin
// lo confirma (pudiendo ajustar el monto si cambió) — así no hay que escribir
// categoría + monto + fecha desde cero cada vez, ni se corre el riesgo de
// olvidarlo un mes.
export interface ExpenseTemplate {
  id: string;
  categoryId: string;
  defaultAmount: number;
  note?: string;
  active: boolean; // se puede desactivar sin perder el historial de gastos que ya generó
  createdByEmail: string;
  createdAt: string;
}

// Costo chiquito que se suma a CADA prenda vendida (planchado, bolsa/empaque,
// plástico + etiqueta, etc.) al calcular la ganancia real — a diferencia de los
// `Expense` de arriba, este NO se registra como un monto del mes: el sistema lo
// multiplica solo por la cantidad de prendas vendidas en el rango. Editable en
// cualquier momento si cambia el precio (ej. suben las bolsas).
export interface UnitCostItem {
  id: string;
  label: string; // ej. "Planchado", "Empaque (bolsa)", "Plástico + etiqueta"
  amount: number; // Q por cada prenda vendida
}

// Configuración financiera general del negocio — un solo documento en Firestore,
// editable en cualquier momento (ej. si el banco cambia su tasa, o cambia el %
// de comisión de la vendedora de un mes a otro).
export interface FinanceSettings {
  // Comisión que cobra el procesador de tarjeta (ej. Visa) por cada transacción
  // — SOLO aplica a lo que se pagó con tarjeta.
  cardCommissionPercent: number; // ej. 5 significa 5%
  // IVA de la factura que se genera en pagos con tarjeta Y con transferencia/
  // depósito (en efectivo/otro no se genera factura, así que no aplica).
  invoiceTaxPercent: number;
  // % que recibe la vendedora sobre la ganancia neta del periodo (ya descontado
  // el precio por prenda, los costos por prenda, la comisión de tarjeta y el IVA).
  vendorCommissionPercent: number;
  // Costos fijos por cada prenda vendida (planchado, empaque, plástico, etc.)
  unitCosts: UnitCostItem[];
  updatedByEmail?: string;
  updatedAt?: string;
}

// ---- Cierre del día ----
// Lo envía la vendedora al terminar la jornada: guarda una "foto" de los totales
// del día y el efectivo que ella contó en caja, para que la administradora lo vea
// en el sistema y compare contra lo que dice el sistema. Hay UN cierre por día
// (el id es la fecha); si se vuelve a enviar el mismo día, se actualiza.
export interface DailyClosing {
  id: string; // igual a `date` (YYYY-MM-DD)
  date: string;
  closedByEmail: string;
  closedAt: string;
  salesCount: number; // ventas completadas
  itemsCount: number; // prendas vendidas
  totalSold: number;
  discountTotal: number;
  cancelledCount: number; // ventas anuladas ese día
  returnsTotal?: number; // devoluciones aceptadas ese día (saldo a favor; restan de ventas, no mueven la caja)
  // Ventas de ESE día registradas después de enviar el cierre (a la vendedora se le pasaron).
  // El cierre queda como se envió; esto explica un sobrante de caja y avisa a la administradora.
  lateSalesCount?: number;
  lateSalesTotal?: number;
  lateSalesCash?: number;
  byMethod: Record<string, number>; // total por método de pago (cash, card, transfer, balance, other)
  // Caja corriente: efectivo con que se abrió + efectivo cobrado desde el cierre
  // anterior = efectivo esperado. La vendedora cuenta, y lo que NO se envía a la
  // administradora se queda en caja y es el "efectivo de apertura" del siguiente cierre.
  openingCash: number; // caja chica con que arrancó (lo que quedó en caja en el cierre anterior)
  cashSales: number; // efectivo cobrado en ventas desde el cierre anterior
  reservationCash?: number; // abonos de apartados (siempre efectivo) desde el cierre anterior
  purchasesTotal: number; // compras pagadas de la caja chica desde el cierre anterior
  expectedCash: number; // openingCash + cashSales + reservationCash - purchasesTotal
  countedCash: number; // efectivo que contó la vendedora
  difference: number; // contado - esperado (positivo = sobra, negativo = falta)
  sentToAdmin: number; // efectivo que se separó para enviar a la administradora (ej. cada viernes)
  keptInBox: number; // countedCash - sentToAdmin: lo que queda disponible en caja
  note?: string;
  // Dos fondos por separado (desde v57; los cierres anteriores no traen estos campos).
  // Los totales de arriba (expectedCash, countedCash, keptInBox) son la SUMA de ambos.
  fundAmount?: number; // fondo fijo de la caja chica (Q1,000)
  fundExpected?: number; // lo que debía haber en caja chica
  salesExpected?: number; // lo que debía haber de efectivo de ventas
  fundCounted?: number;
  salesCounted?: number;
  fundKept?: number; // queda en caja chica (después de pasar dinero entre fondos)
  salesKept?: number; // efectivo de ventas que queda sin enviar
  // Paquetes web entregados desde el cierre anterior. Su efectivo se guarda aparte (no entra a lo de arriba).
  packagesCount?: number;
  packagesByMethod?: Record<string, number>;
  packagesCashSent?: number;
  packagesCashKept?: number;
  deliveriesTotal?: number; // efectivo de ventas enviado ("Cerrar semana") desde el cierre anterior
  // Lo marca la administradora al revisarlo
  seenByEmail?: string;
  seenAt?: string;
}

// ---- Compras pagadas de la caja chica ----
// Cuando la vendedora saca dinero de la caja chica para comprar algo de la tienda
// (mantenimiento del local, bolsas, limpieza...), lo registra aquí con el detalle
// y el monto. Esto resta de la caja chica en el cierre del día y, además, cuenta
// como gasto en el Resumen de rentabilidad. Una compra mal registrada no se borra:
// se ANULA (queda el rastro, igual que las ventas).
export interface CashPurchase {
  id: string;
  date: string; // YYYY-MM-DD
  description: string; // qué se compró
  amount: number;
  note?: string;
  status: 'ACTIVE' | 'VOIDED';
  createdByEmail: string;
  createdByUid: string;
  createdAt: string;
  voidedByEmail?: string;
  voidedAt?: string;
}

// ---- Devoluciones (excepción a la política de no devoluciones) ----
// La clienta NO recibe efectivo: se le acredita saldo a favor. La prenda queda
// "por revisar" hasta que la administradora decide qué hacer con ella.

export type ReturnItemStatus = 'PENDING_REVIEW' | 'REENTERED' | 'DISCARDED';

export interface ReturnItem {
  id: string;
  code: string;
  name: string;
  quantity: number;
  lotId: string;
  lotLabel: string;
  lotColor?: string;
  creditPerUnit: number; // lo que pagó la clienta por cada una (con descuentos)
  // ---- Decisión de la administradora (mientras no se decide: PENDING_REVIEW) ----
  status: ReturnItemStatus;
  resolvedAt?: string;
  resolvedByEmail?: string;
  resolutionNote?: string;      // motivo: "rota", "manchada", "buen estado"...
  reenteredLotId?: string;      // lote donde volvió a entrar
  reenteredLotLabel?: string;
}

export interface ReturnRecord {
  id: string;
  correlative: number;
  date: string; // ISO
  // 'RETURN' (o sin campo) = devolución de clienta con saldo a favor.
  // 'DAMAGE' = prenda dañada reportada por la vendedora: sin clienta, sin saldo,
  // y la prenda SALE del stock de su lote hasta que la administradora decida.
  kind?: 'RETURN' | 'DAMAGE';
  customerId: string; // vacío en 'DAMAGE'
  customerName: string; // vacío en 'DAMAGE'
  customerCode?: string;
  authorizedBy?: string; // quién autorizó la devolución (se autoriza por llamada)
  reason: string; // por qué se aceptó la devolución / qué tiene dañada la prenda
  items: ReturnItem[];
  totalCredit: number;
  saleId?: string;
  createdByEmail: string;
}

// ---- Ventas en línea (solo administradora) ----
// Todo esto vive en colecciones propias (webItems, webSales, webSettings) cuyas reglas de
// Firebase solo permiten leer/escribir a la administradora: la vendedora no puede verlas
// ni por la app ni por ningún otro medio. No tocan el inventario ni los cierres de la tienda.
export interface WebItem {
  id: string;
  code: string; // termina en "w" (ej. BLU-60w) para no confundirlo con el de tienda
  name: string;
  price: number; // precio web
  cost?: number; // costo de la prenda; si falta se usa el "Precio por prenda" de la tienda
  createdAt: string;
}

export interface WebSaleItem {
  id: string;
  itemId?: string;
  code: string;
  name: string;
  quantity: number;
  pricePerUnit: number;
  discount: number; // Q total de la línea
  cost?: number; // costo por prenda guardado al vender (si el catálogo web lo tenía)
}

export interface WebSale {
  id: string;
  correlative: number;
  date: string; // ISO
  items: WebSaleItem[];
  payments: SalePayment[];
  // Envío: 'none' = sin envío / lo paga la clienta directo al mensajero (no afecta finanzas);
  // 'included' = la clienta pagó el envío junto con la compra (shippingCharged) y la tienda
  // le paga a la mensajería (shippingCost).
  shippingMode: 'none' | 'included';
  shippingCharged: number;
  shippingCost: number;
  // Datos de la clienta (solo se ven en este registro; no se guardan como clienta).
  customerName?: string;
  phone?: string;
  address?: string;
  department?: string;
  trackingNumber?: string;
  note?: string;
  status: 'COMPLETED' | 'CANCELLED';
  createdByEmail: string;
  cancelledAt?: string;
  cancelledByEmail?: string;
  storePickup?: boolean; // la clienta recoge en la tienda (crea un paquete)
  payOnPickup?: boolean; // paga al recoger: payments va vacío y el pago queda en el paquete
}

// Saldo a favor de ventas web (ej. una clienta depositó de más por error). Solo para la
// administradora; independiente de los saldos de la tienda.
export interface WebCreditMovement {
  id: string;
  date: string;
  type: 'ADD' | 'USED' | 'RESTORED' | 'SUBTRACT';
  amount: number; // con signo: + suma al saldo, − lo resta
  note?: string;
  saleId?: string;
  byEmail: string;
}
export interface WebCredit {
  id: string;
  name: string;
  phone?: string;
  balance: number;
  createdAt: string;
  movements: WebCreditMovement[];
}

export interface WebSettings {
  // % de comisión de vendedora sobre la ganancia neta de ventas web (0 por ahora).
  vendorCommissionPercent: number;
  // Costos por cada prenda web vendida (ej. planchado) y por cada pedido (ej. bolsa web, caja).
  perItemCosts: UnitCostItem[];
  perOrderCosts: UnitCostItem[];
  updatedByEmail?: string;
  updatedAt?: string;
}

// Paquete de una venta web que la clienta recoge en la tienda. Lo ve la vendedora (sin costos ni detalle).
export interface WebPackage {
  id: string; // igual al id de la venta web
  webCorrelative: number;
  customerName: string;
  phone?: string;
  note?: string;
  pieces: number;
  payOnPickup: boolean; // true = se cobra al entregar
  amountDue: number; // 0 si ya estaba pagado
  status: 'PENDING_SEND' | 'SENT' | 'RECEIVED' | 'DELIVERED' | 'CANCELLED';
  createdAt: string;
  createdByEmail: string;
  sentAt?: string;
  receivedAt?: string;
  receivedByEmail?: string;
  deliveredAt?: string;
  deliveredByEmail?: string;
  payments?: SalePayment[];
}

// Envío de efectivo a la administradora ("Cerrar semana"): cuánto y de qué días.
export interface CashDelivery {
  id: string;
  from: string; // YYYY-MM-DD
  to: string;
  days: { date: string; cash: number; purchases: number; net: number }[]; // net = lo enviado de ese día
  salesAmount: number; // efectivo de ventas y abonos enviado
  packagesAmount: number; // sobre de paquetes web
  note?: string;
  status: 'ACTIVE' | 'VOIDED';
  createdAt: string;
  createdByEmail: string;
}

// Costo real de un lote (solo administradora). id = id del lote.
export interface LotCost {
  id: string;
  code: string;
  label: string;
  cost: number; // lo que costó cada prenda (promedio si en la entrega había costos distintos)
  extras: { label: string; amount: number }[]; // planchado, empaque... que sí aplican, por prenda
  createdAt: string;
}
