import React, { useEffect, useMemo, useState } from 'react';
import {
  ChefHat,
  Clock,
  FileBarChart,
  LayoutDashboard,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventorySection, InventoryView } from './components/InventoryView';
import { KitchenView } from './components/KitchenView';
import { LoginView } from './components/LoginView';
import { PosView } from './components/PosView';
import { ReceiptModal } from './components/ReceiptModal';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { CloseShiftModal, OpenShiftModal } from './components/ShiftModal';
import { ShiftView } from './components/ShiftView';
import { UsersView } from './components/UsersView';
import { dataService, DataSnapshot } from './services/dataService';
import { Transaction } from './types/pos';
import { formatRupiah } from './utils/format';

type NavId =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'kitchen'
  | 'reports'
  | 'shifts'
  | 'users'
  | 'settings';

interface NavItem {
  id: NavId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ADMIN_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'pos', label: 'Kasir (POS)', icon: ShoppingCart },
  { id: 'inventory', label: 'Inventaris', icon: Package },
  { id: 'kitchen', label: 'Monitor Dapur', icon: ChefHat },
  { id: 'reports', label: 'Laporan Keuangan', icon: FileBarChart },
  { id: 'shifts', label: 'Manajemen Shift', icon: Clock },
  { id: 'users', label: 'Manajemen User', icon: Users },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

const KASIR_NAV: NavItem[] = [
  { id: 'pos', label: 'Kasir (POS)', icon: ShoppingCart },
  { id: 'shifts', label: 'Manajemen Shift', icon: Clock },
  { id: 'reports', label: 'Riwayat Hari Ini', icon: FileBarChart },
];

function AppShell() {
  const [snapshot, setSnapshot] = useState<DataSnapshot>(() =>
    dataService.getSnapshot()
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeNav, setActiveNav] = useState<NavId>('dashboard');
  const [inventorySection, setInventorySection] = useState<InventorySection>('catalog');
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [closeShiftModal, setCloseShiftModal] = useState(false);
  const [receiptTx, setReceiptTx] = useState<Transaction | null>(null);

  const handleNavigate = (tab: string) => {
    if (tab === 'inventory:suppliers') {
      setInventorySection('suppliers');
      setActiveNav('inventory');
      return;
    }
    if (tab === 'inventory:purchases') {
      setInventorySection('purchases');
      setActiveNav('inventory');
      return;
    }
    setActiveNav(tab as NavId);
  };

  useEffect(() => {
    return dataService.subscribe(setSnapshot);
  }, []);

  const currentUser = snapshot.currentUser;

  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'kasir') {
      setActiveNav('pos');
    } else if (currentUser.role === 'admin') {
      setActiveNav('dashboard');
    }
  }, [currentUser?.uid, currentUser?.role]);

  const activeShift = useMemo(
    () => snapshot.shifts.find((s) => s.status === 'open') || null,
    [snapshot.shifts]
  );

  const activeKitchenCount = useMemo(
    () => snapshot.kitchenOrders.filter((o) => o.status !== 'selesai').length,
    [snapshot.kitchenOrders]
  );

  if (!currentUser) {
    return <LoginView firebaseConnected={snapshot.firebaseConnected} />;
  }

  // Kitchen Role -> Full-screen Kitchen Display System directly
  if (currentUser.role === 'dapur') {
    return (
      <KitchenView
        orders={snapshot.kitchenOrders}
        fullScreen
        userName={currentUser.name}
        onLogout={() => void dataService.logout()}
      />
    );
  }

  const navItems = currentUser.role === 'admin' ? ADMIN_NAV : KASIR_NAV;
  const currentNavMeta = navItems.find((n) => n.id === activeNav) || navItems[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex text-slate-900">
      {/* Collapsible Widescreen Left Sidebar */}
      <aside
        className={`bg-white border-r border-slate-200 flex flex-col justify-between transition-all duration-200 shrink-0 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-[248px]'
        }`}
      >
        <div>
          {/* Brand Header */}
          <div className="h-16 px-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            {!sidebarCollapsed && (
              <div className="w-[172px] h-12 rounded-xl bg-white overflow-hidden flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/Logo_Teras_Niaga_467b9151.jpg"
                  alt="TerasNiaga — Satu Kasir untuk Rak & Dapur Anda."
                  className="w-full h-full object-cover object-center scale-[1.36]"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={sidebarCollapsed ? 'Lebarkan sidebar' : 'Ciutkan sidebar'}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer mx-auto"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          </div>

          {/* Role Navigation Links */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={sidebarCollapsed ? item.label : undefined}
                  onClick={() => setActiveNav(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-800 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  } ${sidebarCollapsed ? 'justify-center' : ''}`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-emerald-600' : 'text-slate-500'
                    }`}
                  />
                  {!sidebarCollapsed && (
                    <span className="truncate flex-1 text-left">{item.label}</span>
                  )}
                  {!sidebarCollapsed && item.id === 'kitchen' && activeKitchenCount > 0 && (
                    <span className="text-xs font-mono-tabular font-bold text-amber-700">
                      {activeKitchenCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-200 space-y-2">
          {!sidebarCollapsed && (
            <div className="px-3 py-2 bg-slate-50 rounded-xl border border-slate-200">
              <p className="text-xs font-bold text-slate-900 truncate">
                {currentUser.name}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {currentUser.role === 'admin' ? 'Admin / Pemilik' : 'Kasir'} ·{' '}
                {snapshot.mode === 'firebase' ? 'Cloud' : 'Lokal'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => void dataService.logout()}
            title="Keluar"
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Keluar Akun</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
          <h1 className="text-lg font-bold text-slate-900 whitespace-nowrap shrink-0">
            {currentNavMeta.label}
          </h1>

          <div className="hidden md:flex items-center gap-6 text-xs text-slate-600">
            <span className="truncate">{snapshot.settings.storeName}</span>
            <span aria-hidden="true">·</span>
            {activeShift ? (
              <span className="whitespace-nowrap font-medium text-emerald-700 font-mono-tabular">
                Shift Aktif: {formatRupiah(activeShift.expectedCash)}
              </span>
            ) : (
              <span className="whitespace-nowrap font-medium text-amber-700">
                Shift Belum Dibuka
              </span>
            )}
          </div>

          <div className="shrink-0">
            {activeNav !== 'pos' ? (
              <button
                type="button"
                onClick={() => setActiveNav('pos')}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka Layar Kasir
              </button>
            ) : activeShift ? (
              <button
                type="button"
                onClick={() => setCloseShiftModal(true)}
                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tutup Shift
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOpenShiftModal(true)}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Buka Shift
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-6 overflow-y-auto">
          {activeNav === 'dashboard' && currentUser.role === 'admin' && (
            <DashboardView
              transactions={snapshot.transactions}
              products={snapshot.products}
              onNavigate={handleNavigate}
            />
          )}

          {activeNav === 'pos' && (
            <PosView
              currentUser={currentUser}
              products={snapshot.products}
              promos={snapshot.promos}
              activeShift={activeShift}
              settings={snapshot.settings}
              onOpenShiftClick={() => setOpenShiftModal(true)}
              onCloseShiftClick={() => setCloseShiftModal(true)}
              onTransactionComplete={(tx) => setReceiptTx(tx)}
            />
          )}

          {activeNav === 'inventory' && currentUser.role === 'admin' && (
            <InventoryView
              products={snapshot.products}
              suppliers={snapshot.suppliers}
              stockPurchases={snapshot.stockPurchases}
              activeSection={inventorySection}
              onSectionChange={setInventorySection}
            />
          )}

          {activeNav === 'kitchen' && currentUser.role === 'admin' && (
            <KitchenView orders={snapshot.kitchenOrders} />
          )}

          {activeNav === 'reports' && (
            <ReportsView
              currentUser={currentUser}
              transactions={snapshot.transactions}
              shifts={snapshot.shifts}
              settings={snapshot.settings}
              onPreviewReceipt={(tx) => setReceiptTx(tx)}
            />
          )}

          {activeNav === 'shifts' && (
            <ShiftView
              shifts={snapshot.shifts}
              activeShift={activeShift}
              settings={snapshot.settings}
              transactions={snapshot.transactions}
              onOpenShiftClick={() => setOpenShiftModal(true)}
              onCloseShiftClick={() => setCloseShiftModal(true)}
            />
          )}

          {activeNav === 'users' && currentUser.role === 'admin' && (
            <UsersView users={snapshot.users} currentUser={currentUser} />
          )}

          {activeNav === 'settings' && currentUser.role === 'admin' && (
            <SettingsView
              settings={snapshot.settings}
              mode={snapshot.mode}
              promos={snapshot.promos}
              products={snapshot.products}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {openShiftModal && (
        <OpenShiftModal
          defaultCashierName={currentUser.name}
          onClose={() => setOpenShiftModal(false)}
        />
      )}

      {closeShiftModal && activeShift && (
        <CloseShiftModal
          shift={activeShift}
          settings={snapshot.settings}
          transactions={snapshot.transactions}
          onClose={() => setCloseShiftModal(false)}
        />
      )}

      <ReceiptModal
        transaction={receiptTx}
        settings={snapshot.settings}
        onClose={() => setReceiptTx(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
