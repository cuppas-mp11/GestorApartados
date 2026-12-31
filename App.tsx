import React, { useState, useEffect, useMemo } from 'react';
import { EnvBanner } from './components/EnvBanner';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  runTransaction,
  arrayUnion,
  getDocs,
  writeBatch,
  increment,
  deleteField,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  Reservation,
  ReservationStatus,
  InventoryItem,
  Payment,
  UserRole,
  EditLogEntry,
  Customer,
  Lot,
  Sale,
  SaleStatus,
  StockAllocation,
  CreditTransaction, ReturnRecord, ReturnItem, WebItem, WebSale, WebSettings, WebCredit,
  DailyClosing,
  CashPurchase,
  ReservationRenewal,
  ReservationRenewalLine,
  SalePayment,
  WebPackage,
  CashDelivery,
  LotCost,
  GarmentPriceEntry,
  Expense,
  ExpenseCategoryItem,
  ExpenseFrequency,
  ExpenseTemplate,
  FinanceSettings,
  LotColorSettings,
} from './types';
import { ReservationForm } from './components/ReservationForm';
import { ReservationTable } from './components/ReservationTable';
import { Stats } from './components/Stats';
import { InventoryManager } from './components/InventoryManager';
import { StockEntryForm } from './components/StockEntryForm';
import { LotsPanel } from './components/LotsPanel';
import { WebSalesPage } from './components/WebSalesPage';
import { ColorCalendar } from './components/ColorCalendar';
import { CustomerManager } from './components/CustomerManager';
import { CustomerBalances } from './components/CustomerBalances';
import { ExportMenu } from './components/ExportMenu';
import { GarmentPriceCard } from './components/GarmentPriceCard';
import { ConfirmHost, confirmDialog, infoDialog } from './components/ConfirmDialog';
import { DailyClosingButton } from './components/DailyClosingButton';
import { PastSalesImportPanel } from './components/PastSalesImportPanel';
import { InitialLoadPanel } from './components/InitialLoadPanel';
import { AbonosApartadosCard } from './components/AbonosApartadosCard';
import { RenewalNotice } from './components/RenewalNotice';
import { RenewedItemsPanel } from './components/RenewedItemsPanel';
import { ReservationAlerts } from './components/ReservationAlerts';
import { PurchasesPanel } from './components/PurchasesPanel';
import { PackagesPanel } from './components/PackagesPanel';
import { WeekCloseButton } from './components/WeekCloseButton';
import { LotCostsCard } from './components/LotCostsCard';
import { ClosingsPanel } from './components/ClosingsPanel';
import { ExpensesPanel } from './components/ExpensesPanel';
import { FinanceSettingsCard } from './components/FinanceSettingsCard';
import { ProfitabilitySummary } from './components/ProfitabilitySummary';
import { DataResetPanel } from './components/DataResetPanel';
import { LotColorSettingsCard } from './components/LotColorSettingsCard';
import { InventoryCatalogTable } from './components/InventoryCatalogTable';
import { QuickSaleForm } from './components/QuickSaleForm';
import { EditSaleModal } from './components/EditSaleModal';
import { SalesHistory } from './components/SalesHistory';
import { SalesStats } from './components/SalesStats';
import { TodaySalesHistory } from './components/TodaySalesHistory';
import { SalesExportMenu } from './components/SalesExportMenu';
import { Login } from './components/Login';
import { ReturnsPanel } from './components/ReturnsPanel';
import { CustomerCreditCard } from './components/CustomerCreditCard';
import { Sidebar, Page } from './components/Sidebar';
import {
  isOverdue,
  generateId,
  getTotalPrice,
  getTotalPaid,
  getBalance,
  getNextCustomerCode,
  getDayClosingTotals,
  getPreviousClosing,
  getCashSalesSince,
  getPurchasesSince,
  getReservationCashSince,
  getLatestColorDelivery,
  isNoColorCode, isNoColorItem, formatLotColorCode, buildColorLotLabel, getLotColorForDate,
  registerNoColorCodes,
  getLotColorStyle,
  getReservationAlerts,
  getEffectivePriceForLot,
  getLotStage,
  getStageInfo,
  getPettyCashSnapshot,
  splitCash,
  PETTY_CASH_FUND,
  getPackageSummary,
  getPaidWebSales,
  getPackageEnvelope,
  getDeliveredSince,
  aggregateStockNeeds,
  getCandidateLotsForCode,
  formatCurrency,
  normalizeSale,
  getLocalDateStr,
  isSameLocalDay,
  DEFAULT_LOT_COLOR_SETTINGS, DEFAULT_WEB_SETTINGS, getWebSaleTotal, normalizeText } from './utils';

const RESERVATIONS_COLLECTION = 'reservations';
const INVENTORY_COLLECTION = 'inventory';
const CUSTOMERS_COLLECTION = 'customers';
const LOTS_COLLECTION = 'lots';
const SALES_COLLECTION = 'sales';
const CREDIT_LEDGER_COLLECTION = 'creditLedger';
const RETURNS_COLLECTION = 'returns';
const WEB_SALES_COLLECTION = 'webSales';
const PACKAGES_COLLECTION = 'packages';
const DELIVERIES_COLLECTION = 'cashDeliveries';
const LOT_COSTS_COLLECTION = 'lotCosts';
const WEB_ITEMS_COLLECTION = 'webItems';
const WEB_CREDITS_COLLECTION = 'webCredits';
const WEB_SETTINGS_DOC = 'main';
const WEB_SETTINGS_COLLECTION = 'webSettings';
const LEGACY_LOT_PREFIX = '__legacy__';
const DAILY_CLOSINGS_COLLECTION = 'dailyClosings';
const CASH_PURCHASES_COLLECTION = 'cashPurchases';
const LOT_COLOR_SETTINGS_COLLECTION = 'lotColorSettings';
const LOT_COLOR_SETTINGS_DOC_ID = 'config';
const GARMENT_PRICE_DOC_ID = 'garmentPrice'; // settings/garmentPrice: historial de Precio por prenda
const EXPENSE_CATEGORIES_COLLECTION = 'expenseCategories';
const EXPENSE_TEMPLATES_COLLECTION = 'expenseTemplates';
const EXPENSES_COLLECTION = 'expenses';
const SETTINGS_COLLECTION = 'settings';
const FINANCE_SETTINGS_DOC_ID = 'finance';
const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  cardCommissionPercent: 0,
  invoiceTaxPercent: 0,
  vendorCommissionPercent: 0,
  unitCosts: [],
};

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [role, setRole] = useState<UserRole | null>(null);
  const [roleLoading, setRoleLoading] = useState(true);

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  // Oferta, Pieza verano y Joyas: nunca llevan descuento de lote (se registra antes de pintar la pantalla)
  useMemo(() => registerNoColorCodes(inventory), [inventory]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [lotColorSettings, setLotColorSettings] = useState<LotColorSettings>(DEFAULT_LOT_COLOR_SETTINGS);
  const [sales, setSales] = useState<Sale[]>([]);
  const [creditLedger, setCreditLedger] = useState<CreditTransaction[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  // Ventas en línea: solo la administradora las lee (ver GUIA_FIREBASE.md, Paso 21).
  const [webSales, setWebSales] = useState<WebSale[]>([]);
  const [packages, setPackages] = useState<WebPackage[]>([]);
  const [deliveries, setDeliveries] = useState<CashDelivery[]>([]);
  const [lotCosts, setLotCosts] = useState<LotCost[]>([]);
  const [webItems, setWebItems] = useState<WebItem[]>([]);
  const [webSettings, setWebSettings] = useState<WebSettings>(DEFAULT_WEB_SETTINGS);
  const [webCredits, setWebCredits] = useState<WebCredit[]>([]);
  const [webFormOnOpen, setWebFormOnOpen] = useState(false);
  const pendingReturnsCount = returns.reduce((n, r) => n + r.items.filter((i) => i.status === 'PENDING_REVIEW').length, 0);
  const [closings, setClosings] = useState<DailyClosing[]>([]);
  const [renewalNotice, setRenewalNotice] = useState<{ res: Reservation; renewal: ReservationRenewal } | null>(null);
  const [purchases, setPurchases] = useState<CashPurchase[]>([]);
  const [garmentPrices, setGarmentPrices] = useState<GarmentPriceEntry[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<ExpenseCategoryItem[]>([]);
  const [expenseTemplates, setExpenseTemplates] = useState<ExpenseTemplate[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [financeSettings, setFinanceSettings] = useState<FinanceSettings>(DEFAULT_FINANCE_SETTINGS);
  const [dataLoading, setDataLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'OVERDUE' | 'PENDING' | 'PAID' | 'CANCELLED' | 'DELETED'>('ALL');

  const [page, setPage] = useState<Page>('inicio');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [saleMode, setSaleMode] = useState<'quick' | 'history'>('quick');
  // Para la vendedora el Resumen del día va hasta abajo y oculto por
  // seguridad (su pantalla puede estar a la vista de otras personas) — el
  // admin siempre lo ve, así que este estado solo aplica a su vista.
  const [showSalesStatsForEmployee, setShowSalesStatsForEmployee] = useState(false);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const [aliases, setAliases] = useState<Record<string, string>>({});
  const [resetBusy, setResetBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Leer el rol del usuario actual (admin / employee) desde la colección "roles"
  useEffect(() => {
    if (!user) {
      setRole(null);
      return;
    }
    setRoleLoading(true);
    const unsubRole = onSnapshot(
      doc(db, 'roles', user.uid),
      (snap) => {
        if (snap.exists()) {
          setRole((snap.data().role as UserRole) || 'employee');
        } else {
          setRole('employee');
        }
        setRoleLoading(false);
      },
      () => {
        setRole('employee');
        setRoleLoading(false);
      }
    );
    return () => unsubRole();
  }, [user]);

  // Alias de cada correo (asignados a mano en Firebase, colección "roles"), para
  // mostrar "Vendió: Ana" en vez del correo completo en toda la app.
  useEffect(() => {
    if (!user) return;
    const unsubAliases = onSnapshot(
      collection(db, 'roles'),
      (snapshot) => {
        const map: Record<string, string> = {};
        snapshot.docs.forEach((d) => {
          const data = d.data() as { email?: string; alias?: string; Alias?: string };
          // Acepta "alias" o "Alias" (por si en Firebase se escribió con mayúscula),
          // para que no dependa de cómo se haya tecleado el nombre del campo.
          const aliasValue = data.alias || data.Alias;
          if (data.email && aliasValue) map[data.email] = aliasValue;
        });
        setAliases(map);
      },
      (error) => console.error('Error leyendo alias:', error)
    );
    return () => unsubAliases();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setDataLoading(true);

    const unsubDeliveries = onSnapshot(
      collection(db, DELIVERIES_COLLECTION),
      (snapshot) => setDeliveries(snapshot.docs.map((d) => d.data() as CashDelivery)),
      (error) => console.error('Error leyendo envíos de efectivo:', error)
    );

    const unsubPackages = onSnapshot(
      collection(db, PACKAGES_COLLECTION),
      (snapshot) => setPackages(snapshot.docs.map((d) => d.data() as WebPackage)),
      (error) => console.error('Error leyendo paquetes:', error)
    );

    const unsubReservations = onSnapshot(
      collection(db, RESERVATIONS_COLLECTION),
      (snapshot) => {
        const data = snapshot.docs.map((d) => d.data() as Reservation);
        data.sort((a, b) => b.correlative - a.correlative);
        setReservations(data);
        setDataLoading(false);
      },
      (error) => {
        console.error('Error leyendo reservaciones:', error);
        setDataLoading(false);
      }
    );

    const unsubInventory = onSnapshot(
      collection(db, INVENTORY_COLLECTION),
      (snapshot) => {
        setInventory(snapshot.docs.map((d) => d.data() as InventoryItem));
      },
      (error) => console.error('Error leyendo inventario:', error)
    );

    const unsubCustomers = onSnapshot(
      collection(db, CUSTOMERS_COLLECTION),
      (snapshot) => {
        setCustomers(snapshot.docs.map((d) => d.data() as Customer));
      },
      (error) => console.error('Error leyendo clientes:', error)
    );

    const unsubLots = onSnapshot(
      collection(db, LOTS_COLLECTION),
      (snapshot) => {
        setLots(snapshot.docs.map((d) => d.data() as Lot));
      },
      (error) => console.error('Error leyendo lotes:', error)
    );

    const unsubSales = onSnapshot(
      collection(db, SALES_COLLECTION),
      (snapshot) => {
        const data = snapshot.docs.map((d) => normalizeSale(d.data()));
        data.sort((a, b) => b.correlative - a.correlative);
        setSales(data);
      },
      (error) => console.error('Error leyendo ventas:', error)
    );

    const unsubCreditLedger = onSnapshot(
      collection(db, CREDIT_LEDGER_COLLECTION),
      (snapshot) => {
        const data = snapshot.docs.map((d) => d.data() as CreditTransaction);
        data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setCreditLedger(data);
      },
      (error) => console.error('Error leyendo saldos:', error)
    );

    const unsubReturns = onSnapshot(
      collection(db, RETURNS_COLLECTION),
      (snapshot) => {
        const data = snapshot.docs.map((d) => d.data() as ReturnRecord);
        data.sort((a, b) => b.correlative - a.correlative);
        setReturns(data);
      },
      (error) => console.error('Error leyendo devoluciones:', error)
    );

    const unsubClosings = onSnapshot(
      collection(db, DAILY_CLOSINGS_COLLECTION),
      (snapshot) => setClosings(snapshot.docs.map((d) => d.data() as DailyClosing)),
      (error) => console.error('Error leyendo cierres del día:', error)
    );

    const unsubPurchases = onSnapshot(
      collection(db, CASH_PURCHASES_COLLECTION),
      (snapshot) => {
        const data = snapshot.docs.map((d) => d.data() as CashPurchase);
        data.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
        setPurchases(data);
      },
      (error) => console.error('Error leyendo compras:', error)
    );

    // Configuración de colores de lotes: cualquier usuario autenticado la lee
    // (la vendedora la necesita para saber a qué precio vender), pero solo un
    // admin puede cambiarla (ver GUIA_FIREBASE.md).
    const unsubLotColorSettings = onSnapshot(
      doc(db, LOT_COLOR_SETTINGS_COLLECTION, LOT_COLOR_SETTINGS_DOC_ID),
      (snap) => setLotColorSettings(snap.exists() ? (snap.data() as LotColorSettings) : DEFAULT_LOT_COLOR_SETTINGS),
      (error) => console.error('Error leyendo configuración de colores de lotes:', error)
    );

    return () => {
      unsubReservations();
      unsubPackages();
      unsubDeliveries();
      unsubPurchases();
      unsubInventory();
      unsubCustomers();
      unsubLots();
      unsubSales();
      unsubCreditLedger();
      unsubReturns();
      unsubClosings();
      unsubLotColorSettings();
    };
  }, [user]);

  // Fase 3 — Costos, gastos y rentabilidad: colecciones visibles SOLO para admin.
  // Las reglas de Firestore ya lo exigen (ver GUIA_FIREBASE.md); aquí además
  // evitamos intentar suscribirse si el usuario no es admin, para no generar
  // errores de "permiso denegado" en la consola de una empleada.
  useEffect(() => {
    if (!user || role !== 'admin') {
      setGarmentPrices([]);
      setExpenseCategories([]);
      setExpenseTemplates([]);
      setExpenses([]);
      setFinanceSettings(DEFAULT_FINANCE_SETTINGS);
      setWebSales([]);
      setWebItems([]);
      setWebSettings(DEFAULT_WEB_SETTINGS);
      setWebCredits([]);
      return;
    }

    const unsubLotCosts = onSnapshot(
      collection(db, LOT_COSTS_COLLECTION),
      (snapshot) => setLotCosts(snapshot.docs.map((d) => d.data() as LotCost)),
      (error) => console.error('Error leyendo costos por lote:', error)
    );
    const unsubWebSales = onSnapshot(
      collection(db, WEB_SALES_COLLECTION),
      (snapshot) => setWebSales((snapshot.docs.map((d) => d.data() as WebSale)).sort((a, b) => b.correlative - a.correlative)),
      (error) => console.error('Error leyendo ventas web:', error)
    );
    const unsubWebItems = onSnapshot(
      collection(db, WEB_ITEMS_COLLECTION),
      (snapshot) => setWebItems(snapshot.docs.map((d) => d.data() as WebItem)),
      (error) => console.error('Error leyendo catálogo web:', error)
    );
    const unsubWebCredits = onSnapshot(
      collection(db, WEB_CREDITS_COLLECTION),
      (snapshot) => setWebCredits(snapshot.docs.map((d) => d.data() as WebCredit)),
      (error) => console.error('Error leyendo saldos web:', error)
    );
    const unsubWebSettings = onSnapshot(
      doc(db, WEB_SETTINGS_COLLECTION, WEB_SETTINGS_DOC),
      (snap) => setWebSettings(snap.exists() ? { ...DEFAULT_WEB_SETTINGS, ...(snap.data() as WebSettings) } : DEFAULT_WEB_SETTINGS),
      (error) => console.error('Error leyendo costos web:', error)
    );

    const unsubGarmentPrices = onSnapshot(
      doc(db, SETTINGS_COLLECTION, GARMENT_PRICE_DOC_ID),
      (snap) => setGarmentPrices(snap.exists() ? ((snap.data().entries || []) as GarmentPriceEntry[]) : []),
      (error) => console.error('Error leyendo precio por prenda:', error)
    );

    const unsubExpenseCategories = onSnapshot(
      collection(db, EXPENSE_CATEGORIES_COLLECTION),
      (snapshot) => setExpenseCategories(snapshot.docs.map((d) => d.data() as ExpenseCategoryItem)),
      (error) => console.error('Error leyendo categorías de gasto:', error)
    );

    const unsubExpenseTemplates = onSnapshot(
      collection(db, EXPENSE_TEMPLATES_COLLECTION),
      (snapshot) => setExpenseTemplates(snapshot.docs.map((d) => d.data() as ExpenseTemplate)),
      (error) => console.error('Error leyendo plantillas de gasto:', error)
    );

    const unsubExpenses = onSnapshot(
      collection(db, EXPENSES_COLLECTION),
      (snapshot) => setExpenses(snapshot.docs.map((d) => d.data() as Expense)),
      (error) => console.error('Error leyendo gastos:', error)
    );

    const unsubSettings = onSnapshot(
      doc(db, SETTINGS_COLLECTION, FINANCE_SETTINGS_DOC_ID),
      (snap) => setFinanceSettings(snap.exists() ? (snap.data() as FinanceSettings) : DEFAULT_FINANCE_SETTINGS),
      (error) => console.error('Error leyendo configuración financiera:', error)
    );

    return () => {
      unsubGarmentPrices();
      unsubExpenseCategories();
      unsubExpenseTemplates();
      unsubExpenses();
      unsubSettings();
      unsubLotCosts();
      unsubWebSales();
      unsubWebItems();
      unsubWebSettings();
      unsubWebCredits();
    };
  }, [user, role]);

  // ---- Motor de stock (Fase 2) ----
  // Descuenta stock de los lotes más antiguos primero (FIFO), dentro de una
  // transacción de Firestore para que dos ventas/apartados simultáneos no
  // puedan "vender" la misma prenda dos veces. Si no alcanza, no escribe nada
  // y lanza un error con el mensaje para mostrarle a quien está vendiendo.
  const allocateAndDecrementStock = async (
    needs: { code: string; quantity: number }[]
  ): Promise<StockAllocation[]> => {
    const aggregated = aggregateStockNeeds(needs);
    let allocations: StockAllocation[] = [];

    await runTransaction(db, async (transaction) => {
      allocations = [];
      const updates: { ref: ReturnType<typeof doc>; newRemaining: number }[] = [];

      for (const need of aggregated) {
        const candidates = getCandidateLotsForCode(need.code, lots);
        let remaining = need.quantity;

        for (const lot of candidates) {
          if (remaining <= 0) break;
          const ref = doc(db, LOTS_COLLECTION, lot.id);
          const snap = await transaction.get(ref);
          if (!snap.exists()) continue;
          const fresh = snap.data() as Lot;
          const take = Math.min(fresh.quantityRemaining, remaining);
          if (take > 0) {
            updates.push({ ref, newRemaining: fresh.quantityRemaining - take });
            allocations.push({ lotId: lot.id, code: need.code, quantity: take });
            remaining -= take;
          }
        }

        if (remaining > 0) {
          const item = inventory.find((i) => i.code === need.code);
          const available = need.quantity - remaining;
          throw new Error(
            `No hay suficiente stock de "${item?.name || need.code}". Disponible: ${available}, se necesitaban ${need.quantity}.`
          );
        }
      }

      for (const u of updates) {
        transaction.update(u.ref, { quantityRemaining: u.newRemaining });
      }
    });

    return allocations;
  };

  // Descuenta stock de lotes ELEGIDOS a mano (apartados con lote). Una sola
  // transacción: si algún lote ya no tiene suficiente, no se descuenta nada.
  const allocateFromChosenLots = async (
    needs: { lotId: string; code: string; quantity: number }[]
  ): Promise<StockAllocation[]> => {
    const byLot = new Map<string, { code: string; quantity: number }>();
    for (const n of needs) {
      const cur = byLot.get(n.lotId) || { code: n.code, quantity: 0 };
      cur.quantity += n.quantity;
      byLot.set(n.lotId, cur);
    }
    const allocations: StockAllocation[] = [];
    await runTransaction(db, async (transaction) => {
      allocations.length = 0;
      const writes: { ref: ReturnType<typeof doc>; newRemaining: number }[] = [];
      for (const [lotId, need] of byLot) {
        const ref = doc(db, LOTS_COLLECTION, lotId);
        const snap = await transaction.get(ref);
        if (!snap.exists()) throw new Error('El lote elegido ya no existe. Vuelve a elegir el lote.');
        const lot = snap.data() as Lot;
        if (lot.quantityRemaining < need.quantity) {
          throw new Error(`No hay suficiente stock en el lote ${lot.label}. Disponible: ${lot.quantityRemaining}, se necesitaban ${need.quantity}.`);
        }
        writes.push({ ref, newRemaining: lot.quantityRemaining - need.quantity });
        allocations.push({ lotId, code: need.code, quantity: need.quantity });
      }
      for (const w of writes) transaction.update(w.ref, { quantityRemaining: w.newRemaining });
    });
    return allocations;
  };

  // Devuelve stock a los lotes de origen (al liberar/eliminar un apartado o
  // anular una venta). Si algún lote ya no existe (fue borrado por un admin),
  // simplemente se omite esa porción.
  const restoreStock = async (allocations?: StockAllocation[]) => {
    if (!allocations || allocations.length === 0) return;
    await runTransaction(db, async (transaction) => {
      const refs = allocations.map((a) => doc(db, LOTS_COLLECTION, a.lotId));
      const snaps = await Promise.all(refs.map((r) => transaction.get(r)));
      snaps.forEach((snap, idx) => {
        if (!snap.exists()) return;
        const fresh = snap.data() as Lot;
        transaction.update(refs[idx], { quantityRemaining: fresh.quantityRemaining + allocations[idx].quantity });
      });
    });
  };

  // Antes de guardar el apartado, asegura que exista un perfil de cliente
  // (o lo actualiza si el teléfono cambió), y le asigna el código correcto.
  const addReservation = async (reservation: Reservation) => {
    const trimmedName = reservation.customerName.trim();
    const existing = customers.find(
      (c) => normalizeText(c.name.trim()) === normalizeText(trimmedName)
    );

    let customerCode: string;
    if (existing) {
      customerCode = existing.code;
      if (existing.phone !== reservation.phoneNumber) {
        await updateDoc(doc(db, CUSTOMERS_COLLECTION, existing.id), { phone: reservation.phoneNumber });
      }
    } else {
      customerCode = getNextCustomerCode(customers);
      const newCustomer: Customer = {
        id: generateId(),
        code: customerCode,
        name: trimmedName,
        phone: reservation.phoneNumber,
      };
      await setDoc(doc(db, CUSTOMERS_COLLECTION, newCustomer.id), newCustomer);
    }

    // Descuenta el stock de las prendas apartadas (lanza error si no alcanza,
    // y en ese caso no se guarda el apartado — ReservationForm muestra el aviso).
    // Las prendas con lote elegido salen de ESE lote; las que no traen lote
    // (datos viejos) siguen el FIFO de siempre.
    const chosen = reservation.items.filter((it) => it.lotId);
    const noLot = reservation.items.filter((it) => !it.lotId);
    const stockAllocations: StockAllocation[] = [];
    if (chosen.length > 0) {
      stockAllocations.push(
        ...(await allocateFromChosenLots(chosen.map((it) => ({ lotId: it.lotId as string, code: it.code, quantity: it.quantity }))))
      );
    }
    if (noLot.length > 0) {
      try {
        stockAllocations.push(...(await allocateAndDecrementStock(noLot.map((it) => ({ code: it.code, quantity: it.quantity })))));
      } catch (err) {
        await restoreStock(stockAllocations); // no dejar stock descontado si el apartado no se guarda
        throw err;
      }
    }

    await setDoc(doc(db, RESERVATIONS_COLLECTION, reservation.id), {
      ...reservation,
      customerName: trimmedName,
      customerCode,
      stockAllocations,
    });
  };

  // Agrega una clienta desde la Libreta (sin apartado). Pide lo mismo que apartados: nombre y teléfono de 8 dígitos.
  const addCustomer = async (name: string, phone: string): Promise<void> => {
    const trimmed = name.trim();
    const dupName = customers.find((c) => normalizeText(c.name.trim()) === normalizeText(trimmed));
    if (dupName) throw new Error(`Ya existe una clienta llamada "${dupName.name}" (${dupName.code}).`);
    const newCustomer: Customer = { id: generateId(), code: getNextCustomerCode(customers), name: trimmed, phone };
    await setDoc(doc(db, CUSTOMERS_COLLECTION, newCustomer.id), newCustomer);
  };


  // ---- Devoluciones (excepción a la política de no devoluciones) ----
  // La vendedora la registra DESPUÉS de que la administradora la aprobó. No sale
  // efectivo: la clienta queda con saldo a favor y la prenda queda "por revisar".
  const registerReturn = async (data: {
    customerId?: string;
    newCustomer?: { name: string; phone: string };
    reason: string;
    authorizedBy: string;
    items: Omit<ReturnItem, 'status'>[];
  }): Promise<void> => {
    if (data.items.length === 0) throw new Error('Agrega al menos una prenda devuelta.');
    const totalCredit = Math.round(data.items.reduce((a, i) => a + i.creditPerUnit * i.quantity, 0) * 100) / 100;
    if (!(totalCredit > 0)) throw new Error('El saldo a favor debe ser mayor a cero.');

    let customerRef;
    let newCustomerDoc: Customer | null = null;
    if (data.customerId) {
      customerRef = doc(db, CUSTOMERS_COLLECTION, data.customerId);
    } else if (data.newCustomer) {
      const name = data.newCustomer.name.trim();
      const dup = customers.find((c) => normalizeText(c.name.trim()) === normalizeText(name));
      if (dup) throw new Error(`Ya existe una clienta llamada "${dup.name}" (${dup.code}). Búscala en la lista.`);
      newCustomerDoc = { id: generateId(), code: getNextCustomerCode(customers), name, phone: data.newCustomer.phone, creditBalance: 0 };
      customerRef = doc(db, CUSTOMERS_COLLECTION, newCustomerDoc.id);
    } else {
      throw new Error('Elige o registra a la clienta.');
    }

    const returnId = generateId();
    const correlative = returns.length > 0 ? Math.max(...returns.map((r) => r.correlative)) + 1 : 1;

    // Prendas de antes de los colores que ya no tienen ningún lote (se agotaron): se crea
    // un lote "ANTERIOR" vacío para que la prenda tenga a dónde volver si se reingresa.
    const legacyLots: Lot[] = [];
    const finalItems = data.items.map((i) => {
      if (!i.lotId.startsWith(LEGACY_LOT_PREFIX)) return i;
      let lot = legacyLots.find((l) => l.code === i.code);
      if (!lot) {
        lot = { id: generateId(), code: i.code, label: 'ANTERIOR', entryDate: '2025-01-01T12:00:00.000Z', quantityIn: 0, quantityRemaining: 0, note: 'Creado por una devolución (la prenda ya no tenía lotes)', verificationStatus: 'confirmed', verifiedByEmail: user?.email || 'sistema', verifiedAt: new Date().toISOString() };
        legacyLots.push(lot);
      }
      return { ...i, lotId: lot.id, lotLabel: lot.label };
    });

    await runTransaction(db, async (transaction) => {
      let customer: Customer;
      if (newCustomerDoc) {
        customer = newCustomerDoc;
      } else {
        const snap = await transaction.get(customerRef);
        if (!snap.exists()) throw new Error('La clienta ya no existe en la libreta.');
        customer = snap.data() as Customer;
      }
      const now = new Date().toISOString();
      const record: ReturnRecord = {
        id: returnId,
        correlative,
        date: now,
        customerId: customerRef.id,
        customerName: customer.name,
        customerCode: customer.code,
        authorizedBy: data.authorizedBy.trim(),
        reason: data.reason.trim(),
        items: finalItems.map((i) => ({ ...i, status: 'PENDING_REVIEW' as const })),
        totalCredit,
        createdByEmail: user?.email || 'desconocido',
      };
      transaction.set(customerRef, { ...customer, creditBalance: (customer.creditBalance || 0) + totalCredit });
      legacyLots.forEach((l) => transaction.set(doc(db, LOTS_COLLECTION, l.id), l));
      transaction.set(doc(db, RETURNS_COLLECTION, returnId), record);
      const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
      const ledgerEntry: CreditTransaction = {
        id: ledgerRef.id,
        customerId: customerRef.id,
        customerName: customer.name,
        type: 'EARNED_RETURN',
        amount: totalCredit,
        date: now,
        returnId,
        note: `Devolución #${correlative}: ${data.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}`,
        createdByEmail: user?.email || 'desconocido',
      };
      transaction.set(ledgerRef, ledgerEntry);
    });
  };


  // Prenda dañada que la vendedora reporta SIN clienta: sale del stock de su lote
  // (ya no se puede vender) y queda "por revisar" para la administradora.
  const reportDamage = async (data: {
    reason: string;
    items: Omit<ReturnItem, 'status'>[];
  }): Promise<void> => {
    if (data.items.length === 0) throw new Error('Agrega la prenda dañada.');
    const returnId = generateId();
    const correlative = returns.length > 0 ? Math.max(...returns.map((r) => r.correlative)) + 1 : 1;
    await runTransaction(db, async (transaction) => {
      const lotRefs = data.items.map((i) => doc(db, LOTS_COLLECTION, i.lotId));
      const lotSnaps = await Promise.all(lotRefs.map((r) => transaction.get(r)));
      const need: Record<string, number> = {};
      data.items.forEach((i) => { need[i.lotId] = (need[i.lotId] || 0) + i.quantity; });
      lotSnaps.forEach((snap, idx) => {
        const item = data.items[idx];
        if (!snap.exists()) throw new Error(`El lote de "${item.name}" ya no existe.`);
        const lot = snap.data() as Lot;
        if (lot.quantityRemaining < need[item.lotId]) {
          throw new Error(`En el lote ${lot.label} de "${item.name}" solo quedan ${lot.quantityRemaining}.`);
        }
      });
      const done = new Set<string>();
      lotSnaps.forEach((snap, idx) => {
        const id = data.items[idx].lotId;
        if (done.has(id)) return;
        done.add(id);
        transaction.update(lotRefs[idx], { quantityRemaining: (snap.data() as Lot).quantityRemaining - need[id] });
      });
      const record: ReturnRecord = {
        id: returnId,
        correlative,
        kind: 'DAMAGE',
        date: new Date().toISOString(),
        customerId: '',
        customerName: '',
        reason: data.reason.trim(),
        items: data.items.map((i) => ({ ...i, creditPerUnit: 0, status: 'PENDING_REVIEW' as const })),
        totalCredit: 0,
        createdByEmail: user?.email || 'desconocido',
      };
      transaction.set(doc(db, RETURNS_COLLECTION, returnId), record);
    });
  };

  // La administradora decide qué pasa con cada prenda devuelta.
  const resolveReturnItem = async (
    returnId: string,
    itemId: string,
    decision: { type: 'REENTER_ORIGINAL' | 'REENTER_NEW' | 'DISCARD'; note: string }
  ): Promise<void> => {
    if (role !== 'admin') throw new Error('Solo la administradora puede decidir qué pasa con la prenda devuelta.');
    const retRef = doc(db, RETURNS_COLLECTION, returnId);
    await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(retRef);
      if (!snap.exists()) throw new Error('La devolución ya no existe.');
      const rec = snap.data() as ReturnRecord;
      const item = rec.items.find((i) => i.id === itemId);
      if (!item) throw new Error('No se encontró la prenda.');
      if (item.status !== 'PENDING_REVIEW') throw new Error('Esta prenda ya fue revisada.');
      const now = new Date().toISOString();
      const updated: ReturnItem = {
        ...item,
        resolvedAt: now,
        resolvedByEmail: user?.email || 'desconocido',
        resolutionNote: decision.note.trim(),
        status: decision.type === 'DISCARD' ? 'DISCARDED' : 'REENTERED',
      };

      if (decision.type === 'REENTER_ORIGINAL') {
        const lotRef = doc(db, LOTS_COLLECTION, item.lotId);
        const lotSnap = await transaction.get(lotRef);
        if (!lotSnap.exists()) throw new Error('Ese lote ya no existe. Elige "Lote nuevo".');
        const lot = lotSnap.data() as Lot;
        transaction.update(lotRef, { quantityRemaining: lot.quantityRemaining + item.quantity });
        updated.reenteredLotId = lotRef.id;
        updated.reenteredLotLabel = lot.label;
      } else if (decision.type === 'REENTER_NEW') {
        const inv = inventory.find((i) => i.code === item.code);
        const noColor = inv ? isNoColorItem(inv) : isNoColorCode(item.code);
        const entry = new Date();
        const originSnap = await transaction.get(doc(db, LOTS_COLLECTION, item.lotId));
        const newLot: Lot = {
          id: generateId(),
          code: item.code,
          costLotId: (originSnap.data() as Lot | undefined)?.costLotId || item.lotId,
          label: noColor ? `SIN COLOR ${formatLotColorCode(entry.toISOString())}` : buildColorLotLabel(entry, lotColorSettings),
          entryDate: entry.toISOString(),
          quantityIn: item.quantity,
          quantityRemaining: item.quantity,
          note: `Reingreso por devolución #${rec.correlative}`,
          // Lo crea la administradora: no necesita que la vendedora lo "verifique" como mercadería recibida.
          verificationStatus: 'confirmed',
          verifiedByEmail: user?.email || 'desconocido',
          verifiedAt: now,
          ...(noColor ? {} : { color: getLotColorForDate(entry, lotColorSettings) }),
        };
        transaction.set(doc(db, LOTS_COLLECTION, newLot.id), newLot);
        updated.reenteredLotId = newLot.id;
        updated.reenteredLotLabel = newLot.label;
      }
      const clean = Object.fromEntries(Object.entries(updated).filter(([, v]) => v !== undefined)) as unknown as ReturnItem;
      transaction.update(retRef, { items: rec.items.map((i) => (i.id === itemId ? clean : i)) });
    });
  };

  const updateCustomer = async (id: string, updates: { name?: string; phone?: string }) => {
    await updateDoc(doc(db, CUSTOMERS_COLLECTION, id), updates);
  };

  const deleteCustomer = async (id: string) => {
    await deleteDoc(doc(db, CUSTOMERS_COLLECTION, id));
  };

  const saveLotCost = async (cost: LotCost) => {
    if (role !== 'admin') return;
    await setDoc(doc(db, LOT_COSTS_COLLECTION, cost.id), cost);
  };

  const addStockEntry = async (newLots: Lot[], costs: LotCost[] = []) => {
    // Primero los costos: si fallan, no queda mercadería sin costo.
    for (const cost of costs) await saveLotCost(cost);
    for (const lot of newLots) {
      await setDoc(doc(db, LOTS_COLLECTION, lot.id), lot);
    }
  };

  // Carga inicial desde Excel: se escribe en lotes de 400 documentos. Cada doc lleva
  // `importId` para poder deshacer la importación completa.
  const importInitialInventory = async (items: InventoryItem[], newLots: Lot[]) => {
    if (role !== 'admin') return;
    const writes: { col: string; id: string; data: unknown }[] = [
      ...items.map((i) => ({ col: INVENTORY_COLLECTION, id: i.id, data: i })),
      ...newLots.map((l) => ({ col: LOTS_COLLECTION, id: l.id, data: l })),
    ];
    for (let i = 0; i < writes.length; i += 400) {
      const batch = writeBatch(db);
      writes.slice(i, i + 400).forEach((w) => batch.set(doc(db, w.col, w.id), w.data as Record<string, unknown>));
      await batch.commit();
    }
  };

  const undoInitialImport = async (importId: string) => {
    if (role !== 'admin') return;
    const refs = [
      ...inventory.filter((i) => i.importId === importId).map((i) => doc(db, INVENTORY_COLLECTION, i.id)),
      ...lots.filter((l) => l.importId === importId).map((l) => doc(db, LOTS_COLLECTION, l.id)),
    ];
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      refs.slice(i, i + 400).forEach((r) => batch.delete(r));
      await batch.commit();
    }
  };

  // No se deja deshacer si ya hay ventas o apartados que usan esos lotes/prendas.
  const undoBlockedReason = (importId: string): string | null => {
    const lotIds = new Set(lots.filter((l) => l.importId === importId).map((l) => l.id));
    const itemIds = new Set(inventory.filter((i) => i.importId === importId).map((i) => i.id));
    const usedBySale = sales.some((s) => s.items.some((it) => itemIds.has(it.garmentId)) || (s.stockAllocations || []).some((a) => lotIds.has(a.lotId)));
    const usedByRes = reservations.some((r) => r.items.some((it) => itemIds.has(it.garmentId)) || (r.stockAllocations || []).some((a) => lotIds.has(a.lotId)));
    return usedBySale || usedByRes
      ? 'Ya hay ventas o apartados que usan estas prendas o lotes. Para empezar de nuevo usa "Reiniciar datos" (primero ventas y apartados).'
      : null;
  };

  const deleteLot = async (id: string) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede eliminar lotes.');
      return;
    }
    await deleteDoc(doc(db, LOTS_COLLECTION, id));
  };

  const verifyLot = async (id: string, status: 'confirmed' | 'flagged' | 'pending', note?: string) => {
    await updateDoc(doc(db, LOTS_COLLECTION, id), {
      verificationStatus: status,
      verificationNote: status === 'flagged' ? (note || '') : '',
      verifiedByEmail: user?.email || 'desconocido',
      verifiedAt: new Date().toISOString(),
    });
  };

  const correctLotQuantity = async (id: string, newQuantityIn: number, newQuantityRemaining: number) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede corregir cantidades.');
      return;
    }
    await updateDoc(doc(db, LOTS_COLLECTION, id), {
      quantityIn: newQuantityIn,
      quantityRemaining: newQuantityRemaining,
      verificationStatus: 'confirmed',
      verificationNote: '',
      verifiedByEmail: user?.email || 'desconocido',
      verifiedAt: new Date().toISOString(),
    });
  };

  // Libera un apartado (lo cancela).
  // - Si estaba VENCIDO, las prendas NO vuelven a su lote original: pasan al lote
  //   más reciente (segunda oportunidad desde cero, al precio de ese lote) y queda
  //   un registro en el apartado (`renewal`) para que la vendedora cambie la etiqueta.
  // - Si no estaba vencido (la clienta canceló antes), el stock vuelve a su lote de origen.
  // - Si estaba VENCIDO y ya tenía algo abonado, ese abono se acredita como saldo a
  //   favor de la clienta (no se devuelve en efectivo).
  // Todo en una sola transacción para que nunca quede "a medias".
  const releaseReservation = async (res: Reservation): Promise<ReservationRenewal | null> => {
    const wasOverdue = isOverdue(res.date);
    const totalPaid = getTotalPaid(res);
    const shouldCredit = wasOverdue && totalPaid > 0;
    const customerMatch = shouldCredit ? customers.find((c) => c.code === res.customerCode) : undefined;
    const customerRef = customerMatch ? doc(db, CUSTOMERS_COLLECTION, customerMatch.id) : null;
    const hasStock = !res.stockRestored && !!res.stockAllocations?.length;
    const allocations = hasStock ? res.stockAllocations! : [];
    // Entrega de color más reciente: a ella pasan las prendas (de color) de un apartado vencido.
    const delivery = wasOverdue && hasStock ? getLatestColorDelivery(lots) : undefined;
    let renewal = null as ReservationRenewal | null;

    // Para cada prenda apartada, ¿a qué lote del mismo código pasa? (se crea si ese código aún no tiene lote en esa entrega)
    const plan = allocations.map((a) => {
      const origin = lots.find((l) => l.id === a.lotId);
      const move = !!delivery && !!origin && !isNoColorCode(a.code) && origin.label !== delivery.label;
      const target = move ? lots.find((l) => l.code === a.code && l.label === delivery!.label) : undefined;
      return { a, move, targetId: target?.id };
    });

    await runTransaction(db, async (transaction) => {
      renewal = null;
      // ---- lecturas ----
      const lotIds = Array.from(new Set([...plan.map((p) => p.a.lotId), ...plan.filter((p) => p.targetId).map((p) => p.targetId!)]));
      const fresh = new Map<string, Lot>();
      for (const id of lotIds) {
        const snap = await transaction.get(doc(db, LOTS_COLLECTION, id));
        if (snap.exists()) fresh.set(id, snap.data() as Lot);
      }
      let freshCustomer: Customer | null = null;
      if (customerRef) {
        const snap = await transaction.get(customerRef);
        if (snap.exists()) freshCustomer = snap.data() as Customer;
      }

      // ---- escrituras ----
      const reservationUpdates: Record<string, unknown> = { status: ReservationStatus.CANCELLED };

      const delta = new Map<string, { remaining: number; qtyIn: number }>();
      const bump = (id: string, remaining: number, qtyIn: number) => {
        const cur = delta.get(id) || { remaining: 0, qtyIn: 0 };
        cur.remaining += remaining;
        cur.qtyIn += qtyIn;
        delta.set(id, cur);
      };
      const newLots = new Map<string, Lot>(); // código -> lote nuevo en la entrega más reciente
      const movedKeys = new Set<string>();
      for (const p of plan) {
        const { a } = p;
        if (!fresh.has(a.lotId)) continue; // el lote de origen ya no existe
        if (p.move && delivery) {
          bump(a.lotId, 0, -a.quantity); // la prenda deja de contar en su lote de origen...
          movedKeys.add(`${a.lotId}|${a.code}`);
          if (p.targetId && fresh.has(p.targetId)) {
            bump(p.targetId, a.quantity, a.quantity); // ...y pasa al lote de su mismo código en la entrega nueva
          } else {
            const existing = newLots.get(a.code);
            if (existing) {
              existing.quantityIn += a.quantity;
              existing.quantityRemaining += a.quantity;
            } else {
              newLots.set(a.code, {
                id: generateId(),
                costLotId: fresh.get(a.lotId)?.costLotId || a.lotId,
                code: a.code,
                label: delivery.label,
                entryDate: delivery.entryDate,
                quantityIn: a.quantity,
                quantityRemaining: a.quantity,
                note: `Prenda renovada del apartado #${res.correlative}`,
                ...(delivery.color ? { color: delivery.color } : {}),
              });
            }
          }
        } else {
          bump(a.lotId, a.quantity, 0); // vuelve a su lote normalmente
        }
      }
      if (delivery && movedKeys.size > 0) {
        for (const nl of newLots.values()) transaction.set(doc(db, LOTS_COLLECTION, nl.id), nl);
        const stage = getLotStage(delivery.entryDate, lotColorSettings);
        const lines: ReservationRenewalLine[] = res.items
          .filter((it) => it.lotId && movedKeys.has(`${it.lotId}|${it.code}`))
          .map((it) => {
            const base = inventory.find((g) => g.id === it.garmentId)?.basePrice ?? it.basePrice ?? it.pricePerUnit;
            return {
              code: it.code,
              name: it.name,
              quantity: it.quantity,
              ...(it.lotLabel ? { fromLotLabel: it.lotLabel } : {}),
              newPrice: getEffectivePriceForLot({ ...delivery, code: it.code }, base, lotColorSettings),
            };
          });
        renewal = {
          at: new Date().toISOString(),
          byEmail: user?.email || 'desconocido',
          toLotId: delivery.id,
          toLotLabel: delivery.label,
          ...(delivery.color ? { toLotColor: delivery.color } : {}),
          toLotStageLabel: getStageInfo(stage, lotColorSettings).label,
          toLotIsFresh: stage === 'normal',
          lines,
        };
        reservationUpdates.renewal = renewal;
      }
      for (const [id, d] of delta) {
        const f = fresh.get(id)!;
        transaction.update(doc(db, LOTS_COLLECTION, id), {
          quantityRemaining: f.quantityRemaining + d.remaining,
          ...(d.qtyIn !== 0 ? { quantityIn: f.quantityIn + d.qtyIn } : {}),
        });
      }
      if (hasStock) reservationUpdates.stockRestored = true;

      if (customerRef && freshCustomer && customerMatch) {
        const newBalance = (freshCustomer.creditBalance || 0) + totalPaid;
        transaction.update(customerRef, { creditBalance: newBalance });

        const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
        const ledgerEntry: CreditTransaction = {
          id: ledgerRef.id,
          customerId: customerMatch.id,
          customerName: customerMatch.name,
          type: 'EARNED_EXPIRED_RESERVATION',
          amount: totalPaid,
          date: new Date().toISOString(),
          reservationId: res.id,
          note: `Apartado #${res.correlative} venció y se liberó`,
          createdByEmail: user?.email || 'desconocido',
        };
        transaction.set(ledgerRef, ledgerEntry);

        reservationUpdates.creditIssued = true;
        reservationUpdates.creditAmount = totalPaid;
      }

      transaction.update(doc(db, RESERVATIONS_COLLECTION, res.id), reservationUpdates);
    });
    return renewal;
  };

  // La vendedora confirma que ya cambió la etiqueta física de las prendas renovadas.
  const markLabelsDone = async (resId: string) => {
    await updateDoc(doc(db, RESERVATIONS_COLLECTION, resId), {
      'renewal.labelsDone': true,
      'renewal.labelsDoneAt': new Date().toISOString(),
      'renewal.labelsDoneByEmail': user?.email || 'desconocido',
    });
  };

  // Nombres de los lotes de donde salió el stock de un apartado (para avisar a dónde vuelve).
  const originLotChips = (res: Reservation): React.ReactNode => {
    const seen = new Set<string>();
    const chips = (res.stockAllocations || [])
      .map((a) => lots.find((l) => l.id === a.lotId))
      .filter((l): l is Lot => !!l && !seen.has(l.id) && (seen.add(l.id), true));
    if (chips.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-2">
        {chips.map((l) => {
          const c = getLotColorStyle(l.color);
          return <span key={l.id} className="text-xs font-bold px-3 py-1.5 rounded-full" style={{ background: c.bg, color: c.text }}>{l.label}</span>;
        })}
      </div>
    );
  };

  const updateStatus = async (id: string, status: ReservationStatus) => {
    const res = reservations.find((r) => r.id === id);
    const pendingBalance = res ? getBalance(res) : 0;

    let label = status === ReservationStatus.PAID
      ? (pendingBalance > 0.005
          ? `LIQUIDAR este apartado.\n\nSe registrará el pago del saldo pendiente (${formatCurrency(pendingBalance)}, en efectivo) y quedará en la caja del día`
          : 'marcar este apartado como LIQUIDADO')
      : 'LIBERAR la prenda (cancelar este apartado)';

    if (status === ReservationStatus.CANCELLED && res) {
      const wasOverdue = isOverdue(res.date);
      const totalPaid = getTotalPaid(res);
      if (wasOverdue && totalPaid > 0) {
        label += `.\n\nComo el apartado ya venció y la clienta había abonado ${formatCurrency(totalPaid)}, ese monto se le acreditará como SALDO A FAVOR (no se devuelve en efectivo)`;
      }
      if (wasOverdue && res.stockAllocations?.length && !res.stockRestored) {
        label += `.\n\nComo el apartado venció, las prendas pasarán al LOTE MÁS RECIENTE para tener una segunda oportunidad (se te dirá a cuál y qué etiqueta cambiar)`;
      }
    }

    if (!(await confirmDialog(`¿Confirmas que deseas ${label}?`, { danger: status === ReservationStatus.CANCELLED }))) return;

    if (status === ReservationStatus.CANCELLED && res) {
      try {
        const hadStock = !res.stockRestored && !!res.stockAllocations?.length;
        const renewal = await releaseReservation(res);
        if (renewal) setRenewalNotice({ res, renewal });
        else if (hadStock) {
          await infoDialog(`Apartado #${res.correlative} liberado.\n\nComo todavía no estaba vencido, las prendas volvieron a su lote de origen. No hay que cambiar etiquetas.`, { title: 'Prenda liberada', content: originLotChips(res) });
        } else {
          await infoDialog(`Apartado #${res.correlative} liberado.\n\nEste apartado es antiguo y no tenía lote registrado, así que no se movió stock.`, { title: 'Prenda liberada' });
        }
      } catch (err) {
        console.error('Error liberando el apartado:', err);
        alert('No se pudo liberar el apartado. Intenta de nuevo.');
      }
      return;
    }

    // Liquidar = registrar el pago del saldo pendiente (así entra a la caja y el saldo queda en 0).
    if (status === ReservationStatus.PAID && res && pendingBalance > 0.005) {
      await addPayment(id, pendingBalance, 'Liquidación');
      return;
    }

    await updateDoc(doc(db, RESERVATIONS_COLLECTION, id), { status });
  };

  const addPayment = async (id: string, amount: number, note: string = 'Abono extra') => {
    const res = reservations.find((r) => r.id === id);
    if (!res) return;

    const newPayment: Payment = { id: generateId(), date: new Date().toISOString(), amount, note };
    const updatedPayments = [...(res.payments || []), newPayment];

    const totalItemsPrice = getTotalPrice(res);
    const totalPaid = updatedPayments.reduce((acc, p) => acc + p.amount, 0);

    await updateDoc(doc(db, RESERVATIONS_COLLECTION, id), {
      payments: updatedPayments,
      status: totalPaid >= totalItemsPrice ? ReservationStatus.PAID : res.status,
    });
  };

  const deleteReservation = async (id: string) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede eliminar registros.');
      return;
    }
    if (!(await confirmDialog('¿Estás seguro de que deseas eliminar este registro? Pasará al historial de eliminados.', { danger: true, confirmLabel: 'Eliminar' }))) return;

    const res = reservations.find((r) => r.id === id);
    let restoredChips: React.ReactNode = null;
    const updates: Record<string, unknown> = {
      status: ReservationStatus.DELETED,
      deletedAt: new Date().toISOString(),
      deletedByEmail: user?.email || 'desconocido',
    };

    // Solo se devuelve el stock si la prenda seguía físicamente en la tienda
    // (apartado aún PENDIENTE). Si ya estaba LIQUIDADO, la prenda ya salió de
    // la tienda con la clienta y no debe volver a aparecer como disponible.
    if (res && res.status === ReservationStatus.PENDING && !res.stockRestored && res.stockAllocations?.length) {
      try {
        await restoreStock(res.stockAllocations);
        updates.stockRestored = true;
        restoredChips = originLotChips(res);
      } catch (err) {
        console.error('Error devolviendo stock al eliminar el apartado:', err);
      }
    }

    await updateDoc(doc(db, RESERVATIONS_COLLECTION, id), updates);
    if (restoredChips) {
      await infoDialog(`Apartado #${res!.correlative} eliminado (archivado).\n\nLas prendas volvieron a su lote de origen.`, { title: 'Registro eliminado', content: restoredChips });
    }
  };

  const editReservationField = async (
    id: string,
    field: 'customerName' | 'phoneNumber',
    newValue: string
  ) => {
    const res = reservations.find((r) => r.id === id);
    if (!res) return;
    const oldValue = res[field];
    if (oldValue === newValue) return;

    const now = new Date().toISOString();
    const editorEmail = user?.email || 'desconocido';

    await updateDoc(doc(db, RESERVATIONS_COLLECTION, id), {
      [field]: newValue,
      lastEditedAt: now,
      lastEditedByEmail: editorEmail,
    });

    const logEntry: EditLogEntry = {
      id: generateId(),
      reservationId: id,
      field,
      oldValue: oldValue || '',
      newValue,
      editedByEmail: editorEmail,
      editedAt: now,
    };
    await setDoc(doc(db, 'editLogs', logEntry.id), logEntry);
  };

  // Cierre del día: guarda los totales de HOY (calculados con las ventas
  // actuales) y el efectivo contado por la vendedora. Un cierre por día; si se
  // vuelve a enviar, se actualiza y la administradora lo vuelve a ver como nuevo.
  const sendDailyClosing = async (input: {
    openingCash: number;
    fundCounted: number;
    salesCounted: number;
    note: string;
  }): Promise<DailyClosing> => {
    const date = getLocalDateStr();
    const t = getDayClosingTotals(sales, date, returns);
    const previous = getPreviousClosing(closings, date);
    const cashSales = getCashSalesSince(sales, previous, date);
    const reservationCash = getReservationCashSince(reservations, previous, date);
    const purchasesTotal = getPurchasesSince(purchases, previous, date);
    const deliveriesTotal = getDeliveredSince(deliveries, previous);
    const legacySent = closings.find((c) => c.date === date)?.sentToAdmin || 0; // cierres hechos antes de "Cerrar semana"
    const expectedCash = input.openingCash + cashSales + reservationCash - purchasesTotal - deliveriesTotal - legacySent;
    const countedCash = input.fundCounted + input.salesCounted;
    const expected = splitCash(expectedCash);
    const pk = getPackageSummary(packages, previous, date);
    const counted = splitCash(countedCash);
    const closing: DailyClosing = {
      id: date,
      date,
      closedByEmail: user?.email || 'desconocido',
      closedAt: new Date().toISOString(),
      salesCount: t.salesCount,
      itemsCount: t.itemsCount,
      totalSold: t.totalSold,
      discountTotal: t.discountTotal,
      cancelledCount: t.cancelledCount,
      ...(t.returnsTotal > 0 ? { returnsTotal: t.returnsTotal } : {}),
      byMethod: t.byMethod,
      openingCash: input.openingCash,
      cashSales,
      reservationCash,
      purchasesTotal,
      expectedCash,
      countedCash,
      difference: countedCash - expectedCash,
      sentToAdmin: legacySent,
      deliveriesTotal,
      keptInBox: countedCash,
      fundAmount: PETTY_CASH_FUND,
      fundExpected: expected.fund,
      salesExpected: expected.sales,
      fundCounted: input.fundCounted,
      salesCounted: input.salesCounted,
      fundKept: counted.fund,
      salesKept: counted.sales,
      packagesCount: pk.count,
      packagesByMethod: pk.byMethod,
      packagesCashSent: closings.find((c) => c.date === date)?.packagesCashSent || 0,
      packagesCashKept: getPackageEnvelope(packages, deliveries, closings),
      ...(input.note ? { note: input.note } : {}),
    };
    await setDoc(doc(db, DAILY_CLOSINGS_COLLECTION, date), closing);
    return closing;
  };

  // Compras pagadas de la caja chica. Una compra mal registrada no se borra: se anula.
  const addPurchase = async (input: { date: string; description: string; amount: number; note: string }) => {
    const id = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const purchase: CashPurchase = {
      id,
      date: input.date,
      description: input.description,
      amount: input.amount,
      ...(input.note ? { note: input.note } : {}),
      status: 'ACTIVE',
      createdByEmail: user?.email || 'desconocido',
      createdByUid: user?.uid || '',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, CASH_PURCHASES_COLLECTION, id), purchase);
  };

  const voidPurchase = async (purchase: CashPurchase) => {
    await updateDoc(doc(db, CASH_PURCHASES_COLLECTION, purchase.id), {
      status: 'VOIDED',
      voidedByEmail: user?.email || 'desconocido',
      voidedAt: new Date().toISOString(),
    });
  };

  // Dar de baja el saldo a favor de una clienta que no vuelve: sale del saldo y
  // queda en la bitácora como WRITTEN_OFF (en Finanzas cuenta como ingreso).
  const writeOffCredit = async (customer: Customer, note: string) => {
    if (role !== 'admin') return;
    await runTransaction(db, async (transaction) => {
      const ref = doc(db, CUSTOMERS_COLLECTION, customer.id);
      const snap = await transaction.get(ref);
      if (!snap.exists()) throw new Error('La clienta ya no existe.');
      const balance = (snap.data() as Customer).creditBalance || 0;
      if (balance <= 0) return;
      transaction.update(ref, { creditBalance: 0 });
      const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
      const entry: CreditTransaction = {
        id: ledgerRef.id,
        customerId: customer.id,
        customerName: customer.name,
        type: 'WRITTEN_OFF',
        amount: -balance,
        date: new Date().toISOString(),
        note,
        createdByEmail: user?.email || 'desconocido',
      };
      transaction.set(ledgerRef, entry);
    });
  };

  const markClosingSeen = async (closing: DailyClosing) => {
    if (role !== 'admin') return;
    await updateDoc(doc(db, DAILY_CLOSINGS_COLLECTION, closing.id), {
      seenByEmail: user?.email || 'desconocido',
      seenAt: new Date().toISOString(),
    });
  };

  // Corrección manual (solo admin) del precio congelado de una prenda de un
  // apartado — por ejemplo si hubo un error al apartar. Queda en el historial de
  // ediciones con el precio anterior y el nuevo.
  const editReservationItemPrice = async (reservationId: string, itemId: string, newPrice: number) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede corregir el precio de un apartado.');
      return;
    }
    const res = reservations.find((r) => r.id === reservationId);
    const item = res?.items.find((i) => i.id === itemId);
    if (!res || !item || item.pricePerUnit === newPrice) return;
    const now = new Date().toISOString();
    const editorEmail = user?.email || 'desconocido';
    await updateDoc(doc(db, RESERVATIONS_COLLECTION, reservationId), {
      items: res.items.map((i) => (i.id === itemId ? { ...i, pricePerUnit: newPrice, priceNote: 'Precio corregido por administración' } : i)),
      lastEditedAt: now,
      lastEditedByEmail: editorEmail,
    });
    const logEntry: EditLogEntry = {
      id: generateId(),
      reservationId,
      field: `precio de ${item.code}`,
      oldValue: String(item.pricePerUnit),
      newValue: String(newPrice),
      editedByEmail: editorEmail,
      editedAt: now,
    };
    await setDoc(doc(db, 'editLogs', logEntry.id), logEntry);
  };

  // Registra una venta (del modo detallado o del modo rápido "Venta del día").
  // Todo en una sola transacción: descuenta stock, y si alguno de los pagos es
  // "Saldo", verifica y descuenta el saldo de esa clienta — si algo falla
  // (no hay stock, o no hay suficiente saldo), no se guarda nada.
  const addSale = async (
    saleDraft: Omit<Sale, 'id' | 'correlative' | 'soldByEmail' | 'status' | 'stockAllocations'>
  ) => {
    // Prendas con lote elegido a mano (Venta Nueva) se descuentan de ESE lote
    // exacto; las que no traen lote (venta detallada, o datos viejos) siguen
    // el FIFO de siempre (el lote más antiguo con stock primero).
    const directNeeds = new Map<string, { code: string; quantity: number }>();
    const fifoNeedsRaw: { code: string; quantity: number }[] = [];
    for (const it of saleDraft.items) {
      if (it.lotId) {
        const cur = directNeeds.get(it.lotId) || { code: it.code, quantity: 0 };
        cur.quantity += it.quantity;
        directNeeds.set(it.lotId, cur);
      } else {
        fifoNeedsRaw.push({ code: it.code, quantity: it.quantity });
      }
    }
    const aggregated = aggregateStockNeeds(fifoNeedsRaw);
    const balancePayment = saleDraft.payments.find((p) => p.method === 'balance');

    const saleId = generateId();
    const saleRef = doc(db, SALES_COLLECTION, saleId);
    const customerRef = balancePayment?.customerId ? doc(db, CUSTOMERS_COLLECTION, balancePayment.customerId) : null;

    await runTransaction(db, async (transaction) => {
      // ---- 1. lecturas: lotes candidatos para descontar stock ----
      const stockUpdates: { ref: ReturnType<typeof doc>; newRemaining: number }[] = [];
      const stockAllocations: StockAllocation[] = [];

      // 1a. Lotes elegidos a mano: se descuentan exactamente de ahí.
      for (const [lotId, need] of directNeeds) {
        const ref = doc(db, LOTS_COLLECTION, lotId);
        const snap = await transaction.get(ref);
        if (!snap.exists()) {
          const item = inventory.find((i) => i.code === need.code);
          throw new Error(`El lote elegido para "${item?.name || need.code}" ya no existe. Vuelve a intentar la venta.`);
        }
        const fresh = snap.data() as Lot;
        if (fresh.quantityRemaining < need.quantity) {
          const item = inventory.find((i) => i.code === need.code);
          throw new Error(`El lote elegido para "${item?.name || need.code}" ya no tiene suficiente stock. Vuelve a intentar la venta eligiendo otro lote.`);
        }
        stockUpdates.push({ ref, newRemaining: fresh.quantityRemaining - need.quantity });
        stockAllocations.push({ lotId, code: need.code, quantity: need.quantity });
      }

      // 1b. Sin lote elegido (venta detallada / datos viejos): FIFO de siempre,
      // sin tocar los lotes que ya se asignaron directo arriba.
      for (const need of aggregated) {
        const candidates = getCandidateLotsForCode(need.code, lots).filter((l) => !directNeeds.has(l.id));
        let remaining = need.quantity;
        for (const lot of candidates) {
          if (remaining <= 0) break;
          const ref = doc(db, LOTS_COLLECTION, lot.id);
          const snap = await transaction.get(ref);
          if (!snap.exists()) continue;
          const fresh = snap.data() as Lot;
          const take = Math.min(fresh.quantityRemaining, remaining);
          if (take > 0) {
            stockUpdates.push({ ref, newRemaining: fresh.quantityRemaining - take });
            stockAllocations.push({ lotId: lot.id, code: need.code, quantity: take });
            remaining -= take;
          }
        }
        if (remaining > 0) {
          const item = inventory.find((i) => i.code === need.code);
          throw new Error(`No hay suficiente stock de "${item?.name || need.code}".`);
        }
      }

      // ---- 2. lectura del saldo de la clienta, si el pago incluye "Saldo" ----
      let freshCustomer: Customer | null = null;
      if (balancePayment && customerRef) {
        const snap = await transaction.get(customerRef);
        if (!snap.exists()) throw new Error('La clienta seleccionada ya no existe en la libreta.');
        freshCustomer = snap.data() as Customer;
        const available = freshCustomer.creditBalance || 0;
        if (balancePayment.amount > available + 0.01) {
          throw new Error(`Saldo insuficiente de ${freshCustomer.name}. Disponible: ${formatCurrency(available)}.`);
        }
      }

      // ---- 3. escrituras ----
      stockUpdates.forEach((u) => transaction.update(u.ref, { quantityRemaining: u.newRemaining }));

      if (balancePayment && customerRef && freshCustomer) {
        transaction.update(customerRef, { creditBalance: (freshCustomer.creditBalance || 0) - balancePayment.amount });
        const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
        const ledgerEntry: CreditTransaction = {
          id: ledgerRef.id,
          customerId: customerRef.id,
          customerName: freshCustomer.name,
          type: 'USED_IN_SALE',
          amount: -balancePayment.amount,
          date: new Date().toISOString(),
          saleId,
          note: `Usado en venta #${nextSaleCorrelative}`,
          createdByEmail: user?.email || 'desconocido',
        };
        transaction.set(ledgerRef, ledgerEntry);
      }

      const newSale: Sale = {
        ...saleDraft,
        id: saleId,
        correlative: nextSaleCorrelative,
        soldByEmail: user?.email || 'desconocido',
        status: SaleStatus.COMPLETED,
        stockAllocations,
        ...(saleDraft.lateEntry ? { lateEntry: { ...saleDraft.lateEntry, registeredByEmail: user?.email || 'desconocido' } } : {}),
      };
      transaction.set(saleRef, newSale);
    });

    // Venta registrada tarde: si el cierre de ese día ya se envió, queda como se envió, pero se
    // anota ahí cuánto se agregó después (explica el sobrante de caja) y la administradora lo
    // vuelve a ver como pendiente de revisar.
    if (saleDraft.lateEntry && !saleDraft.importId) {
      const day = getLocalDateStr(saleDraft.date);
      if (closings.some((c) => c.id === day)) {
        const total = saleDraft.items.reduce((a, it) => a + it.pricePerUnit * it.quantity - it.discount, 0);
        const cash = saleDraft.payments.filter((p) => p.method === 'cash').reduce((a, p) => a + p.amount, 0);
        try {
          await updateDoc(doc(db, DAILY_CLOSINGS_COLLECTION, day), {
            lateSalesCount: increment(1),
            lateSalesTotal: increment(total),
            lateSalesCash: increment(cash),
            seenAt: deleteField(),
            seenByEmail: deleteField(),
          });
        } catch (e) {
          console.error('No se pudo anotar la venta tardía en el cierre:', e);
        }
      }
    }
  };

  const cancelSale = async (id: string, silent = false) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede anular una venta.');
      return;
    }
    if (!silent && !(await confirmDialog('¿Confirmas que deseas anular esta venta? El stock vendido regresará al inventario y, si se pagó con saldo, se le devolverá a la clienta.', { danger: true, confirmLabel: 'Anular venta' }))) return;

    const sale = sales.find((s) => s.id === id);
    if (!sale || sale.status === SaleStatus.CANCELLED) return;

    const balancePayment = sale.payments.find((p) => p.method === 'balance');
    const customerRef = balancePayment?.customerId ? doc(db, CUSTOMERS_COLLECTION, balancePayment.customerId) : null;

    try {
      await runTransaction(db, async (transaction) => {
        const lotRefs = sale.stockAllocations.map((a) => doc(db, LOTS_COLLECTION, a.lotId));
        const lotSnaps = lotRefs.length > 0 ? await Promise.all(lotRefs.map((r) => transaction.get(r))) : [];

        let freshCustomer: Customer | null = null;
        if (customerRef) {
          const snap = await transaction.get(customerRef);
          if (snap.exists()) freshCustomer = snap.data() as Customer;
        }

        lotSnaps.forEach((snap, idx) => {
          if (!snap.exists()) return;
          const fresh = snap.data() as Lot;
          transaction.update(lotRefs[idx], { quantityRemaining: fresh.quantityRemaining + sale.stockAllocations[idx].quantity });
        });

        if (customerRef && freshCustomer && balancePayment) {
          transaction.update(customerRef, { creditBalance: (freshCustomer.creditBalance || 0) + balancePayment.amount });
          const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
          const ledgerEntry: CreditTransaction = {
            id: ledgerRef.id,
            customerId: customerRef.id,
            customerName: freshCustomer.name,
            type: 'REFUND_CANCELLED_SALE',
            amount: balancePayment.amount,
            date: new Date().toISOString(),
            saleId: sale.id,
            note: `Venta #${sale.correlative} anulada — saldo devuelto`,
            createdByEmail: user?.email || 'desconocido',
          };
          transaction.set(ledgerRef, ledgerEntry);
        }

        transaction.update(doc(db, SALES_COLLECTION, id), {
          status: SaleStatus.CANCELLED,
          cancelledAt: new Date().toISOString(),
          cancelledByEmail: user?.email || 'desconocido',
        });
      });
    } catch (err) {
      console.error('Error anulando la venta:', err);
      alert('No se pudo anular la venta. Intenta de nuevo.');
    }
  };

  // ---- Ventas web (solo admin) ----
  const addWebSale = async (draft: Omit<WebSale, 'id' | 'correlative' | 'createdByEmail' | 'status'>) => {
    if (role !== 'admin') return;
    const id = generateId();
    const correlative = webSales.length > 0 ? Math.max(...webSales.map((w) => w.correlative)) + 1 : 1;
    const email = user?.email || 'desconocido';
    const sale: WebSale = { ...draft, id, correlative, createdByEmail: email, status: 'COMPLETED' };
    const balancePays = sale.payments.filter((p) => p.method === 'balance' && p.customerId);
    await runTransaction(db, async (tx) => {
      // lecturas primero
      const refs = balancePays.map((p) => doc(db, WEB_CREDITS_COLLECTION, p.customerId!));
      const snaps = await Promise.all(refs.map((r) => tx.get(r)));
      snaps.forEach((snap, i) => {
        const c = snap.data() as WebCredit | undefined;
        if (!c || c.balance + 0.0001 < balancePays[i].amount) throw new Error('Saldo web insuficiente');
      });
      snaps.forEach((snap, i) => {
        const c = snap.data() as WebCredit;
        const mv = { id: generateId(), date: new Date().toISOString(), type: 'USED' as const, amount: -balancePays[i].amount, note: `Venta web #${correlative}`, saleId: id, byEmail: email };
        tx.update(refs[i], { balance: c.balance - balancePays[i].amount, movements: [...(c.movements || []), mv] });
      });
      tx.set(doc(db, WEB_SALES_COLLECTION, id), sale);
      if (sale.storePickup) {
        const pkg: WebPackage = {
          id, webCorrelative: correlative, customerName: sale.customerName || 'Sin nombre',
          ...(sale.phone ? { phone: sale.phone } : {}), ...(sale.note ? { note: sale.note } : {}),
          pieces: sale.items.reduce((a, i) => a + i.quantity, 0),
          payOnPickup: !!sale.payOnPickup, amountDue: sale.payOnPickup ? getWebSaleTotal(sale) : 0,
          status: 'PENDING_SEND', createdAt: new Date().toISOString(), createdByEmail: email,
        };
        tx.set(doc(db, PACKAGES_COLLECTION, id), pkg);
      }
    });
  };
  const cancelWebSale = async (id: string) => {
    if (role !== 'admin') return;
    const sale = webSales.find((w) => w.id === id);
    if (!sale || sale.status === 'CANCELLED') return;
    const email = user?.email || 'desconocido';
    const balancePays = sale.payments.filter((p) => p.method === 'balance' && p.customerId);
    await runTransaction(db, async (tx) => {
      const refs = balancePays.map((p) => doc(db, WEB_CREDITS_COLLECTION, p.customerId!));
      const snaps = await Promise.all(refs.map((r) => tx.get(r)));
      // Paquete ligado: se anula y, si se pagó al recoger con saldo de tienda, el saldo vuelve.
      const pkgRef = sale.storePickup ? doc(db, PACKAGES_COLLECTION, id) : null;
      const pkg = pkgRef ? ((await tx.get(pkgRef)).data() as WebPackage | undefined) : undefined;
      const storePay = pkg?.status === 'DELIVERED' ? (pkg.payments || []).find((p) => p.method === 'balance' && p.customerId) : undefined;
      const storeRef = storePay ? doc(db, CUSTOMERS_COLLECTION, storePay.customerId!) : null;
      const storeCustomer = storeRef ? ((await tx.get(storeRef)).data() as Customer | undefined) : undefined;
      if (pkgRef && pkg) tx.update(pkgRef, { status: 'CANCELLED' });
      if (storeRef && storeCustomer && storePay) {
        tx.update(storeRef, { creditBalance: (storeCustomer.creditBalance || 0) + storePay.amount });
        const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
        tx.set(ledgerRef, { id: ledgerRef.id, customerId: storePay.customerId, customerName: storeCustomer.name, type: 'REFUND_CANCELLED_SALE', amount: storePay.amount, date: new Date().toISOString(), note: `Se anuló la venta web #${sale.correlative}`, createdByEmail: email });
      }
      snaps.forEach((snap, i) => {
        const c = snap.data() as WebCredit | undefined;
        if (!c) return;
        const mv = { id: generateId(), date: new Date().toISOString(), type: 'RESTORED' as const, amount: balancePays[i].amount, note: `Venta web #${sale.correlative} anulada`, saleId: id, byEmail: email };
        tx.update(refs[i], { balance: c.balance + balancePays[i].amount, movements: [...(c.movements || []), mv] });
      });
      tx.update(doc(db, WEB_SALES_COLLECTION, id), { status: 'CANCELLED', cancelledAt: new Date().toISOString(), cancelledByEmail: email });
    });
  };
  // ---- Envíos de efectivo ("Cerrar semana") ----
  const addDelivery = async (input: Pick<CashDelivery, 'from' | 'to' | 'days' | 'salesAmount' | 'packagesAmount' | 'note'>) => {
    const id = generateId();
    const { note, ...rest } = input;
    const delivery: CashDelivery = { ...rest, ...(note ? { note } : {}), id, status: 'ACTIVE', createdAt: new Date().toISOString(), createdByEmail: user?.email || 'desconocido' };
    await setDoc(doc(db, DELIVERIES_COLLECTION, id), delivery);
  };
  const voidDelivery = async (id: string) => {
    if (role !== 'admin') return;
    await updateDoc(doc(db, DELIVERIES_COLLECTION, id), { status: 'VOIDED' });
  };

  // ---- Paquetes web recogidos en tienda ----
  const sendPackage = async (id: string) => {
    if (role !== 'admin') return;
    await updateDoc(doc(db, PACKAGES_COLLECTION, id), { status: 'SENT', sentAt: new Date().toISOString() });
  };
  const receivePackage = async (id: string) => {
    await updateDoc(doc(db, PACKAGES_COLLECTION, id), { status: 'RECEIVED', receivedAt: new Date().toISOString(), receivedByEmail: user?.email || 'desconocido' });
  };
  const deliverPackage = async (id: string, payments: SalePayment[]) => {
    const email = user?.email || 'desconocido';
    await runTransaction(db, async (tx) => {
      const ref = doc(db, PACKAGES_COLLECTION, id);
      const pkg = (await tx.get(ref)).data() as WebPackage | undefined;
      if (!pkg || pkg.status !== 'RECEIVED') throw new Error('Ese paquete ya no está por entregar');
      const bal = payments.find((p) => p.method === 'balance' && p.customerId);
      const custRef = bal ? doc(db, CUSTOMERS_COLLECTION, bal.customerId!) : null;
      const cust = custRef ? ((await tx.get(custRef)).data() as Customer | undefined) : undefined;
      if (bal && (!cust || (cust.creditBalance || 0) + 0.0001 < bal.amount)) throw new Error('Saldo insuficiente');
      tx.update(ref, { status: 'DELIVERED', deliveredAt: new Date().toISOString(), deliveredByEmail: email, payments });
      if (bal && custRef && cust) {
        tx.update(custRef, { creditBalance: (cust.creditBalance || 0) - bal.amount });
        const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
        tx.set(ledgerRef, { id: ledgerRef.id, customerId: bal.customerId, customerName: cust.name, type: 'USED_IN_SALE', amount: -bal.amount, date: new Date().toISOString(), note: `Paquete web #${pkg.webCorrelative}`, createdByEmail: email });
      }
    });
  };

  // Saldos a favor web: crear una clienta con saldo, o sumar/restar a una existente.
  const adjustWebCredit = async (input: { id?: string; name: string; phone?: string; amount: number; note: string }) => {
    if (role !== 'admin') return;
    const email = user?.email || 'desconocido';
    const mv = (amount: number) => ({ id: generateId(), date: new Date().toISOString(), type: (amount >= 0 ? 'ADD' : 'SUBTRACT') as 'ADD' | 'SUBTRACT', amount, note: input.note || '', byEmail: email });
    if (!input.id) {
      const id = generateId();
      const c: WebCredit = { id, name: input.name, ...(input.phone ? { phone: input.phone } : {}), balance: input.amount, createdAt: new Date().toISOString(), movements: [mv(input.amount)] };
      await setDoc(doc(db, WEB_CREDITS_COLLECTION, id), JSON.parse(JSON.stringify(c)));
      return;
    }
    const ref = doc(db, WEB_CREDITS_COLLECTION, input.id);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const c = snap.data() as WebCredit;
      if (c.balance + input.amount < -0.0001) throw new Error('El saldo no puede quedar negativo');
      tx.update(ref, { balance: c.balance + input.amount, movements: [...(c.movements || []), JSON.parse(JSON.stringify(mv(input.amount)))] });
    });
  };
  const saveWebItem = async (item: WebItem) => {
    if (role !== 'admin') return;
    const clean = JSON.parse(JSON.stringify(item)) as WebItem; // quita campos undefined
    await setDoc(doc(db, WEB_ITEMS_COLLECTION, item.id), clean);
  };
  const deleteWebItem = async (id: string) => {
    if (role !== 'admin') return;
    await deleteDoc(doc(db, WEB_ITEMS_COLLECTION, id));
  };
  const saveWebSettings = async (s: WebSettings) => {
    if (role !== 'admin') return;
    await setDoc(doc(db, WEB_SETTINGS_COLLECTION, WEB_SETTINGS_DOC), { ...s, updatedByEmail: user?.email || 'desconocido', updatedAt: new Date().toISOString() });
  };

  // Deshacer una carga de ventas pasadas desde Excel: anula todas las ventas de esa carga
  // (el stock vuelve a sus lotes).
  const undoSalesImport = async (importId: string) => {
    if (role !== 'admin') return;
    const list = sales.filter((x) => x.importId === importId && x.status !== SaleStatus.CANCELLED);
    for (const x of list) await cancelSale(x.id, true);
  };

  // Corrección manual de saldo (solo admin) — para arreglar errores sin tener
  // que entrar a la consola de Firebase.
  const adjustCustomerCredit = async (customerId: string, delta: number, note: string) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede ajustar saldos manualmente.');
      return;
    }
    const customer = customers.find((c) => c.id === customerId);
    if (!customer) return;

    await runTransaction(db, async (transaction) => {
      const ref = doc(db, CUSTOMERS_COLLECTION, customerId);
      const snap = await transaction.get(ref);
      if (!snap.exists()) throw new Error('La clienta ya no existe.');
      const fresh = snap.data() as Customer;
      const newBalance = (fresh.creditBalance || 0) + delta;
      if (newBalance < -0.01) throw new Error('El ajuste dejaría el saldo en negativo.');

      transaction.update(ref, { creditBalance: newBalance });
      const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
      const ledgerEntry: CreditTransaction = {
        id: ledgerRef.id,
        customerId,
        customerName: fresh.name,
        type: 'MANUAL_ADJUSTMENT',
        amount: delta,
        date: new Date().toISOString(),
        note: note || 'Ajuste manual',
        createdByEmail: user?.email || 'desconocido',
      };
      transaction.set(ledgerRef, ledgerEntry);
    });
  };

  // Corrige una venta ya guardada (solo admin): en una sola transacción,
  // devuelve el stock y el saldo que esa venta tenía asignados, y vuelve a
  // asignar los nuevos — así nunca queda a medias, sin importar qué haya cambiado.
  const editSale = async (
    original: Sale,
    updatedDraft: Omit<Sale, 'id' | 'correlative' | 'soldByEmail' | 'status' | 'stockAllocations'>
  ) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede editar una venta.');
      return;
    }
    if (original.status === SaleStatus.CANCELLED) {
      alert('Esta venta ya está anulada.');
      return;
    }

    const needs = updatedDraft.items.map((it) => ({ code: it.code, quantity: it.quantity }));
    const aggregated = aggregateStockNeeds(needs);
    const oldBalancePayment = original.payments.find((p) => p.method === 'balance');
    const newBalancePayment = updatedDraft.payments.find((p) => p.method === 'balance');
    const sameCustomer = !!(oldBalancePayment && newBalancePayment && oldBalancePayment.customerId === newBalancePayment.customerId);

    const saleRef = doc(db, SALES_COLLECTION, original.id);
    const oldCustomerRef = oldBalancePayment?.customerId ? doc(db, CUSTOMERS_COLLECTION, oldBalancePayment.customerId) : null;
    const newCustomerRef = newBalancePayment?.customerId ? doc(db, CUSTOMERS_COLLECTION, newBalancePayment.customerId) : null;

    await runTransaction(db, async (transaction) => {
      // ---- 1. lecturas ----
      const oldLotRefs = original.stockAllocations.map((a) => doc(db, LOTS_COLLECTION, a.lotId));
      const oldLotSnaps = oldLotRefs.length > 0 ? await Promise.all(oldLotRefs.map((r) => transaction.get(r))) : [];

      let freshOldCustomer: Customer | null = null;
      if (oldCustomerRef) {
        const snap = await transaction.get(oldCustomerRef);
        if (snap.exists()) freshOldCustomer = snap.data() as Customer;
      }
      let freshNewCustomer: Customer | null = null;
      if (newCustomerRef) {
        if (sameCustomer) {
          freshNewCustomer = freshOldCustomer;
        } else {
          const snap = await transaction.get(newCustomerRef);
          if (snap.exists()) freshNewCustomer = snap.data() as Customer;
        }
      }

      // Mapa de trabajo del stock: primero se "devuelve" lo que esta venta ya tenía,
      // para poder reasignarlo sin ir y venir si reutiliza la misma prenda.
      const lotWorkingRemaining = new Map<string, number>();
      oldLotSnaps.forEach((snap, idx) => {
        if (!snap.exists()) return;
        const fresh = snap.data() as Lot;
        const alloc = original.stockAllocations[idx];
        lotWorkingRemaining.set(alloc.lotId, fresh.quantityRemaining + alloc.quantity);
      });

      const newAllocations: StockAllocation[] = [];
      for (const need of aggregated) {
        const candidates = getCandidateLotsForCode(need.code, lots);
        let remaining = need.quantity;
        for (const lot of candidates) {
          if (remaining <= 0) break;
          let currentRemaining = lotWorkingRemaining.get(lot.id);
          if (currentRemaining === undefined) {
            const ref = doc(db, LOTS_COLLECTION, lot.id);
            const snap = await transaction.get(ref);
            if (!snap.exists()) continue;
            currentRemaining = (snap.data() as Lot).quantityRemaining;
            lotWorkingRemaining.set(lot.id, currentRemaining);
          }
          const take = Math.min(currentRemaining, remaining);
          if (take > 0) {
            lotWorkingRemaining.set(lot.id, currentRemaining - take);
            newAllocations.push({ lotId: lot.id, code: need.code, quantity: take });
            remaining -= take;
          }
        }
        if (remaining > 0) {
          const item = inventory.find((i) => i.code === need.code);
          throw new Error(`No hay suficiente stock de "${item?.name || need.code}" para esta edición.`);
        }
      }

      // Saldo disponible de la clienta nueva, contando lo que se le devolvería si es la misma persona
      if (newBalancePayment) {
        if (!freshNewCustomer) throw new Error('La clienta seleccionada para el saldo ya no existe.');
        const base = (freshNewCustomer.creditBalance || 0) + (sameCustomer && oldBalancePayment ? oldBalancePayment.amount : 0);
        if (newBalancePayment.amount > base + 0.01) {
          throw new Error(`Saldo insuficiente de ${freshNewCustomer.name}. Disponible: ${formatCurrency(base)}.`);
        }
      }

      // ---- 2. escrituras ----
      lotWorkingRemaining.forEach((newRemaining, lotId) => {
        transaction.update(doc(db, LOTS_COLLECTION, lotId), { quantityRemaining: newRemaining });
      });

      if (oldBalancePayment && oldCustomerRef && freshOldCustomer && !sameCustomer) {
        transaction.update(oldCustomerRef, { creditBalance: (freshOldCustomer.creditBalance || 0) + oldBalancePayment.amount });
        const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
        const entry: CreditTransaction = {
          id: ledgerRef.id, customerId: oldCustomerRef.id, customerName: freshOldCustomer.name,
          type: 'REFUND_CANCELLED_SALE', amount: oldBalancePayment.amount, date: new Date().toISOString(),
          saleId: original.id, note: `Venta #${original.correlative} editada — saldo anterior devuelto`,
          createdByEmail: user?.email || 'desconocido',
        };
        transaction.set(ledgerRef, entry);
      }

      if (newBalancePayment && newCustomerRef && freshNewCustomer) {
        const base = (freshNewCustomer.creditBalance || 0) + (sameCustomer && oldBalancePayment ? oldBalancePayment.amount : 0);
        transaction.update(newCustomerRef, { creditBalance: base - newBalancePayment.amount });
        const ledgerRef = doc(db, CREDIT_LEDGER_COLLECTION, generateId());
        const entry: CreditTransaction = {
          id: ledgerRef.id, customerId: newCustomerRef.id, customerName: freshNewCustomer.name,
          type: 'USED_IN_SALE', amount: -newBalancePayment.amount, date: new Date().toISOString(),
          saleId: original.id, note: `Venta #${original.correlative} editada — saldo aplicado`,
          createdByEmail: user?.email || 'desconocido',
        };
        transaction.set(ledgerRef, entry);
      }

      transaction.update(saleRef, {
        items: updatedDraft.items,
        payments: updatedDraft.payments,
        customerName: updatedDraft.customerName,
        customerId: newBalancePayment?.customerId,
        note: updatedDraft.note,
        stockAllocations: newAllocations,
        editedAt: new Date().toISOString(),
        editedByEmail: user?.email || 'desconocido',
      });
    });
  };

  const handleInventoryUpdate = async (newItems: InventoryItem[]) => {
    const existingIds = new Set(inventory.map((i) => i.id));
    const added = newItems.filter((i) => !existingIds.has(i.id));
    for (const item of added) {
      await setDoc(doc(db, INVENTORY_COLLECTION, item.id), item);
    }
    const newIds = new Set(newItems.map((i) => i.id));
    const removed = inventory.filter((i) => !newIds.has(i.id));
    for (const item of removed) {
      await deleteDoc(doc(db, INVENTORY_COLLECTION, item.id));
    }
  };

  // Cambiar el precio de una prenda del catálogo (solo admin). Las ventas y los apartados
  // ya hechos no cambian (guardan su precio); lo que sale a la venta desde ahora usa el nuevo.
  const editInventoryPrice = async (item: InventoryItem, newPrice: number) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede cambiar precios.');
      return;
    }
    await updateDoc(doc(db, INVENTORY_COLLECTION, item.id), {
      basePrice: newPrice,
      previousPrice: item.basePrice,
      priceChangedAt: new Date().toISOString(),
      priceChangedByEmail: user?.email || 'desconocido',
    });
  };

  // ---- Fase 3: Costos, gastos y rentabilidad (solo admin) ----

  // Registra un nuevo Precio por prenda (con la fecha desde la que rige). Siempre
  // se AGREGA al historial — nunca se edita ni se borra una entrada anterior.
  const addGarmentPrice = async (price: number, effectiveDate: string, note: string) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede cambiar el precio por prenda.');
      return;
    }
    const entry: GarmentPriceEntry = {
      id: generateId(),
      price,
      effectiveDate,
      ...(note ? { note } : {}),
      createdByEmail: user?.email || 'desconocido',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, SETTINGS_COLLECTION, GARMENT_PRICE_DOC_ID), { entries: arrayUnion(entry) }, { merge: true });
  };

  const addExpenseCategory = async (id: string, label: string) => {
    if (role !== 'admin') return;
    const category: ExpenseCategoryItem = {
      id,
      label,
      createdByEmail: user?.email || 'desconocido',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, EXPENSE_CATEGORIES_COLLECTION, id), category);
  };

  const addExpense = async (
    categoryId: string,
    frequency: ExpenseFrequency,
    amount: number,
    date: string,
    note: string,
    templateId?: string
  ) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede registrar gastos.');
      return;
    }
    const expense: Expense = {
      id: generateId(),
      date,
      categoryId,
      frequency,
      amount,
      note: note || undefined,
      templateId,
      createdByEmail: user?.email || 'desconocido',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, EXPENSES_COLLECTION, expense.id), expense);
  };

  const editExpense = async (
    id: string,
    updates: { categoryId: string; frequency: ExpenseFrequency; amount: number; date: string; note: string }
  ) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede editar gastos.');
      return;
    }
    await updateDoc(doc(db, EXPENSES_COLLECTION, id), {
      ...updates,
      note: updates.note || undefined,
      editedAt: new Date().toISOString(),
      editedByEmail: user?.email || 'desconocido',
    });
  };

  const deleteExpense = async (id: string) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede eliminar gastos.');
      return;
    }
    await deleteDoc(doc(db, EXPENSES_COLLECTION, id));
  };

  const addExpenseTemplate = async (categoryId: string, defaultAmount: number, note: string) => {
    if (role !== 'admin') return;
    const template: ExpenseTemplate = {
      id: generateId(),
      categoryId,
      defaultAmount,
      note: note || undefined,
      active: true,
      createdByEmail: user?.email || 'desconocido',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, EXPENSE_TEMPLATES_COLLECTION, template.id), template);
  };

  const toggleExpenseTemplateActive = async (id: string, active: boolean) => {
    if (role !== 'admin') return;
    await updateDoc(doc(db, EXPENSE_TEMPLATES_COLLECTION, id), { active });
  };

  const deleteExpenseTemplate = async (id: string) => {
    if (role !== 'admin') return;
    await deleteDoc(doc(db, EXPENSE_TEMPLATES_COLLECTION, id));
  };

  const saveFinanceSettings = async (updates: {
    cardCommissionPercent: number;
    invoiceTaxPercent: number;
    vendorCommissionPercent: number;
    unitCosts: FinanceSettings['unitCosts'];
  }) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede cambiar esta configuración.');
      return;
    }
    const updated: FinanceSettings = {
      ...updates,
      updatedByEmail: user?.email || 'desconocido',
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, SETTINGS_COLLECTION, FINANCE_SETTINGS_DOC_ID), updated);
  };

  const saveLotColorSettings = async (updates: Omit<LotColorSettings, 'updatedByEmail' | 'updatedAt'>) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede cambiar esta configuración.');
      return;
    }
    const updated: LotColorSettings = {
      ...updates,
      updatedByEmail: user?.email || 'desconocido',
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, LOT_COLOR_SETTINGS_COLLECTION, LOT_COLOR_SETTINGS_DOC_ID), updated);
  };

  // Borra por completo las colecciones de "movimiento" que el admin elija
  // (ventas, apartados, lotes, etc.) para arrancar una nueva etapa de pruebas
  // o pasar a producción. Nunca toca inventario, roles, settings ni las
  // categorías/plantillas de gasto — esas colecciones ni siquiera se ofrecen
  // como opción en DataResetPanel.
  const resetTestData = async (collectionsToWipe: string[]) => {
    if (role !== 'admin') {
      alert('Solo un administrador puede reiniciar los datos.');
      return;
    }
    setResetBusy(true);
    try {
      for (const colName of collectionsToWipe) {
        const snap = await getDocs(collection(db, colName));
        const docsToDelete = snap.docs;
        for (let i = 0; i < docsToDelete.length; i += 450) {
          const chunk = docsToDelete.slice(i, i + 450);
          const batch = writeBatch(db);
          chunk.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      alert('Listo. Se borró la información seleccionada.');
    } catch (err) {
      console.error('Error al reiniciar datos:', err);
      alert('Hubo un error al borrar los datos. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setResetBusy(false);
    }
  };

  const filteredReservations = reservations.filter((res) => {
    if (filter === 'OVERDUE') return res.status === ReservationStatus.PENDING && isOverdue(res.date);
    if (filter === 'PENDING') return res.status === ReservationStatus.PENDING;
    if (filter === 'PAID') return res.status === ReservationStatus.PAID;
    if (filter === 'CANCELLED') return res.status === ReservationStatus.CANCELLED;
    if (filter === 'DELETED') return res.status === ReservationStatus.DELETED;
    return res.status !== ReservationStatus.DELETED;
  });

  const nextCorrelative = reservations.length > 0 ? Math.max(...reservations.map((r) => r.correlative)) + 1 : 1;
  const nextSaleCorrelative = sales.length > 0 ? Math.max(...sales.map((s) => s.correlative)) + 1 : 1;
  const overdueCount = reservations.filter((r) => r.status === ReservationStatus.PENDING && isOverdue(r.date)).length;
  const pendingLabelsCount = reservations.filter((r) => r.renewal && !r.renewal.labelsDone).length;
  const activeReservationsCount = reservations.filter((r) => r.status === ReservationStatus.PENDING).length;
  const pendingLotsCount = lots.filter((l) => l.verificationStatus !== 'confirmed' && l.verificationStatus !== 'flagged').length;
  const flaggedLotsCount = lots.filter((l) => l.verificationStatus === 'flagged').length;
  const todayStr = getLocalDateStr();
  const salesToday = sales.filter((s) => s.status === SaleStatus.COMPLETED && isSameLocalDay(s.date));

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#e8f7f2]">
        <p className="text-slate-400 font-bold text-sm">Cargando...</p>
      </div>
    );
  }

  if (!user) return <><EnvBanner /><Login /></>;

  if (dataLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#e8f7f2]">
        <p className="text-slate-400 font-bold text-sm">Cargando datos del negocio...</p>
      </div>
    );
  }

  const pageTitles: Record<Page, string> = {
    inicio: 'Inicio',
    apartados: 'Apartados',
    paquetes: 'Paquetes', compras: 'Compras',
    ventas: 'Ventas',
    inventario: 'Inventario',
    clientes: 'Clientes',
    devoluciones: 'Devoluciones',
    web: 'Ventas web',
    finanzas: 'Finanzas',
    ajustes: 'Ajustes',
  };

  return (
    <div className="min-h-screen bg-[#e8f7f2] lg:flex">
      <ConfirmHost />
      {renewalNotice && (
        <RenewalNotice res={renewalNotice.res} renewal={renewalNotice.renewal} onLabelsDone={() => markLabelsDone(renewalNotice.res.id)} onClose={() => setRenewalNotice(null)} />
      )}
      <Sidebar page={page} setPage={setPage} role={role} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} onLogout={() => signOut(auth)} userEmail={user.email || ''} badges={{ paquetes: packages.filter((p) => p.status === (role === 'admin' ? 'PENDING_SEND' : 'SENT')).length, apartados: overdueCount, inventario: pendingLabelsCount, ...(role === 'admin' ? { devoluciones: pendingReturnsCount } : {}), ...(role === 'admin' ? { ventas: closings.filter((c) => !c.seenAt).length } : {}) }} />

      <div className="flex-1 min-w-0">
        <EnvBanner />
        {/* Barra superior */}
        <header className="bg-white border-b border-slate-100 px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-slate-500 hover:text-slate-700">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-lg font-black text-slate-900">{pageTitles[page]}</h1>
          </div>

          <div className="flex items-center gap-3">
            {overdueCount > 0 && (
              <div className="hidden sm:flex bg-[#8c3a4b]/15 border border-[#8c3a4b]/30 px-3 py-1.5 rounded-xl items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-[#8c3a4b]"></div>
                <p className="text-[#6f2d3a] text-xs font-black">{overdueCount} VENCIDOS</p>
              </div>
            )}
            <span
              className={`text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                role === 'admin'
                  ? 'bg-[#8c3a4b]/10 text-[#8c3a4b] border-[#8c3a4b]/30'
                  : 'bg-[#2bb297]/10 text-[#1a8a72] border-[#2bb297]/30'
              }`}
            >
              {role === 'admin' ? 'Admin' : 'Tienda'}
            </span>
            <button
              onClick={() => setPage('inicio')}
              aria-label="Ir al inicio"
              title="Inicio"
              className={`w-10 h-10 flex items-center justify-center rounded-full border transition ${
                page === 'inicio' ? 'bg-[#2bb297]/10 border-[#2bb297]/30 text-[#1a8a72]' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8">
          {/* ---------------- PÁGINA: INICIO ---------------- */}
          {page === 'inicio' && (
            <div>
              <ReservationAlerts reservations={reservations} pendingLabels={pendingLabelsCount} onGoApartados={() => setPage('apartados')} onGoInventario={() => setPage('inventario')} />
              <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest mb-3">Accesos rápidos</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                <QuickSaleForm variant="card" role={role || 'employee'} onAdd={addSale} inventory={inventory} lots={lots} customers={customers} lotColorSettings={lotColorSettings} />
                {role === 'admin' && (
                  <button
                    onClick={() => { setWebFormOnOpen(true); setPage('web'); }}
                    className="relative bg-[#8c3a4b] hover:bg-[#6f2e3c] px-2 py-3 rounded-2xl transition shadow-sm flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
                  >
                    <div className="bg-white/20 w-10 h-10 rounded-xl flex items-center justify-center">
                      <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0zM3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
                      </svg>
                    </div>
                    <p className="font-black text-white text-[13px] leading-tight mt-1">Venta web</p>
                    <p className="text-[11px] text-white/80 font-bold leading-tight">Solo administradora</p>
                  </button>
                )}
                <DailyClosingButton deliveries={deliveries} packages={packages} variant="card" sales={sales} closings={closings} purchases={purchases} reservations={reservations} returns={returns} aliases={aliases} onSend={sendDailyClosing} />
                <WeekCloseButton variant="card" sales={sales} reservations={reservations} purchases={purchases} closings={closings} packages={packages} deliveries={deliveries} aliases={aliases} role={role} onRegister={addDelivery} onVoid={voidDelivery} />
                <button
                  onClick={() => setPage('ventas')}
                  className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#2bb297]/40 transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
                >
                  <div className="bg-[#c9a876]/15 w-10 h-10 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-[#8a6a3f]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h5M5 6h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2z" />
                    </svg>
                  </div>
                  <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Ventas</p>
                  <p className="text-[11px] text-slate-400 font-bold leading-tight">{salesToday.length} hoy</p>
                </button>
                <button
                  onClick={() => setPage('apartados')}
                  className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#2bb297]/40 transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
                >
                  <div className="bg-[#2bb297]/10 w-10 h-10 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-[#1a8a72]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                    </svg>
                  </div>
                  <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Apartados</p>
                  <p className="text-[11px] text-slate-400 font-bold leading-tight">{activeReservationsCount} activo{activeReservationsCount === 1 ? '' : 's'}</p>
                  {overdueCount > 0 && (
                    <span className="absolute top-2 right-2 bg-[#8c3a4b] text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center">{overdueCount}</span>
                  )}
                </button>
                <button
                  onClick={() => setPage('inventario')}
                  className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#2bb297]/40 transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
                >
                  <div className="bg-[#2bb297]/10 w-10 h-10 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-[#1a8a72]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                  <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Inventario</p>
                  <p className="text-[11px] text-slate-400 font-bold leading-tight">{inventory.length} prendas</p>
                  {role === 'admin' && flaggedLotsCount > 0 && (
                    <span className="absolute top-2 right-2 bg-[#8c3a4b] text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center">{flaggedLotsCount}</span>
                  )}
                  {role !== 'admin' && pendingLotsCount > 0 && (
                    <span className="absolute top-2 right-2 bg-[#c9a876] text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center">{pendingLotsCount}</span>
                  )}
                </button>
                <button
                  onClick={() => setPage('clientes')}
                  className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#2bb297]/40 transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
                >
                  <div className="bg-[#2bb297]/10 w-10 h-10 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-[#1a8a72]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4zm6 0a4 4 0 10-4-4" />
                    </svg>
                  </div>
                  <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Clientes</p>
                  <p className="text-[11px] text-slate-400 font-bold leading-tight">{customers.length} registrada{customers.length === 1 ? '' : 's'}</p>
                </button>
                <button
                  onClick={() => setPage('devoluciones')}
                  className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#2bb297]/40 transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
                >
                  <div className="bg-[#2bb297]/10 w-10 h-10 rounded-xl flex items-center justify-center">
                    <svg className="w-5 h-5 text-[#1a8a72]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h10a5 5 0 010 10H9M3 10l4-4M3 10l4 4" />
                    </svg>
                  </div>
                  <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Devoluciones</p>
                  <p className="text-[11px] text-slate-400 font-bold leading-tight">{role === 'admin' && pendingReturnsCount > 0 ? `${pendingReturnsCount} por revisar` : 'Registrar'}</p>
                  {role === 'admin' && pendingReturnsCount > 0 && (
                    <span className="absolute top-2 right-2 bg-[#c9a876] text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center">{pendingReturnsCount}</span>
                  )}
                </button>
                <button
                  onClick={() => setPage('paquetes')}
                  className="relative bg-white px-2 py-3 rounded-2xl border border-slate-200 hover:shadow-md hover:border-[#8c3a4b]/40 transition flex flex-col items-center justify-center text-center gap-1 min-h-[92px]"
                >
                  <div className="bg-[#8c3a4b]/10 w-10 h-10 rounded-xl flex items-center justify-center"><svg className="w-5 h-5 text-[#8c3a4b]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg></div>
                  <p className="font-black text-slate-800 text-[13px] leading-tight mt-1">Paquetes</p>
                  <p className="text-[11px] text-slate-400 font-bold leading-tight">
                    {packages.filter((p) => p.status === 'SENT').length > 0
                      ? `${packages.filter((p) => p.status === 'SENT').length} por recibir`
                      : `${packages.filter((p) => p.status === 'RECEIVED').length} por entregar`}
                  </p>
                </button>
              </div>

              <div className="mt-8">
                <Stats reservations={reservations} />
              </div>
            </div>
          )}

          {/* ---------------- PÁGINA: APARTADOS ---------------- */}
          {page === 'apartados' && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
              <div className="lg:col-span-1 space-y-4">
                <ReservationForm
                  onAdd={addReservation}
                  inventory={inventory}
                  lots={lots}
                  nextCorrelative={nextCorrelative}
                  customers={customers}
                  lotColorSettings={lotColorSettings}
                />
              </div>

              <div className="lg:col-span-3">
                <div className="mb-6 flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-2 rounded-2xl shadow-sm border border-slate-100">
                  <div className="flex flex-wrap p-1 bg-slate-50 rounded-xl w-full sm:w-auto gap-1">
                    <button onClick={() => setFilter('ALL')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${filter === 'ALL' ? 'bg-white text-[#1a8a72] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>TODOS</button>
                    <button onClick={() => setFilter('PENDING')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${filter === 'PENDING' ? 'bg-white text-[#1a8a72] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>PENDIENTES</button>
                    <button onClick={() => setFilter('OVERDUE')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${filter === 'OVERDUE' ? 'bg-[#8c3a4b] text-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>VENCIDOS</button>
                    <button onClick={() => setFilter('PAID')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${filter === 'PAID' ? 'bg-[#1a8a72] text-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>LIQUIDADOS</button>
                    <button onClick={() => setFilter('CANCELLED')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${filter === 'CANCELLED' ? 'bg-slate-500 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>LIBERADOS</button>
                    <button onClick={() => setFilter('DELETED')} className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${filter === 'DELETED' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}>ELIMINADOS</button>
                  </div>
                  <div className="flex items-center gap-3">
                    <ExportMenu reservations={reservations} />
                  </div>
                </div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">
                  Mostrando {filteredReservations.length} de {reservations.length} registros
                </p>

                <ReservationTable
                  reservations={filteredReservations}
                  onUpdateStatus={updateStatus}
                  onDelete={deleteReservation}
                  onAddPayment={addPayment}
                  onEditField={editReservationField}
                  onEditItemPrice={editReservationItemPrice}
                  role={role}
                  aliases={aliases}
                />
              </div>
            </div>
          )}

          {/* ---------------- PÁGINA: VENTAS ---------------- */}
          {page === 'ventas' && (() => {
            const resumenBlock = (
              <div>
                <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                  <h2 className="text-sm font-black text-slate-400 uppercase tracking-widest">Resumen</h2>
                  <SalesExportMenu sales={sales} aliases={aliases} />
                </div>
                <ClosingsPanel closings={closings} sales={sales} webSales={role === 'admin' ? getPaidWebSales(webSales, packages) : []} deliveries={deliveries} onVoidDelivery={voidDelivery} aliases={aliases} role={role} onMarkSeen={markClosingSeen} />
                <SalesStats sales={sales} />
                <TodaySalesHistory sales={sales} role={role} onCancelSale={cancelSale} onEditSale={setEditingSale} />
              </div>
            );

            const ventasBlock = (
              <div>
                <div className="mb-4 flex p-1 bg-slate-50 rounded-xl w-fit gap-1 border border-slate-200">
                  <button
                    onClick={() => setSaleMode('quick')}
                    className={`px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${saleMode === 'quick' ? 'bg-white text-[#1a8a72] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    Venta del día
                  </button>
                  <button
                    onClick={() => setSaleMode('history')}
                    className={`px-4 py-2 rounded-lg text-xs font-black tracking-widest uppercase transition ${saleMode === 'history' ? 'bg-white text-[#1a8a72] shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                  >
                    Historial de ventas
                  </button>
                </div>

                {saleMode === 'quick' ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <QuickSaleForm role={role || 'employee'} onAdd={addSale} inventory={inventory} lots={lots} customers={customers} lotColorSettings={lotColorSettings} />
                    <DailyClosingButton deliveries={deliveries} packages={packages} sales={sales} closings={closings} purchases={purchases} reservations={reservations} returns={returns} aliases={aliases} onSend={sendDailyClosing} />
                    <WeekCloseButton sales={sales} reservations={reservations} purchases={purchases} closings={closings} packages={packages} deliveries={deliveries} aliases={aliases} role={role} onRegister={addDelivery} onVoid={voidDelivery} />
                  </div>
                ) : (
                  <SalesHistory sales={sales} onCancel={(id: string) => cancelSale(id)} onEditSale={setEditingSale} role={role} aliases={aliases} />
                )}
              </div>
            );

            // Admin: igual que siempre (Resumen arriba). Vendedora: la venta
            // va primero y el Resumen pasa hasta abajo, oculto por defecto,
            // ya que su pantalla puede estar a la vista de otras personas.
            if (role === 'admin') {
              return (
                <div>
                  {resumenBlock}
                  <div className="mt-6">{ventasBlock}</div>
                  <div className="mt-8">
                    <PastSalesImportPanel inventory={inventory} lots={lots} sales={sales} onAddSale={addSale} onUndo={undoSalesImport} />
                  </div>
                </div>
              );
            }

            return (
              <div>
                {ventasBlock}
                <div className="mt-8 border-t border-slate-200 pt-4">
                  <button
                    onClick={() => setShowSalesStatsForEmployee((v) => !v)}
                    className="flex items-center gap-2 text-xs font-black text-slate-400 hover:text-slate-600 uppercase tracking-widest transition"
                  >
                    <svg className={`w-4 h-4 transition-transform ${showSalesStatsForEmployee ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                    </svg>
                    {showSalesStatsForEmployee ? 'Ocultar resumen del día' : 'Ver resumen del día'}
                  </button>
                  {showSalesStatsForEmployee && <div className="mt-4">{resumenBlock}</div>}
                </div>
              </div>
            );
          })()}

          {editingSale && (
            <EditSaleModal
              sale={editingSale}
              inventory={inventory}
              lots={lots}
              customers={customers}
              onSave={editSale}
              onClose={() => setEditingSale(null)}
            />
          )}

          {/* ---------------- PÁGINA: INVENTARIO ---------------- */}
          {page === 'inventario' && (
            <div className="space-y-6">
              <div className="max-w-2xl">
                <RenewedItemsPanel reservations={reservations} aliases={aliases} onLabelsDone={markLabelsDone} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl">
                <InventoryManager items={inventory} lots={lots} reservations={reservations} onUpdate={handleInventoryUpdate} role={role} onEditPrice={editInventoryPrice} />
                {role === 'admin' && (
                  <StockEntryForm unitCosts={financeSettings.unitCosts || []} lotCosts={lotCosts} inventory={inventory} onSubmit={addStockEntry} onAddInventoryItems={(items) => handleInventoryUpdate([...inventory, ...items])} lotColorSettings={lotColorSettings} />
                )}
                <ColorCalendar settings={lotColorSettings} />
                <PackagesPanel incomingOnly packages={packages} role={role} customers={customers} aliases={aliases} onSend={sendPackage} onReceive={receivePackage} onDeliver={deliverPackage} />
                <LotsPanel
                  inventory={inventory}
                  lots={lots}
                  role={role}
                  onDeleteLot={deleteLot}
                  onVerifyLot={verifyLot}
                  onCorrectQuantity={correctLotQuantity}
                  aliases={aliases}
                  lotColorSettings={lotColorSettings}
                />
                {role === 'admin' && (
                  <LotColorSettingsCard settings={lotColorSettings} aliases={aliases} onSave={saveLotColorSettings} />
                )}
              </div>

              <InventoryCatalogTable items={inventory} lots={lots} reservations={reservations} lotColorSettings={lotColorSettings} />
            </div>
          )}

          {/* ---------------- PÁGINA: COMPRAS (caja chica) ---------------- */}
          {page === 'web' && (
            role !== 'admin' ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
                <p className="text-sm font-bold text-slate-400">Esta sección es solo para administradores.</p>
              </div>
            ) : (
              <WebSalesPage
                webSales={webSales}
                packages={packages}
                webItems={webItems}
                webSettings={webSettings}
                webCredits={webCredits}
                onAdjustCredit={adjustWebCredit}
                startWithForm={webFormOnOpen}
                onFormConsumed={() => setWebFormOnOpen(false)}
                aliases={aliases}
                storeCatalog={inventory}
                onAddSale={addWebSale}
                onCancelSale={cancelWebSale}
                onSaveItem={saveWebItem}
                onDeleteItem={deleteWebItem}
                onSaveSettings={saveWebSettings}
              />
            )
          )}

          {page === 'paquetes' && (
            <PackagesPanel packages={packages} role={role} customers={customers} aliases={aliases} onSend={sendPackage} onReceive={receivePackage} onDeliver={deliverPackage} />
          )}

          {page === 'compras' && (
            <PurchasesPanel
              purchases={purchases}
              snapshot={getPettyCashSnapshot(closings, sales, reservations, purchases, getLocalDateStr(), deliveries)}
              role={role}
              currentUid={user?.uid || ''}
              aliases={aliases}
              onAdd={addPurchase}
              onVoid={voidPurchase}
            />
          )}

          {/* ---------------- PÁGINA: DEVOLUCIONES ---------------- */}
          {page === 'devoluciones' && (
            <ReturnsPanel
              customers={customers}
              inventory={inventory}
              lots={lots}
              returns={returns}
              role={role || 'employee'}
              lotColorSettings={lotColorSettings}
              onRegister={registerReturn}
              onReportDamage={reportDamage}
              onResolve={resolveReturnItem}
            />
          )}

          {/* ---------------- PÁGINA: CLIENTES ---------------- */}
          {page === 'clientes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl items-start">
              <CustomerManager
                customers={customers}
                creditLedger={creditLedger}
                role={role}
                onAdd={addCustomer}
                onUpdate={updateCustomer}
                onDelete={deleteCustomer}
                onAdjustCredit={adjustCustomerCredit}
              />
              <div className="space-y-6">
                <CustomerBalances reservations={reservations} />
                <CustomerCreditCard customers={customers} creditLedger={creditLedger} returns={returns} />
              </div>
            </div>
          )}

          {/* ---------------- PÁGINA: FINANZAS (solo admin) ---------------- */}
          {page === 'finanzas' && (
            role !== 'admin' ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
                <p className="text-sm font-bold text-slate-400">Esta sección es solo para administradores.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <ProfitabilitySummary
                    lots={lots}
                    lotCosts={lotCosts}
                    sales={sales}
                    expenses={expenses}
                    purchases={purchases}
                    writeOffs={creditLedger}
                    returns={returns}
                    webSales={getPaidWebSales(webSales, packages)}
                    webSettings={webSettings}
                    categories={expenseCategories}
                    garmentPrices={garmentPrices}
                    settings={financeSettings}
                    aliases={aliases}
                  />
                  <ExpensesPanel
                    expenses={expenses}
                    categories={expenseCategories}
                    templates={expenseTemplates}
                    aliases={aliases}
                    onAddCategory={addExpenseCategory}
                    onAddExpense={addExpense}
                    onEditExpense={editExpense}
                    onDeleteExpense={deleteExpense}
                    onAddTemplate={addExpenseTemplate}
                    onToggleTemplateActive={toggleExpenseTemplateActive}
                    onDeleteTemplate={deleteExpenseTemplate}
                  />
                </div>
                <div className="space-y-6">
                  <FinanceSettingsCard settings={financeSettings} aliases={aliases} onSave={saveFinanceSettings} />
                  <AbonosApartadosCard customers={customers} creditLedger={creditLedger} reservations={reservations} onWriteOff={writeOffCredit} />
                  <GarmentPriceCard entries={garmentPrices} aliases={aliases} onAdd={addGarmentPrice} />
                  <LotCostsCard costs={lotCosts} unitCosts={financeSettings.unitCosts || []} onSave={saveLotCost} />
                </div>
              </div>
            )
          )}

          {page === 'ajustes' && (
            role !== 'admin' ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
                <p className="text-sm font-bold text-slate-400">Esta sección es solo para administradores.</p>
              </div>
            ) : (
              <div className="max-w-xl space-y-6">
                <DataResetPanel busy={resetBusy} onReset={resetTestData} />
                <InitialLoadPanel inventory={inventory} lots={lots} lotColorSettings={lotColorSettings} onImport={importInitialInventory} onUndo={undoInitialImport} undoBlockedReason={undoBlockedReason} />
              </div>
            )
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
