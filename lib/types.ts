export type ID = string;
export type TxKind = 'sale' | 'expense' | 'payment' | 'refund';
export type PayMethod = 'cash' | 'transfer' | 'pos' | 'credit';

export interface Line {
  productId?: string;
  description: string;
  qty: number;
  unitPrice: number; // integer naira
}

export interface Transaction {
  id: string;
  kind: TxKind;
  date: string; // ISO
  lines: Line[];
  amount: number; // integer naira, total
  method: PayMethod;
  customerId?: string;
  supplierId?: string;
  saleId?: string; // for payments/refunds
  categoryId?: string; // for expenses
  notes?: string;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  categoryId: string;
  costPrice: number;
  price: number;
  stock: number;
  lowStockAt: number;
  unit: string;
}

export interface StockMove {
  id: string;
  productId: string;
  delta: number;
  reason: string;
  at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  notes?: string;
}

export interface Category { id: string; name: string; }

export interface VoiceItem {
  id: string;
  at: string;
  durationSec: number;
  transcript: string;
  confidence: number;
  status: 'awaiting' | 'confirmed' | 'rejected';
  extracted: {
    kind: 'sale' | 'expense';
    description: string;
    qty: number;
    unitPrice: number;
    customerName?: string;
    amountPaid: number;
    productId?: string;
  };
}

export interface Notification {
  id: string;
  type: 'stock' | 'debt' | 'payment' | 'voice' | 'system';
  title: string;
  body: string;
  at: string;
  read: boolean;
}

export interface Business {
  name: string;
  type: string;
  phone: string;
  address: string;
  currency: string;
  logo?: string;
}

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  language: 'en' | 'pcm' | 'yo' | 'ha' | 'ig';
  dateFormat: 'dmy' | 'mdy' | 'iso';
  currencyFormat: 'symbol' | 'code';
  notify: { lowStock: boolean; debts: boolean; voice: boolean; payments: boolean };
}

export interface User { name: string; email: string; role: string; }

export interface Db {
  version: number;
  user: User;
  business: Business;
  settings: Settings;
  categories: Category[];
  expenseCategories: Category[];
  customers: Customer[];
  suppliers: Supplier[];
  products: Product[];
  transactions: Transaction[];
  stockMoves: StockMove[];
  voiceItems: VoiceItem[];
  notifications: Notification[];
  onboarded: boolean;
}

export interface SaleInput {
  customerId?: string;
  lines: Line[];
  amount: number;
  paidNow: number;
  method: PayMethod;
  date: string;
  notes?: string;
}

export interface ExpenseInput {
  categoryId: string;
  supplierId?: string;
  description: string;
  amount: number;
  method: PayMethod;
  date: string;
  notes?: string;
}

export interface PaymentInput {
  saleId: string;
  amount: number;
  method: PayMethod;
  date: string;
  notes?: string;
}
