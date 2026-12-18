import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../firebase';
import {
  DEFAULT_OWNER_ID,
  INITIAL_KITCHEN_ORDERS,
  INITIAL_PRODUCTS,
  INITIAL_PROMOS,
  INITIAL_SETTINGS,
  INITIAL_SHIFTS,
  INITIAL_STOCK_PURCHASES,
  INITIAL_SUPPLIERS,
  INITIAL_TRANSACTIONS,
  INITIAL_USERS,
} from '../data/seedData';
import {
  AppUser,
  BusinessUnit,
  CartItem,
  DataSourceMode,
  KitchenOrder,
  KitchenOrderItem,
  KitchenOrderStatus,
  MenuVariant,
  OrderType,
  PaymentMethod,
  Product,
  PromoRule,
  Shift,
  StockPaymentStatus,
  StockPurchase,
  StoreSettings,
  Supplier,
  Transaction,
  TransactionItem,
  UserRole,
} from '../types/pos';

const LS_KEYS = {
  users: 'kasirniaga_users_v1',
  products: 'kasirniaga_products_v1',
  shifts: 'kasirniaga_shifts_v1',
  transactions: 'kasirniaga_transactions_v1',
  kitchenOrders: 'kasirniaga_kitchen_orders_v1',
  settings: 'kasirniaga_settings_v1',
  promos: 'kasirniaga_promos_v1',
  suppliers: 'kasirniaga_suppliers_v1',
  stockPurchases: 'kasirniaga_stock_purchases_v1',
  session: 'kasirniaga_session_v1',
};

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned.slice(0, 120) || `id_${Date.now()}`;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return structuredClone(fallback);
    }
    return JSON.parse(raw) as T;
  } catch {
    return structuredClone(fallback);
  }
}

function writeLS<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error('Gagal menyimpan ke LocalStorage:', err);
  }
}

function normalizeVariants(
  raw: unknown,
  businessUnit: BusinessUnit
): MenuVariant[] {
  if (businessUnit !== 'rumah_makan' || !Array.isArray(raw)) {
    return [];
  }
  const clean: MenuVariant[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<MenuVariant>;
    const name = String(obj.name || '').trim().slice(0, 40);
    if (!name) continue;
    const type: MenuVariant['type'] =
      obj.type === 'level_rasa' ? 'level_rasa' : 'ukuran';
    clean.push({
      id: obj.id ? sanitizeId(String(obj.id)).slice(0, 60) : makeId('var').slice(0, 60),
      type,
      name,
      priceDelta: Math.max(0, Number(obj.priceDelta || 0)),
    });
    if (clean.length >= 20) break;
  }
  return clean;
}

function readLocalProducts(): Product[] {
  const stored = readLS<Product[]>(LS_KEYS.products, INITIAL_PRODUCTS);
  return stored.map((p) => {
    if (p.businessUnit === 'rumah_makan' && p.variants === undefined) {
      const seedMatch = INITIAL_PRODUCTS.find((sp) => sp.id === p.id);
      if (seedMatch?.variants) {
        return { ...p, variants: structuredClone(seedMatch.variants) };
      }
    }
    return p;
  });
}

export interface DataSnapshot {
  mode: DataSourceMode;
  currentUser: AppUser | null;
  users: AppUser[];
  products: Product[];
  shifts: Shift[];
  transactions: Transaction[];
  kitchenOrders: KitchenOrder[];
  settings: StoreSettings;
  promos: PromoRule[];
  suppliers: Supplier[];
  stockPurchases: StockPurchase[];
  firebaseConnected: boolean;
}

type Listener = (snapshot: DataSnapshot) => void;

class PosDataService {
  private listeners: Set<Listener> = new Set();
  private firestoreUnsubs: Unsubscribe[] = [];
  private firebaseUser: FirebaseUser | null = null;
  private authInitialized = false;
  private state: DataSnapshot;

  constructor() {
    const savedSession = this.readSession();
    this.state = {
      mode: 'local',
      currentUser: savedSession,
      users: readLS(LS_KEYS.users, INITIAL_USERS),
      products: readLocalProducts(),
      shifts: readLS(LS_KEYS.shifts, INITIAL_SHIFTS),
      transactions: readLS(LS_KEYS.transactions, INITIAL_TRANSACTIONS),
      kitchenOrders: readLS(LS_KEYS.kitchenOrders, INITIAL_KITCHEN_ORDERS),
      settings: readLS(LS_KEYS.settings, INITIAL_SETTINGS),
      promos: readLS(LS_KEYS.promos, INITIAL_PROMOS),
      suppliers: readLS(LS_KEYS.suppliers, INITIAL_SUPPLIERS),
      stockPurchases: readLS(LS_KEYS.stockPurchases, INITIAL_STOCK_PURCHASES),
      firebaseConnected: false,
    };

    void testConnection().then((ok) => {
      this.state = { ...this.state, firebaseConnected: ok };
      this.emit();
    });

    onAuthStateChanged(auth, async (fbUser) => {
      this.firebaseUser = fbUser;
      this.authInitialized = true;

      if (fbUser && fbUser.emailVerified) {
        await this.activateFirebaseSession(fbUser);
      } else {
        this.teardownFirestoreListeners();
        if (this.state.mode === 'firebase') {
          this.state = {
            ...this.state,
            mode: 'local',
            currentUser: this.readSession(),
          };
          this.reloadLocalState();
        }
        this.emit();
      }
    });
  }

  private readSession(): AppUser | null {
    try {
      const raw = localStorage.getItem(LS_KEYS.session);
      return raw ? (JSON.parse(raw) as AppUser) : null;
    } catch {
      return null;
    }
  }

  private writeSession(user: AppUser | null): void {
    try {
      if (user) {
        localStorage.setItem(LS_KEYS.session, JSON.stringify(user));
      } else {
        localStorage.removeItem(LS_KEYS.session);
      }
    } catch {
      // ignore storage errors
    }
  }

  private reloadLocalState(): void {
    this.state = {
      ...this.state,
      users: readLS(LS_KEYS.users, INITIAL_USERS),
      products: readLocalProducts(),
      shifts: readLS(LS_KEYS.shifts, INITIAL_SHIFTS),
      transactions: readLS(LS_KEYS.transactions, INITIAL_TRANSACTIONS),
      kitchenOrders: readLS(LS_KEYS.kitchenOrders, INITIAL_KITCHEN_ORDERS),
      settings: readLS(LS_KEYS.settings, INITIAL_SETTINGS),
      promos: readLS(LS_KEYS.promos, INITIAL_PROMOS),
      suppliers: readLS(LS_KEYS.suppliers, INITIAL_SUPPLIERS),
      stockPurchases: readLS(LS_KEYS.stockPurchases, INITIAL_STOCK_PURCHASES),
    };
  }

  public getSnapshot(): DataSnapshot {
    return this.state;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private teardownFirestoreListeners(): void {
    for (const unsub of this.firestoreUnsubs) {
      unsub();
    }
    this.firestoreUnsubs = [];
  }

  private async activateFirebaseSession(fbUser: FirebaseUser): Promise<void> {
    const uid = sanitizeId(fbUser.uid);
    const userPath = `users/${uid}`;
    let profile: AppUser;

    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        const d = userSnap.data();
        profile = {
          uid,
          name: String(d.name || fbUser.displayName || 'Pengguna'),
          email: String(d.email || fbUser.email || ''),
          role: (d.role as UserRole) || 'kasir',
          active: d.active !== false,
          createdAt: toIso(d.createdAt),
          updatedAt: toIso(d.updatedAt),
        };
      } else {
        const isBootstrapAdmin = fbUser.email === 'maritsaniafitrianadia@gmail.com';
        const initialRole: UserRole = isBootstrapAdmin ? 'admin' : 'kasir';
        await setDoc(userRef, {
          uid,
          name: (fbUser.displayName || 'Pengguna POS').slice(0, 120),
          email: (fbUser.email || 'user@kasirniaga.id').slice(0, 160),
          role: initialRole,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const now = new Date().toISOString();
        profile = {
          uid,
          name: fbUser.displayName || 'Pengguna POS',
          email: fbUser.email || '',
          role: initialRole,
          active: true,
          createdAt: now,
          updatedAt: now,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    this.state = {
      ...this.state,
      mode: 'firebase',
      currentUser: profile,
    };
    this.emit();

    this.attachFirestoreListeners(uid);
  }

  private attachFirestoreListeners(ownerId: string): void {
    this.teardownFirestoreListeners();

    const productsQ = query(
      collection(db, 'products'),
      where('ownerId', '==', ownerId),
      limit(150)
    );
    this.firestoreUnsubs.push(
      onSnapshot(
        productsQ,
        (snap) => {
          const items: Product[] = snap.docs.map((d) => {
            const data = d.data();
            const unit = (data.businessUnit as Product['businessUnit']) || 'toserba';
            return {
              id: d.id,
              ownerId: String(data.ownerId),
              name: String(data.name || ''),
              businessUnit: unit,
              category: String(data.category || ''),
              sku: String(data.sku || ''),
              barcode: String(data.barcode || ''),
              costPrice: Number(data.costPrice || 0),
              sellPrice: Number(data.sellPrice || 0),
              stock: Number(data.stock || 0),
              minStock: Number(data.minStock || 0),
              unit: String(data.unit || 'Pcs'),
              isAvailable: data.isAvailable !== false,
              variants: normalizeVariants(data.variants, unit),
              imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
              createdAt: toIso(data.createdAt),
              updatedAt: toIso(data.updatedAt),
            };
          });
          this.state = { ...this.state, products: items };
          this.emit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'products')
      )
    );

    const shiftsQ = query(
      collection(db, 'shifts'),
      where('ownerId', '==', ownerId),
      limit(50)
    );
    this.firestoreUnsubs.push(
      onSnapshot(
        shiftsQ,
        (snap) => {
          const items: Shift[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId),
                cashierId: String(data.cashierId),
                cashierName: String(data.cashierName || ''),
                status: (data.status as Shift['status']) || 'open',
                openingCash: Number(data.openingCash || 0),
                cashSales: Number(data.cashSales || 0),
                nonCashSales: Number(data.nonCashSales || 0),
                expectedCash: Number(data.expectedCash || 0),
                actualCash: data.actualCash !== undefined ? Number(data.actualCash) : undefined,
                variance: data.variance !== undefined ? Number(data.variance) : undefined,
                notes: data.notes ? String(data.notes) : undefined,
                openedAt: String(data.openedAt || ''),
                closedAt: data.closedAt ? String(data.closedAt) : undefined,
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
            })
            .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime());
          this.state = { ...this.state, shifts: items };
          this.emit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'shifts')
      )
    );

    const txQ = query(
      collection(db, 'transactions'),
      where('ownerId', '==', ownerId),
      limit(120)
    );
    this.firestoreUnsubs.push(
      onSnapshot(
        txQ,
        (snap) => {
          const existingMap = new Map(this.state.transactions.map((t) => [t.id, t.items]));
          const items: Transaction[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId),
                receiptNo: String(data.receiptNo || ''),
                shiftId: String(data.shiftId || ''),
                cashierId: String(data.cashierId || ''),
                cashierName: String(data.cashierName || ''),
                orderType: (data.orderType as OrderType) || 'retail',
                tableNumber: data.tableNumber ? String(data.tableNumber) : undefined,
                itemsSummary: String(data.itemsSummary || ''),
                itemsCount: Number(data.itemsCount || 1),
                items: existingMap.get(d.id) || [],
                subtotal: Number(data.subtotal || 0),
                discount: Number(data.discount || 0),
                taxAmount: Number(data.taxAmount || 0),
                total: Number(data.total || 0),
                paymentMethod: (data.paymentMethod as PaymentMethod) || 'tunai',
                amountPaid: Number(data.amountPaid || 0),
                changeAmount: Number(data.changeAmount || 0),
                status: (data.status as Transaction['status']) || 'completed',
                voidReason: data.voidReason ? String(data.voidReason) : undefined,
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          this.state = { ...this.state, transactions: items };
          this.emit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
      )
    );

    const koQ = query(
      collection(db, 'kitchen_orders'),
      where('ownerId', '==', ownerId),
      limit(80)
    );
    this.firestoreUnsubs.push(
      onSnapshot(
        koQ,
        async (snap) => {
          const orders: KitchenOrder[] = await Promise.all(
            snap.docs.map(async (d) => {
              const data = d.data();
              let subItems: KitchenOrderItem[] = [];
              if (data.status !== 'selesai') {
                try {
                  const subSnap = await getDocs(collection(db, 'kitchen_orders', d.id, 'items'));
                  subItems = subSnap.docs.map((sd) => {
                    const sData = sd.data();
                    return {
                      id: sd.id,
                      ownerId: String(sData.ownerId),
                      orderId: d.id,
                      productName: String(sData.productName || ''),
                      qty: Number(sData.qty || 1),
                      note: sData.note ? String(sData.note) : undefined,
                    };
                  });
                } catch (subErr) {
                  handleFirestoreError(subErr, OperationType.LIST, `kitchen_orders/${d.id}/items`);
                }
              }
              return {
                id: d.id,
                ownerId: String(data.ownerId),
                transactionId: String(data.transactionId || ''),
                receiptNo: String(data.receiptNo || ''),
                orderType: (data.orderType as KitchenOrder['orderType']) || 'dine_in',
                tableNumber: data.tableNumber ? String(data.tableNumber) : undefined,
                cashierName: String(data.cashierName || ''),
                status: (data.status as KitchenOrderStatus) || 'baru',
                itemsSummary: String(data.itemsSummary || ''),
                items: subItems,
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
            })
          );
          orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          this.state = { ...this.state, kitchenOrders: orders };
          this.emit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'kitchen_orders')
      )
    );

    const settingRef = doc(db, 'settings', ownerId);
    this.firestoreUnsubs.push(
      onSnapshot(
        settingRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            this.state = {
              ...this.state,
              settings: {
                ownerId: String(data.ownerId),
                storeName: String(data.storeName || INITIAL_SETTINGS.storeName),
                storeAddress: String(data.storeAddress || ''),
                storePhone: String(data.storePhone || ''),
                taxEnabled: Boolean(data.taxEnabled),
                taxRate: Number(data.taxRate || 0),
                serviceChargeRate: Number(data.serviceChargeRate || 0),
                receiptFooter: String(data.receiptFooter || ''),
                printerWidth: (data.printerWidth as '58mm' | '80mm') || '80mm',
                updatedAt: toIso(data.updatedAt),
              },
            };
            this.emit();
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `settings/${ownerId}`)
      )
    );

    const promosQ = query(
      collection(db, 'promos'),
      where('ownerId', '==', ownerId),
      limit(100)
    );
    this.firestoreUnsubs.push(
      onSnapshot(
        promosQ,
        (snap) => {
          const items: PromoRule[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId),
                name: String(data.name || ''),
                promoType: (data.promoType as PromoRule['promoType']) || 'general',
                targetScope: (data.targetScope as PromoRule['targetScope']) || 'all',
                targetValue: String(data.targetValue || ''),
                discountType: (data.discountType as PromoRule['discountType']) || 'percent',
                discountValue: Number(data.discountValue || 0),
                minSubtotal: Number(data.minSubtotal || 0),
                autoApply: data.autoApply !== false,
                activeDays: Array.isArray(data.activeDays)
                  ? data.activeDays.map((n) => Number(n)).filter((n) => n >= 0 && n <= 6)
                  : [],
                active: data.active !== false,
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          this.state = { ...this.state, promos: items };
          this.emit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'promos')
      )
    );

    const suppliersQ = query(
      collection(db, 'suppliers'),
      where('ownerId', '==', ownerId),
      limit(100)
    );
    this.firestoreUnsubs.push(
      onSnapshot(
        suppliersQ,
        (snap) => {
          const items: Supplier[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId),
                name: String(data.name || ''),
                contactPerson: String(data.contactPerson || ''),
                phone: String(data.phone || ''),
                address: String(data.address || ''),
                category: String(data.category || ''),
                notes: String(data.notes || ''),
                active: data.active !== false,
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name));
          this.state = { ...this.state, suppliers: items };
          this.emit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
      )
    );

    const purchasesQ = query(
      collection(db, 'stock_purchases'),
      where('ownerId', '==', ownerId),
      limit(120)
    );
    this.firestoreUnsubs.push(
      onSnapshot(
        purchasesQ,
        (snap) => {
          const items: StockPurchase[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId),
                invoiceNo: String(data.invoiceNo || ''),
                supplierId: String(data.supplierId || ''),
                supplierName: String(data.supplierName || ''),
                productId: String(data.productId || ''),
                productName: String(data.productName || ''),
                qty: Number(data.qty || 1),
                unit: String(data.unit || 'Pcs'),
                unitCost: Number(data.unitCost || 0),
                totalCost: Number(data.totalCost || 0),
                paymentStatus: (data.paymentStatus as StockPaymentStatus) || 'lunas',
                notes: String(data.notes || ''),
                purchasedAt: String(data.purchasedAt || toIso(data.createdAt)),
                createdAt: toIso(data.createdAt),
                updatedAt: toIso(data.updatedAt),
              };
            })
            .sort((a, b) => new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime());
          this.state = { ...this.state, stockPurchases: items };
          this.emit();
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stock_purchases')
      )
    );
  }

  public async seedSampleDataToCloud(): Promise<void> {
    if (this.state.mode !== 'firebase' || !this.state.currentUser) return;
    const ownerId = this.state.currentUser.uid;
    const batch = writeBatch(db);

    for (const prod of INITIAL_PRODUCTS) {
      const ref = doc(db, 'products', sanitizeId(`${ownerId}_${prod.id}`));
      batch.set(ref, {
        ownerId,
        name: prod.name.slice(0, 120),
        businessUnit: prod.businessUnit,
        category: prod.category.slice(0, 60),
        sku: prod.sku.slice(0, 40),
        barcode: prod.barcode.slice(0, 64),
        costPrice: prod.costPrice,
        sellPrice: prod.sellPrice,
        stock: prod.stock,
        minStock: prod.minStock,
        unit: prod.unit.slice(0, 30),
        isAvailable: prod.isAvailable,
        variants: normalizeVariants(prod.variants, prod.businessUnit),
        ...(prod.imageUrl ? { imageUrl: prod.imageUrl.slice(0, 300) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const promo of INITIAL_PROMOS) {
      const ref = doc(db, 'promos', sanitizeId(`${ownerId}_${promo.id}`));
      batch.set(ref, {
        ownerId,
        name: promo.name.slice(0, 120),
        promoType: promo.promoType,
        targetScope: promo.targetScope,
        targetValue:
          promo.targetScope === 'product' && promo.targetValue
            ? sanitizeId(`${ownerId}_${promo.targetValue}`)
            : promo.targetValue.slice(0, 128),
        discountType: promo.discountType,
        discountValue: promo.discountValue,
        minSubtotal: promo.minSubtotal,
        autoApply: promo.autoApply,
        activeDays: promo.activeDays,
        active: promo.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const sup of INITIAL_SUPPLIERS) {
      const ref = doc(db, 'suppliers', sanitizeId(`${ownerId}_${sup.id}`));
      batch.set(ref, {
        ownerId,
        name: sup.name.slice(0, 120),
        contactPerson: sup.contactPerson.slice(0, 100),
        phone: sup.phone.slice(0, 40),
        address: sup.address.slice(0, 240),
        category: sup.category.slice(0, 80),
        notes: sup.notes.slice(0, 300),
        active: sup.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const po of INITIAL_STOCK_PURCHASES) {
      const ref = doc(db, 'stock_purchases', sanitizeId(`${ownerId}_${po.id}`));
      batch.set(ref, {
        ownerId,
        invoiceNo: po.invoiceNo.slice(0, 40),
        supplierId: sanitizeId(`${ownerId}_${po.supplierId}`),
        supplierName: po.supplierName.slice(0, 120),
        productId: sanitizeId(`${ownerId}_${po.productId}`),
        productName: po.productName.slice(0, 120),
        qty: po.qty,
        unit: po.unit.slice(0, 30),
        unitCost: po.unitCost,
        totalCost: po.totalCost,
        paymentStatus: po.paymentStatus,
        notes: po.notes.slice(0, 300),
        purchasedAt: po.purchasedAt.slice(0, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const settingRef = doc(db, 'settings', ownerId);
    batch.set(settingRef, {
      ownerId,
      storeName: INITIAL_SETTINGS.storeName,
      storeAddress: INITIAL_SETTINGS.storeAddress,
      storePhone: INITIAL_SETTINGS.storePhone,
      taxEnabled: INITIAL_SETTINGS.taxEnabled,
      taxRate: INITIAL_SETTINGS.taxRate,
      serviceChargeRate: INITIAL_SETTINGS.serviceChargeRate,
      receiptFooter: INITIAL_SETTINGS.receiptFooter,
      printerWidth: INITIAL_SETTINGS.printerWidth,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'seed_batch');
    }
  }

  // ==================== AUTH METHODS ====================

  public loginWithDemoRole(role: UserRole): AppUser {
    const users = readLS(LS_KEYS.users, INITIAL_USERS);
    const matched = users.find((u) => u.role === role && u.active) || INITIAL_USERS[0];
    this.teardownFirestoreListeners();
    this.writeSession(matched);
    this.reloadLocalState();
    this.state = {
      ...this.state,
      mode: 'local',
      currentUser: matched,
    };
    this.emit();
    return matched;
  }

  public async loginWithEmailPassword(email: string, password: string): Promise<AppUser> {
    const normalizedEmail = email.trim().toLowerCase();
    const users = readLS(LS_KEYS.users, INITIAL_USERS);
    const localMatch = users.find(
      (u) => u.email.toLowerCase() === normalizedEmail && u.active
    );

    if (localMatch && (!localMatch.password || localMatch.password === password)) {
      this.teardownFirestoreListeners();
      this.writeSession(localMatch);
      this.reloadLocalState();
      this.state = {
        ...this.state,
        mode: 'local',
        currentUser: localMatch,
      };
      this.emit();
      return localMatch;
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      if (!cred.user.emailVerified) {
        throw new Error('Email belum terverifikasi di Firebase Auth.');
      }
      await this.activateFirebaseSession(cred.user);
      return this.state.currentUser!;
    } catch (error: unknown) {
      if (localMatch) {
        throw new Error('Kata sandi salah. Untuk akun demo, gunakan "password123".');
      }
      const msg = error instanceof Error ? error.message : 'Gagal masuk';
      if (msg.includes('operation-not-allowed')) {
        throw new Error(
          'Provider Email/Password belum diaktifkan di Firebase Console. Gunakan Login Google atau Akun Demo Cepat.'
        );
      }
      throw new Error('Email atau kata sandi tidak ditemukan. Silakan gunakan Akun Demo Cepat atau Login Google.');
    }
  }

  public async loginWithGoogle(): Promise<void> {
    const result = await signInWithPopup(auth, googleProvider);
    if (result.user) {
      await this.activateFirebaseSession(result.user);
    }
  }

  public async logout(): Promise<void> {
    this.writeSession(null);
    this.teardownFirestoreListeners();
    if (auth.currentUser) {
      await signOut(auth);
    }
    this.state = {
      ...this.state,
      mode: 'local',
      currentUser: null,
    };
    this.emit();
  }

  // ==================== USER MANAGEMENT ====================

  public async saveUser(user: Omit<AppUser, 'createdAt' | 'updatedAt'>): Promise<void> {
    const now = new Date().toISOString();
    if (this.state.mode === 'local') {
      const users = [...this.state.users];
      const idx = users.findIndex((u) => u.uid === user.uid);
      if (idx >= 0) {
        users[idx] = { ...users[idx], ...user, updatedAt: now };
      } else {
        users.push({ ...user, createdAt: now, updatedAt: now });
      }
      writeLS(LS_KEYS.users, users);
      this.state = { ...this.state, users };
      this.emit();
      return;
    }

    const uid = sanitizeId(user.uid);
    try {
      const ref = doc(db, 'users', uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          name: user.name.slice(0, 120),
          email: user.email.slice(0, 160),
          role: user.role,
          active: user.active,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid,
          name: user.name.slice(0, 120),
          email: user.email.slice(0, 160),
          role: user.role,
          active: user.active,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }

  public async deleteUser(uid: string): Promise<void> {
    if (this.state.mode === 'local') {
      const users = this.state.users.filter((u) => u.uid !== uid);
      writeLS(LS_KEYS.users, users);
      this.state = { ...this.state, users };
      this.emit();
      return;
    }

    try {
      await deleteDoc(doc(db, 'users', sanitizeId(uid)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  }

  // ==================== SHIFT MANAGEMENT ====================

  public getActiveShift(): Shift | null {
    return this.state.shifts.find((s) => s.status === 'open') || null;
  }

  public async openShift(cashierName: string, openingCash: number): Promise<Shift> {
    const user = this.state.currentUser;
    if (!user) throw new Error('Pengguna belum masuk.');

    const now = new Date().toISOString();
    const id = makeId('shift');
    const ownerId = this.state.mode === 'firebase' ? user.uid : DEFAULT_OWNER_ID;

    const newShift: Shift = {
      id,
      ownerId,
      cashierId: user.uid,
      cashierName: cashierName.trim().slice(0, 120) || user.name,
      status: 'open',
      openingCash: Math.max(0, openingCash),
      cashSales: 0,
      nonCashSales: 0,
      expectedCash: Math.max(0, openingCash),
      openedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    if (this.state.mode === 'local') {
      const shifts = [newShift, ...this.state.shifts];
      writeLS(LS_KEYS.shifts, shifts);
      this.state = { ...this.state, shifts };
      this.emit();
      return newShift;
    }

    try {
      await setDoc(doc(db, 'shifts', id), {
        ownerId,
        cashierId: sanitizeId(user.uid),
        cashierName: newShift.cashierName,
        status: 'open',
        openingCash: newShift.openingCash,
        cashSales: 0,
        nonCashSales: 0,
        expectedCash: newShift.expectedCash,
        openedAt: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newShift;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `shifts/${id}`);
    }
  }

  public async closeShift(shiftId: string, actualCash: number, notes: string): Promise<Shift> {
    const existingShift = this.state.shifts.find((s) => s.id === shiftId);
    if (!existingShift) throw new Error('Shift tidak ditemukan.');

    const now = new Date().toISOString();
    const variance = actualCash - existingShift.expectedCash;
    const closedShift: Shift = {
      ...existingShift,
      status: 'closed',
      actualCash,
      variance,
      notes: notes.trim().slice(0, 300),
      closedAt: now,
      updatedAt: now,
    };

    if (this.state.mode === 'local') {
      const shifts = this.state.shifts.map((s) => (s.id === shiftId ? closedShift : s));
      writeLS(LS_KEYS.shifts, shifts);
      this.state = { ...this.state, shifts };
      this.emit();
      return closedShift;
    }

    try {
      await updateDoc(doc(db, 'shifts', sanitizeId(shiftId)), {
        status: 'closed',
        actualCash,
        variance,
        notes: closedShift.notes || '',
        closedAt: now,
        updatedAt: serverTimestamp(),
      });
      return closedShift;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `shifts/${shiftId}`);
    }
  }

  // ==================== PRODUCT & INVENTORY ====================

  public async saveProduct(
    payload: Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<void> {
    const user = this.state.currentUser;
    const ownerId = this.state.mode === 'firebase' && user ? user.uid : DEFAULT_OWNER_ID;
    const now = new Date().toISOString();
    const id = payload.id ? sanitizeId(payload.id) : makeId('prod');
    const isEdit = Boolean(payload.id && this.state.products.some((p) => p.id === payload.id));

    const cleanVariants = normalizeVariants(payload.variants, payload.businessUnit);

    if (this.state.mode === 'local') {
      const products = [...this.state.products];
      if (isEdit) {
        const idx = products.findIndex((p) => p.id === payload.id);
        products[idx] = {
          ...products[idx],
          ...payload,
          variants: cleanVariants,
          id: products[idx].id,
          ownerId,
          updatedAt: now,
        };
      } else {
        products.unshift({
          ...payload,
          variants: cleanVariants,
          id,
          ownerId,
          createdAt: now,
          updatedAt: now,
        });
      }
      writeLS(LS_KEYS.products, products);
      this.state = { ...this.state, products };
      this.emit();
      return;
    }

    try {
      const ref = doc(db, 'products', id);
      if (isEdit) {
        await updateDoc(ref, {
          name: payload.name.slice(0, 120),
          category: payload.category.slice(0, 60),
          sku: (payload.sku || '').slice(0, 40),
          barcode: (payload.barcode || '').slice(0, 64),
          costPrice: Math.max(0, Number(payload.costPrice || 0)),
          sellPrice: Math.max(0, Number(payload.sellPrice || 0)),
          stock: Math.max(0, Number(payload.stock || 0)),
          minStock: Math.max(0, Number(payload.minStock || 0)),
          unit: (payload.unit || 'Pcs').slice(0, 30),
          isAvailable: Boolean(payload.isAvailable),
          variants: cleanVariants,
          ...(payload.imageUrl ? { imageUrl: payload.imageUrl.slice(0, 300) } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId,
          name: payload.name.slice(0, 120),
          businessUnit: payload.businessUnit,
          category: payload.category.slice(0, 60),
          sku: (payload.sku || '').slice(0, 40),
          barcode: (payload.barcode || '').slice(0, 64),
          costPrice: Math.max(0, Number(payload.costPrice || 0)),
          sellPrice: Math.max(0, Number(payload.sellPrice || 0)),
          stock: Math.max(0, Number(payload.stock || 0)),
          minStock: Math.max(0, Number(payload.minStock || 0)),
          unit: (payload.unit || 'Pcs').slice(0, 30),
          isAvailable: Boolean(payload.isAvailable),
          variants: cleanVariants,
          ...(payload.imageUrl ? { imageUrl: payload.imageUrl.slice(0, 300) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `products/${id}`);
    }
  }

  public async toggleProductAvailability(productId: string, isAvailable: boolean): Promise<void> {
    if (this.state.mode === 'local') {
      const now = new Date().toISOString();
      const products = this.state.products.map((p) =>
        p.id === productId ? { ...p, isAvailable, updatedAt: now } : p
      );
      writeLS(LS_KEYS.products, products);
      this.state = { ...this.state, products };
      this.emit();
      return;
    }

    try {
      await updateDoc(doc(db, 'products', sanitizeId(productId)), {
        isAvailable,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `products/${productId}`);
    }
  }

  public async deleteProduct(productId: string): Promise<void> {
    if (this.state.mode === 'local') {
      const products = this.state.products.filter((p) => p.id !== productId);
      writeLS(LS_KEYS.products, products);
      this.state = { ...this.state, products };
      this.emit();
      return;
    }

    try {
      await deleteDoc(doc(db, 'products', sanitizeId(productId)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
    }
  }

  // ==================== TRANSACTIONS & KDS ====================

  public async getTransactionWithItems(tx: Transaction): Promise<Transaction> {
    if (tx.items.length > 0 || this.state.mode === 'local') {
      return tx;
    }
    try {
      const snap = await getDocs(collection(db, 'transactions', tx.id, 'items'));
      const items: TransactionItem[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId),
          transactionId: tx.id,
          productId: String(data.productId),
          name: String(data.name),
          businessUnit: data.businessUnit as TransactionItem['businessUnit'],
          qty: Number(data.qty || 1),
          unitPrice: Number(data.unitPrice || 0),
          costPrice: Number(data.costPrice || 0),
          note: data.note ? String(data.note) : undefined,
        };
      });
      const updated = { ...tx, items };
      this.state = {
        ...this.state,
        transactions: this.state.transactions.map((t) => (t.id === tx.id ? updated : t)),
      };
      this.emit();
      return updated;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, `transactions/${tx.id}/items`);
    }
  }

  public async createTransaction(params: {
    shiftId: string;
    cart: CartItem[];
    orderType: OrderType;
    tableNumber?: string;
    discount: number;
    taxAmount: number;
    paymentMethod: PaymentMethod;
    amountPaid: number;
  }): Promise<Transaction> {
    const user = this.state.currentUser;
    if (!user) throw new Error('Sesi pengguna tidak valid.');
    const shift = this.state.shifts.find((s) => s.id === params.shiftId && s.status === 'open');
    if (!shift) throw new Error('Shift kasir belum dibuka.');
    if (params.cart.length === 0) throw new Error('Keranjang belanja masih kosong.');

    const ownerId = this.state.mode === 'firebase' ? user.uid : DEFAULT_OWNER_ID;
    const txId = makeId('tx');
    const now = new Date().toISOString();
    const seqNum = String(this.state.transactions.length + 105).padStart(4, '0');
    const receiptNo = `KN-${new Date().getFullYear()}-${seqNum}`;

    const getLineDisplayName = (item: CartItem) =>
      (item.variantLabel
        ? `${item.product.name} (${item.variantLabel})`
        : item.product.name
      ).slice(0, 120);
    const getLineUnitPrice = (item: CartItem) =>
      Number.isFinite(item.unitPrice) ? item.unitPrice : item.product.sellPrice;

    const subtotal = params.cart.reduce(
      (sum, item) => sum + getLineUnitPrice(item) * item.qty,
      0
    );
    const discount = Math.max(0, Math.min(subtotal, params.discount));
    const total = Math.max(0, subtotal - discount + params.taxAmount);
    const amountPaid = params.paymentMethod === 'tunai' ? Math.max(total, params.amountPaid) : total;
    const changeAmount = Math.max(0, amountPaid - total);
    const itemsCount = params.cart.reduce((sum, item) => sum + item.qty, 0);
    const itemsSummary = params.cart
      .map((item) => `${item.qty}x ${getLineDisplayName(item)}`)
      .join(', ')
      .slice(0, 500);

    const txItems: TransactionItem[] = params.cart.map((item, index) => ({
      id: sanitizeId(`txi_${txId}_${index}`),
      ownerId,
      transactionId: txId,
      productId: item.product.id,
      name: getLineDisplayName(item),
      businessUnit: item.product.businessUnit,
      qty: item.qty,
      unitPrice: getLineUnitPrice(item),
      costPrice: item.product.costPrice,
      note: item.note.trim().slice(0, 160) || undefined,
    }));

    const newTx: Transaction = {
      id: txId,
      ownerId,
      receiptNo,
      shiftId: shift.id,
      cashierId: user.uid,
      cashierName: shift.cashierName,
      orderType: params.orderType,
      tableNumber: params.orderType === 'dine_in' ? (params.tableNumber || '').trim().slice(0, 20) : undefined,
      itemsSummary,
      itemsCount,
      items: txItems,
      subtotal,
      discount,
      taxAmount: params.taxAmount,
      total,
      paymentMethod: params.paymentMethod,
      amountPaid,
      changeAmount,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    };

    const kitchenCartItems = params.cart.filter((c) => c.product.businessUnit === 'rumah_makan');
    let newKitchenOrder: KitchenOrder | null = null;

    if (kitchenCartItems.length > 0) {
      const koId = makeId('ko');
      const koOrderType: 'dine_in' | 'take_away' =
        params.orderType === 'dine_in' ? 'dine_in' : 'take_away';
      const koSummary = kitchenCartItems
        .map((c) => `${c.qty}x ${getLineDisplayName(c)}`)
        .join(', ')
        .slice(0, 600);
      newKitchenOrder = {
        id: koId,
        ownerId,
        transactionId: txId,
        receiptNo,
        orderType: koOrderType,
        tableNumber: koOrderType === 'dine_in' ? newTx.tableNumber : undefined,
        cashierName: shift.cashierName,
        status: 'baru',
        itemsSummary: koSummary,
        items: kitchenCartItems.map((c, idx) => ({
          id: sanitizeId(`koi_${koId}_${idx}`),
          ownerId,
          orderId: koId,
          productName: getLineDisplayName(c),
          qty: c.qty,
          note: c.note.trim().slice(0, 160) || undefined,
        })),
        createdAt: now,
        updatedAt: now,
      };
    }

    if (this.state.mode === 'local') {
      const transactions = [newTx, ...this.state.transactions];
      writeLS(LS_KEYS.transactions, transactions);

      const updatedProducts = this.state.products.map((p) => {
        const bought = params.cart.find((c) => c.product.id === p.id);
        if (!bought || p.businessUnit !== 'toserba') return p;
        return {
          ...p,
          stock: Math.max(0, p.stock - bought.qty),
          updatedAt: now,
        };
      });
      writeLS(LS_KEYS.products, updatedProducts);

      const isCash = params.paymentMethod === 'tunai';
      const updatedShifts = this.state.shifts.map((s) => {
        if (s.id !== shift.id) return s;
        const cashSales = s.cashSales + (isCash ? total : 0);
        const nonCashSales = s.nonCashSales + (isCash ? 0 : total);
        return {
          ...s,
          cashSales,
          nonCashSales,
          expectedCash: s.openingCash + cashSales,
          updatedAt: now,
        };
      });
      writeLS(LS_KEYS.shifts, updatedShifts);

      let kitchenOrders = this.state.kitchenOrders;
      if (newKitchenOrder) {
        kitchenOrders = [newKitchenOrder, ...kitchenOrders];
        writeLS(LS_KEYS.kitchenOrders, kitchenOrders);
      }

      this.state = {
        ...this.state,
        transactions,
        products: updatedProducts,
        shifts: updatedShifts,
        kitchenOrders,
      };
      this.emit();
      return newTx;
    }

    try {
      const batch = writeBatch(db);
      const txRef = doc(db, 'transactions', txId);
      batch.set(txRef, {
        ownerId,
        receiptNo,
        shiftId: shift.id,
        cashierId: sanitizeId(user.uid),
        cashierName: shift.cashierName,
        orderType: params.orderType,
        ...(newTx.tableNumber ? { tableNumber: newTx.tableNumber } : {}),
        itemsSummary,
        itemsCount,
        subtotal,
        discount,
        taxAmount: params.taxAmount,
        total,
        paymentMethod: params.paymentMethod,
        amountPaid,
        changeAmount,
        status: 'completed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const item of txItems) {
        const itemRef = doc(db, 'transactions', txId, 'items', item.id);
        batch.set(itemRef, {
          ownerId,
          transactionId: txId,
          productId: sanitizeId(item.productId),
          name: item.name,
          businessUnit: item.businessUnit,
          qty: item.qty,
          unitPrice: item.unitPrice,
          costPrice: item.costPrice,
          ...(item.note ? { note: item.note } : {}),
        });
      }

      for (const c of params.cart) {
        if (c.product.businessUnit === 'toserba') {
          const prodRef = doc(db, 'products', sanitizeId(c.product.id));
          batch.update(prodRef, {
            stock: Math.max(0, c.product.stock - c.qty),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const isCash = params.paymentMethod === 'tunai';
      const cashSales = shift.cashSales + (isCash ? total : 0);
      const nonCashSales = shift.nonCashSales + (isCash ? 0 : total);
      batch.update(doc(db, 'shifts', sanitizeId(shift.id)), {
        cashSales,
        nonCashSales,
        expectedCash: shift.openingCash + cashSales,
        updatedAt: serverTimestamp(),
      });

      if (newKitchenOrder) {
        const koRef = doc(db, 'kitchen_orders', newKitchenOrder.id);
        batch.set(koRef, {
          ownerId,
          transactionId: txId,
          receiptNo,
          orderType: newKitchenOrder.orderType,
          ...(newKitchenOrder.tableNumber ? { tableNumber: newKitchenOrder.tableNumber } : {}),
          cashierName: shift.cashierName,
          status: 'baru',
          itemsSummary: newKitchenOrder.itemsSummary,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const koi of newKitchenOrder.items) {
          batch.set(doc(db, 'kitchen_orders', newKitchenOrder.id, 'items', koi.id), {
            ownerId,
            orderId: newKitchenOrder.id,
            productName: koi.productName,
            qty: koi.qty,
            ...(koi.note ? { note: koi.note } : {}),
          });
        }
      }

      await batch.commit();
      return newTx;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `transactions/${txId}`);
    }
  }

  public async voidTransaction(transactionId: string, voidReason: string): Promise<void> {
    const tx = this.state.transactions.find((t) => t.id === transactionId);
    if (!tx || tx.status === 'voided') return;
    const now = new Date().toISOString();
    const reason = voidReason.trim().slice(0, 200) || 'Dibatalkan oleh Admin';

    if (this.state.mode === 'local') {
      const transactions = this.state.transactions.map((t) =>
        t.id === transactionId ? { ...t, status: 'voided' as const, voidReason: reason, updatedAt: now } : t
      );
      writeLS(LS_KEYS.transactions, transactions);
      this.state = { ...this.state, transactions };
      this.emit();
      return;
    }

    try {
      await updateDoc(doc(db, 'transactions', sanitizeId(transactionId)), {
        status: 'voided',
        voidReason: reason,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `transactions/${transactionId}`);
    }
  }

  public async updateKitchenOrderStatus(
    orderId: string,
    nextStatus: KitchenOrderStatus
  ): Promise<void> {
    const now = new Date().toISOString();
    if (this.state.mode === 'local') {
      const kitchenOrders = this.state.kitchenOrders.map((o) =>
        o.id === orderId ? { ...o, status: nextStatus, updatedAt: now } : o
      );
      writeLS(LS_KEYS.kitchenOrders, kitchenOrders);
      this.state = { ...this.state, kitchenOrders };
      this.emit();
      return;
    }

    try {
      await updateDoc(doc(db, 'kitchen_orders', sanitizeId(orderId)), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `kitchen_orders/${orderId}`);
    }
  }

  // ==================== SETTINGS ====================

  public async saveSettings(next: Omit<StoreSettings, 'ownerId' | 'updatedAt'>): Promise<void> {
    const user = this.state.currentUser;
    const ownerId = this.state.mode === 'firebase' && user ? user.uid : DEFAULT_OWNER_ID;
    const now = new Date().toISOString();
    const full: StoreSettings = {
      ...next,
      ownerId,
      updatedAt: now,
    };

    if (this.state.mode === 'local') {
      writeLS(LS_KEYS.settings, full);
      this.state = { ...this.state, settings: full };
      this.emit();
      return;
    }

    try {
      await setDoc(doc(db, 'settings', ownerId), {
        ownerId,
        storeName: full.storeName.slice(0, 120),
        storeAddress: full.storeAddress.slice(0, 240),
        storePhone: full.storePhone.slice(0, 40),
        taxEnabled: full.taxEnabled,
        taxRate: full.taxRate,
        serviceChargeRate: full.serviceChargeRate,
        receiptFooter: full.receiptFooter.slice(0, 200),
        printerWidth: full.printerWidth,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `settings/${ownerId}`);
    }
  }

  // ==================== PROMOS & DISCOUNTS ====================

  public async savePromo(
    payload: Omit<PromoRule, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<void> {
    const user = this.state.currentUser;
    const ownerId = this.state.mode === 'firebase' && user ? user.uid : DEFAULT_OWNER_ID;
    const now = new Date().toISOString();
    const id = payload.id ? sanitizeId(payload.id) : makeId('promo');
    const isEdit = Boolean(payload.id && this.state.promos.some((p) => p.id === payload.id));

    const cleanDays = Array.from(
      new Set(payload.activeDays.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6))
    ).sort((a, b) => a - b);

    const cleanDiscount =
      payload.discountType === 'percent'
        ? Math.min(100, Math.max(0, Number(payload.discountValue || 0)))
        : Math.max(0, Number(payload.discountValue || 0));

    const normalized = {
      name: payload.name.trim().slice(0, 120),
      promoType: payload.promoType,
      targetScope: payload.targetScope,
      targetValue: payload.targetScope === 'all' ? '' : payload.targetValue.trim().slice(0, 128),
      discountType: payload.discountType,
      discountValue: cleanDiscount,
      minSubtotal: Math.max(0, Number(payload.minSubtotal || 0)),
      autoApply: Boolean(payload.autoApply),
      activeDays: cleanDays,
      active: Boolean(payload.active),
    };

    if (this.state.mode === 'local') {
      const promos = [...this.state.promos];
      if (isEdit) {
        const idx = promos.findIndex((p) => p.id === payload.id);
        promos[idx] = {
          ...promos[idx],
          ...normalized,
          id: promos[idx].id,
          ownerId,
          updatedAt: now,
        };
      } else {
        promos.unshift({
          ...normalized,
          id,
          ownerId,
          createdAt: now,
          updatedAt: now,
        });
      }
      writeLS(LS_KEYS.promos, promos);
      this.state = { ...this.state, promos };
      this.emit();
      return;
    }

    try {
      const ref = doc(db, 'promos', id);
      if (isEdit) {
        await updateDoc(ref, {
          ...normalized,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId,
          ...normalized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `promos/${id}`);
    }
  }

  public async togglePromoActive(promoId: string, active: boolean): Promise<void> {
    if (this.state.mode === 'local') {
      const now = new Date().toISOString();
      const promos = this.state.promos.map((p) =>
        p.id === promoId ? { ...p, active, updatedAt: now } : p
      );
      writeLS(LS_KEYS.promos, promos);
      this.state = { ...this.state, promos };
      this.emit();
      return;
    }

    try {
      await updateDoc(doc(db, 'promos', sanitizeId(promoId)), {
        active,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `promos/${promoId}`);
    }
  }

  public async deletePromo(promoId: string): Promise<void> {
    if (this.state.mode === 'local') {
      const promos = this.state.promos.filter((p) => p.id !== promoId);
      writeLS(LS_KEYS.promos, promos);
      this.state = { ...this.state, promos };
      this.emit();
      return;
    }

    try {
      await deleteDoc(doc(db, 'promos', sanitizeId(promoId)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `promos/${promoId}`);
    }
  }

  // ==================== SUPPLIERS & STOCK PURCHASES ====================

  public async saveSupplier(
    payload: Omit<Supplier, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<void> {
    const user = this.state.currentUser;
    const ownerId = this.state.mode === 'firebase' && user ? user.uid : DEFAULT_OWNER_ID;
    const now = new Date().toISOString();
    const id = payload.id ? sanitizeId(payload.id) : makeId('sup');
    const isEdit = Boolean(payload.id && this.state.suppliers.some((s) => s.id === payload.id));

    const normalized = {
      name: payload.name.trim().slice(0, 120),
      contactPerson: payload.contactPerson.trim().slice(0, 100),
      phone: payload.phone.trim().slice(0, 40),
      address: payload.address.trim().slice(0, 240),
      category: payload.category.trim().slice(0, 80) || 'Umum',
      notes: payload.notes.trim().slice(0, 300),
      active: Boolean(payload.active),
    };

    if (this.state.mode === 'local') {
      const suppliers = [...this.state.suppliers];
      if (isEdit) {
        const idx = suppliers.findIndex((s) => s.id === payload.id);
        suppliers[idx] = {
          ...suppliers[idx],
          ...normalized,
          id: suppliers[idx].id,
          ownerId,
          updatedAt: now,
        };
      } else {
        suppliers.unshift({
          ...normalized,
          id,
          ownerId,
          createdAt: now,
          updatedAt: now,
        });
      }
      writeLS(LS_KEYS.suppliers, suppliers);
      this.state = { ...this.state, suppliers };
      this.emit();
      return;
    }

    try {
      const ref = doc(db, 'suppliers', id);
      if (isEdit) {
        await updateDoc(ref, {
          ...normalized,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId,
          ...normalized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `suppliers/${id}`);
    }
  }

  public async deleteSupplier(supplierId: string): Promise<void> {
    if (this.state.mode === 'local') {
      const suppliers = this.state.suppliers.filter((s) => s.id !== supplierId);
      writeLS(LS_KEYS.suppliers, suppliers);
      this.state = { ...this.state, suppliers };
      this.emit();
      return;
    }

    try {
      await deleteDoc(doc(db, 'suppliers', sanitizeId(supplierId)));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `suppliers/${supplierId}`);
    }
  }

  public async recordStockPurchase(params: {
    supplierId: string;
    productId: string;
    invoiceNo: string;
    qty: number;
    unitCost: number;
    paymentStatus: StockPaymentStatus;
    purchasedAt: string;
    notes: string;
    updateCostPrice: boolean;
  }): Promise<void> {
    const user = this.state.currentUser;
    const ownerId = this.state.mode === 'firebase' && user ? user.uid : DEFAULT_OWNER_ID;
    const supplier = this.state.suppliers.find((s) => s.id === params.supplierId);
    const product = this.state.products.find((p) => p.id === params.productId);
    if (!supplier) throw new Error('Data supplier tidak ditemukan.');
    if (!product) throw new Error('Data produk tidak ditemukan.');

    const qty = Math.max(1, Math.round(Number(params.qty || 1)));
    const unitCost = Math.max(0, Number(params.unitCost || 0));
    const totalCost = qty * unitCost;
    const now = new Date().toISOString();
    const id = makeId('po');
    const invoiceNo =
      params.invoiceNo.trim().slice(0, 40) ||
      `PO-${new Date().getFullYear()}-${String(this.state.stockPurchases.length + 45).padStart(3, '0')}`;

    const newPurchase: StockPurchase = {
      id,
      ownerId,
      invoiceNo,
      supplierId: supplier.id,
      supplierName: supplier.name.slice(0, 120),
      productId: product.id,
      productName: product.name.slice(0, 120),
      qty,
      unit: (product.unit || 'Pcs').slice(0, 30),
      unitCost,
      totalCost,
      paymentStatus: params.paymentStatus,
      notes: params.notes.trim().slice(0, 300),
      purchasedAt: (params.purchasedAt || now).slice(0, 40),
      createdAt: now,
      updatedAt: now,
    };

    if (this.state.mode === 'local') {
      const stockPurchases = [newPurchase, ...this.state.stockPurchases];
      writeLS(LS_KEYS.stockPurchases, stockPurchases);

      const updatedProducts = this.state.products.map((p) => {
        if (p.id !== product.id) return p;
        return {
          ...p,
          stock: p.businessUnit === 'toserba' ? p.stock + qty : p.stock,
          costPrice: params.updateCostPrice ? unitCost : p.costPrice,
          updatedAt: now,
        };
      });
      writeLS(LS_KEYS.products, updatedProducts);

      this.state = { ...this.state, stockPurchases, products: updatedProducts };
      this.emit();
      return;
    }

    try {
      const batch = writeBatch(db);
      const poRef = doc(db, 'stock_purchases', id);
      batch.set(poRef, {
        ownerId,
        invoiceNo: newPurchase.invoiceNo,
        supplierId: sanitizeId(supplier.id),
        supplierName: newPurchase.supplierName,
        productId: sanitizeId(product.id),
        productName: newPurchase.productName,
        qty: newPurchase.qty,
        unit: newPurchase.unit,
        unitCost: newPurchase.unitCost,
        totalCost: newPurchase.totalCost,
        paymentStatus: newPurchase.paymentStatus,
        notes: newPurchase.notes,
        purchasedAt: newPurchase.purchasedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const prodRef = doc(db, 'products', sanitizeId(product.id));
      batch.update(prodRef, {
        ...(product.businessUnit === 'toserba' ? { stock: product.stock + qty } : {}),
        ...(params.updateCostPrice ? { costPrice: unitCost } : {}),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stock_purchases/${id}`);
    }
  }

  public async updateStockPurchaseStatus(
    purchaseId: string,
    paymentStatus: StockPaymentStatus
  ): Promise<void> {
    if (this.state.mode === 'local') {
      const now = new Date().toISOString();
      const stockPurchases = this.state.stockPurchases.map((po) =>
        po.id === purchaseId ? { ...po, paymentStatus, updatedAt: now } : po
      );
      writeLS(LS_KEYS.stockPurchases, stockPurchases);
      this.state = { ...this.state, stockPurchases };
      this.emit();
      return;
    }

    try {
      await updateDoc(doc(db, 'stock_purchases', sanitizeId(purchaseId)), {
        paymentStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stock_purchases/${purchaseId}`);
    }
  }

  public resetDemoData(): void {
    writeLS(LS_KEYS.users, INITIAL_USERS);
    writeLS(LS_KEYS.products, INITIAL_PRODUCTS);
    writeLS(LS_KEYS.shifts, INITIAL_SHIFTS);
    writeLS(LS_KEYS.transactions, INITIAL_TRANSACTIONS);
    writeLS(LS_KEYS.kitchenOrders, INITIAL_KITCHEN_ORDERS);
    writeLS(LS_KEYS.settings, INITIAL_SETTINGS);
    writeLS(LS_KEYS.promos, INITIAL_PROMOS);
    writeLS(LS_KEYS.suppliers, INITIAL_SUPPLIERS);
    writeLS(LS_KEYS.stockPurchases, INITIAL_STOCK_PURCHASES);
    this.reloadLocalState();
    this.emit();
  }
}

export const dataService = new PosDataService();
