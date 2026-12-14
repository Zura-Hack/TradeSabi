'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AuthEvent, Customer, Db, ExpenseInput, ID, Line, PaymentInput, Product, SaleInput,
  Settings, Supplier, Transaction, VoiceItem,
} from './types';
import { buildSeed } from './seed';
import { activeRepo, supabaseRepo, remoteSync } from './services';
import { todayISO, uid } from './format';

type Toast = { id: string; text: string; kind: 'ok' | 'error' };
type Patch = Partial<Omit<Db, 'version' | 'transactions'>>;

export interface Actions {
  addSale(input: SaleInput): string;
  addExpense(input: ExpenseInput): string;
  addPayment(input: PaymentInput): string;
  updateTransaction(id: ID, patch: Partial<Transaction>): void;
  deleteTransaction(id: ID): void;
  saveProduct(p: Omit<Product, 'id'> & { id?: ID }): ID;
  deleteProduct(id: ID): void;
  adjustStock(id: ID, delta: number, reason: string): void;
  saveCustomer(c: Omit<Customer, 'id' | 'createdAt'> & { id?: ID; createdAt?: string }): ID;
  deleteCustomer(id: ID): void;
  saveSupplier(s: Omit<Supplier, 'id'> & { id?: ID }): ID;
  deleteSupplier(id: ID): void;
  confirmVoice(id: ID): void;
  rejectVoice(id: ID): void;
  addVoiceItem(v: Omit<VoiceItem, 'id' | 'at' | 'status'>): ID;
  readNotification(id: ID): void;
  readAllNotifications(): void;
  clearNotifications(): void;
  updateSettings(patch: Partial<Settings>): void;
  updateBusiness(patch: Partial<Db['business']>): void;
  updateUser(patch: Partial<Db['user']>): void;
  recordAuthEvent(event: Omit<AuthEvent, 'id' | 'at'> & { at?: string }): ID;
  signOut(): void;
  patchDb(patch: Patch): void;
  resetDemo(): void;
  toast(text: string, kind?: 'ok' | 'error'): void;
}

const Ctx = createContext<{ db: Db; actions: Actions; toasts: Toast[]; hydrated: boolean } | null>(null);

export function DbProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<Db>(() => buildSeed());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    let alive = true;
    activeRepo.ready().then(saved => {
      if (!alive) return;
      if (saved) setDb(saved);
      setHydrated(true);
      loaded.current = true;
    });
    const stop = remoteSync ? supabaseRepo.watch(next => { if (next) setDb(next); }) : () => {};
    return () => { alive = false; stop(); };
  }, []);

  useEffect(() => {
    if (loaded.current) activeRepo.save(db);
  }, [db]);

  const toast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = uid('T');
    setToasts(t => [...t, { id, text, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3800);
  }, []);

  const actions = useMemo<Actions>(() => {
    const pushNote = (db: Db, type: Db['notifications'][number]['type'], title: string, body: string) => ({
      ...db,
      notifications: [{ id: uid('NT'), type, title, body, at: todayISO(), read: false }, ...db.notifications].slice(0, 50),
    });

    return {
      addSale(input) {
        const id = uid('TS');
        const sale: Transaction = {
          id, kind: 'sale', date: input.date, lines: input.lines, amount: input.amount,
          method: input.method, customerId: input.customerId, notes: input.notes, createdAt: todayISO(),
        };
        setDb(prev => {
          let next: Db = { ...prev, transactions: [sale, ...prev.transactions] };
          if (input.paidNow > 0) {
            next.transactions = [{
              id: `${id}-P`, kind: 'payment', date: input.date, lines: [], amount: input.paidNow,
              method: input.method === 'credit' ? 'cash' : input.method, saleId: id,
              customerId: input.customerId, createdAt: todayISO(),
            }, ...next.transactions];
          }
          next = {
            ...next,
            products: prev.products.map(p => {
              const line = input.lines.find(l => l.productId === p.id);
              return line ? { ...p, stock: p.stock - line.qty } : p;
            }),
          };
          const low = next.products.find(p => input.lines.some(l => l.productId === p.id) && p.stock <= p.lowStockAt);
          if (low) next = pushNote(next, 'stock', `Low stock: ${low.name}`, `${low.stock} ${low.unit}(s) left — reorder soon.`);
          return next;
        });
        return id;
      },

      addExpense(input) {
        const id = uid('EX');
        setDb(prev => ({
          ...prev,
          transactions: [{
            id, kind: 'expense', date: input.date, lines: [], amount: input.amount, method: input.method,
            categoryId: input.categoryId, supplierId: input.supplierId, notes: input.description,
            createdAt: todayISO(),
          }, ...prev.transactions],
        }));
        return id;
      },

      addPayment(input) {
        const id = uid('PM');
        setDb(prev => {
          const sale = prev.transactions.find(t => t.id === input.saleId);
          return {
            ...pushNote(prev, 'payment', 'Payment received', `${sale?.customerId ? prev.customers.find(c => c.id === sale.customerId)?.name : 'A customer'} paid the balance on ${input.saleId}.`),
            transactions: [{
              id, kind: 'payment', date: input.date, lines: [], amount: input.amount,
              method: input.method, saleId: input.saleId, customerId: sale?.customerId,
              notes: input.notes, createdAt: todayISO(),
            }, ...prev.transactions],
          };
        });
        return id;
      },

      updateTransaction(id, patch) {
        setDb(prev => ({ ...prev, transactions: prev.transactions.map(t => (t.id === id ? { ...t, ...patch } : t)) }));
      },

      deleteTransaction(id) {
        setDb(prev => ({
          ...prev,
          transactions: prev.transactions.filter(t => t.id !== id && t.saleId !== id),
        }));
      },

      saveProduct(p) {
        const id = p.id ?? uid('PRD');
        setDb(prev => {
          const exists = prev.products.some(x => x.id === id);
          const product: Product = {
            id, name: p.name, categoryId: p.categoryId, costPrice: p.costPrice,
            price: p.price, stock: p.stock, lowStockAt: p.lowStockAt, unit: p.unit,
          };
          return {
            ...prev,
            products: exists ? prev.products.map(x => (x.id === id ? product : x)) : [product, ...prev.products],
          };
        });
        return id;
      },

      deleteProduct(id) {
        setDb(prev => ({ ...prev, products: prev.products.filter(p => p.id !== id) }));
      },

      adjustStock(id, delta, reason) {
        setDb(prev => {
          const product = prev.products.find(p => p.id === id);
          if (!product || product.stock + delta < 0) return prev;
          return {
            ...prev,
            products: prev.products.map(p => (p.id === id ? { ...p, stock: p.stock + delta } : p)),
            stockMoves: [{ id: uid('SM'), productId: id, delta, reason, at: todayISO() }, ...prev.stockMoves],
          };
        });
      },

      saveCustomer(c) {
        const id = c.id ?? uid('CUS');
        setDb(prev => {
          const exists = prev.customers.some(x => x.id === id);
          const customer: Customer = { id, name: c.name, phone: c.phone, notes: c.notes, createdAt: c.createdAt ?? todayISO() };
          return { ...prev, customers: exists ? prev.customers.map(x => (x.id === id ? customer : x)) : [customer, ...prev.customers] };
        });
        return id;
      },

      deleteCustomer(id) {
        setDb(prev => ({ ...prev, customers: prev.customers.filter(c => c.id !== id) }));
      },

      saveSupplier(s) {
        const id = s.id ?? uid('SUP');
        setDb(prev => {
          const exists = prev.suppliers.some(x => x.id === id);
          const supplier: Supplier = { id, name: s.name, phone: s.phone, notes: s.notes };
          return { ...prev, suppliers: exists ? prev.suppliers.map(x => (x.id === id ? supplier : x)) : [supplier, ...prev.suppliers] };
        });
        return id;
      },

      deleteSupplier(id) {
        setDb(prev => ({ ...prev, suppliers: prev.suppliers.filter(s => s.id !== id) }));
      },

      confirmVoice(id) {
        setDb(prev => {
          const item = prev.voiceItems.find(v => v.id === id);
          if (!item) return prev;
          const e = item.extracted;
          let next: Db = {
            ...prev,
            voiceItems: prev.voiceItems.map(v => (v.id === id ? { ...v, status: 'confirmed' } : v)),
          };
          if (e.kind === 'sale') {
            const amount = e.qty * e.unitPrice;
            const saleId = uid('TS');
            const customer = prev.customers.find(c => c.name.toLowerCase() === (e.customerName ?? '').toLowerCase());
            const lines: Line[] = [{ productId: e.productId, description: e.description, qty: e.qty, unitPrice: e.unitPrice }];
            next = {
              ...next,
              transactions: [
                {
                  id: saleId, kind: 'sale', date: item.at, lines, amount, method: 'credit',
                  customerId: customer?.id, notes: 'Added from voice note', createdAt: todayISO(),
                },
                ...(e.amountPaid > 0 ? [{
                  id: `${saleId}-P`, kind: 'payment' as const, date: item.at, lines: [], amount: e.amountPaid,
                  method: 'cash' as const, saleId, customerId: customer?.id, createdAt: todayISO(),
                }] : []),
                ...next.transactions,
              ],
              products: next.products.map(p => (p.id === e.productId ? { ...p, stock: p.stock - e.qty } : p)),
            };
          } else {
            next = {
              ...next,
              transactions: [{
                id: uid('EX'), kind: 'expense', date: item.at, lines: [], amount: e.qty * e.unitPrice,
                method: 'cash', categoryId: 'stock', notes: `Voice: ${e.description}`, createdAt: todayISO(),
              }, ...next.transactions],
              products: next.products.map(p => (p.id === e.productId ? { ...p, stock: p.stock + e.qty } : p)),
            };
          }
          return next;
        });
      },

      rejectVoice(id) {
        setDb(prev => ({ ...prev, voiceItems: prev.voiceItems.map(v => (v.id === id ? { ...v, status: 'rejected' } : v)) }));
      },

      addVoiceItem(v) {
        const id = uid('VX');
        setDb(prev => ({
          ...prev,
          voiceItems: [{ ...v, id, at: todayISO(), status: 'awaiting' }, ...prev.voiceItems],
          notifications: [{ id: uid('NT'), type: 'voice', title: 'Voice note needs review', body: 'A new voice note was transcribed.', at: todayISO(), read: false }, ...prev.notifications],
        }));
        return id;
      },

      readNotification(id) {
        setDb(prev => ({ ...prev, notifications: prev.notifications.map(n => (n.id === id ? { ...n, read: true } : n)) }));
      },

      readAllNotifications() {
        setDb(prev => ({ ...prev, notifications: prev.notifications.map(n => ({ ...n, read: true })) }));
      },

      clearNotifications() {
        setDb(prev => ({ ...prev, notifications: [] }));
      },

      updateSettings(patch) {
        setDb(prev => ({ ...prev, settings: { ...prev.settings, ...patch } }));
      },

      updateBusiness(patch) {
        setDb(prev => ({ ...prev, business: { ...prev.business, ...patch } }));
      },

      updateUser(patch) {
        setDb(prev => ({ ...prev, user: { ...prev.user, ...patch } }));
      },

      recordAuthEvent(event) {
        const id = uid('AU');
        const at = event.at ?? todayISO();
        setDb(prev => {
          const logged: AuthEvent = { ...event, id, at };
          let next: Db = { ...prev, authEvents: [logged, ...prev.authEvents].slice(0, 500) };

          // Keep the user record in step with the log so the two never disagree.
          if (logged.kind === 'login' && logged.success) {
            next = {
              ...next,
              user: {
                ...next.user,
                email: logged.email || next.user.email,
                lastLoginAt: at,
                loginCount: next.user.loginCount + 1,
              },
            };
          }
          if (logged.kind === 'signup' && logged.success) {
            next = { ...next, user: { ...next.user, email: logged.email, createdAt: at } };
          }
          return next;
        });
        return id;
      },

      signOut() {
        if (remoteSync) void import('./supabase').then(m => m.supabase().auth.signOut());
        setDb(prev => {
          const event: AuthEvent = {
            id: uid('AU'), kind: 'logout', email: prev.user.email, userId: prev.user.id,
            method: 'session', success: true, at: todayISO(), source: 'shell',
          };
          return { ...prev, authEvents: [event, ...prev.authEvents].slice(0, 500) };
        });
      },

      patchDb(patch) {
        setDb(prev => ({ ...prev, ...patch }));
      },

      resetDemo() {
        setDb(activeRepo.reset());
      },

      toast,
    };
  }, [toast]);

  const value = useMemo(() => ({ db, actions, toasts, hydrated }), [db, actions, toasts, hydrated]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDb() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useDb must be used inside DbProvider');
  return ctx;
}
