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

/**
 * A person using a workspace. Keep the identifying fields on the user and the
 * activity in `authEvents` — that split lets reports join "who" to "what
 * happened" without scanning free text.
 */
export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  phone?: string;
  location?: string;
  timezone: string; // IANA name, e.g. Africa/Lagos
  createdAt: string;
  lastLoginAt?: string;
  loginCount: number;
}

export type AuthEventKind =
  | 'signup'
  | 'login'
  | 'failed_login'
  | 'logout'
  | 'password_forgot'
  | 'password_reset';

export type AuthMethod = 'password' | 'demo' | 'session' | 'supabase';

export type DeviceKind = 'mobile' | 'tablet' | 'desktop';

/**
 * Append-only auth log. Every sign in, failed attempt, sign up and sign out is
 * one row. Never mutate an event after it is written, so the same rows can be
 * replayed into sessions, funnels, cohorts and audit trails.
 */
export interface AuthEvent {
  id: string;
  kind: AuthEventKind;
  email: string;
  userId?: string;
  method: AuthMethod;
  success: boolean;
  at: string; // ISO timestamp
  device?: DeviceKind;
  source?: string; // screen that raised the event, e.g. 'login_page'
  reason?: string; // why a failure happened, e.g. 'invalid_password'
}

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
  authEvents: AuthEvent[];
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
