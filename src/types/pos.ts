export type UserRole = 'admin' | 'kasir' | 'dapur';

export type BusinessUnit = 'toserba' | 'rumah_makan';

export type OrderType = 'retail' | 'dine_in' | 'take_away';

export type PaymentMethod = 'tunai' | 'qris' | 'transfer';

export type KitchenOrderStatus = 'baru' | 'dimasak' | 'siap' | 'selesai';

export type DataSourceMode = 'local' | 'firebase';

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  password?: string;
  createdAt: string;
  updatedAt: string;
}

export type MenuVariantType = 'ukuran' | 'level_rasa';

export interface MenuVariant {
  id: string;
  type: MenuVariantType;
  name: string;
  priceDelta: number;
}

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  businessUnit: BusinessUnit;
  category: string;
  sku: string;
  barcode: string;
  costPrice: number;
  sellPrice: number;
  stock: number;
  minStock: number;
  unit: string;
  isAvailable: boolean;
  variants?: MenuVariant[];
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  qty: number;
  note: string;
  selectedVariants?: {
    ukuran?: MenuVariant;
    levelRasa?: MenuVariant;
  };
  variantLabel?: string;
  unitPrice: number;
}

export interface Shift {
  id: string;
  ownerId: string;
  cashierId: string;
  cashierName: string;
  status: 'open' | 'closed';
  openingCash: number;
  cashSales: number;
  nonCashSales: number;
  expectedCash: number;
  actualCash?: number;
  variance?: number;
  notes?: string;
  openedAt: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionItem {
  id: string;
  ownerId: string;
  transactionId: string;
  productId: string;
  name: string;
  businessUnit: BusinessUnit;
  qty: number;
  unitPrice: number;
  costPrice: number;
  note?: string;
}

export interface Transaction {
  id: string;
  ownerId: string;
  receiptNo: string;
  shiftId: string;
  cashierId: string;
  cashierName: string;
  orderType: OrderType;
  tableNumber?: string;
  itemsSummary: string;
  itemsCount: number;
  items: TransactionItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  changeAmount: number;
  status: 'completed' | 'voided';
  voidReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface KitchenOrderItem {
  id: string;
  ownerId: string;
  orderId: string;
  productName: string;
  qty: number;
  note?: string;
}

export interface KitchenOrder {
  id: string;
  ownerId: string;
  transactionId: string;
  receiptNo: string;
  orderType: 'dine_in' | 'take_away';
  tableNumber?: string;
  cashierName: string;
  status: KitchenOrderStatus;
  itemsSummary: string;
  items: KitchenOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StoreSettings {
  ownerId: string;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  taxEnabled: boolean;
  taxRate: number;
  serviceChargeRate: number;
  receiptFooter: string;
  printerWidth: '58mm' | '80mm';
  updatedAt: string;
}

export type PromoType = 'weekly' | 'member' | 'general';
export type PromoTargetScope = 'all' | 'category' | 'product';
export type PromoDiscountType = 'percent' | 'fixed';

export interface PromoRule {
  id: string;
  ownerId: string;
  name: string;
  promoType: PromoType;
  targetScope: PromoTargetScope;
  targetValue: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minSubtotal: number;
  autoApply: boolean;
  activeDays: number[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  ownerId: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  category: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StockPaymentStatus = 'lunas' | 'tempo';

export interface StockPurchase {
  id: string;
  ownerId: string;
  invoiceNo: string;
  supplierId: string;
  supplierName: string;
  productId: string;
  productName: string;
  qty: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  paymentStatus: StockPaymentStatus;
  notes: string;
  purchasedAt: string;
  createdAt: string;
  updatedAt: string;
}

