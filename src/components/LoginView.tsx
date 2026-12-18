import React, { useState } from 'react';
import {
  ChefHat,
  Cloud,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
} from 'lucide-react';
import { dataService } from '../services/dataService';
import { UserRole } from '../types/pos';

interface LoginViewProps {
  firebaseConnected: boolean;
}

const DEMO_ACCOUNTS: {
  role: UserRole;
  title: string;
  name: string;
  email: string;
  accessSummary: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    role: 'admin',
    title: 'Admin / Pemilik',
    name: 'Budi Santoso',
    email: 'admin@kasirniaga.id',
    accessSummary: 'Akses penuh Dashboard, Kasir, Inventaris, Dapur, Laporan Laba, Shift & Pengguna',
    icon: ShieldCheck,
  },
  {
    role: 'kasir',
    title: 'Kasir Operasional',
    name: 'Siti Rahmawati',
    email: 'kasir@kasirniaga.id',
    accessSummary: 'Layar Kasir (POS), Buka/Tutup Shift Laci Kas, dan Riwayat Transaksi Hari Ini',
    icon: ShoppingBag,
  },
  {
    role: 'dapur',
    title: 'Staf Dapur (KDS)',
    name: 'Chef Hendra Wijaya',
    email: 'dapur@kasirniaga.id',
    accessSummary: 'Langsung menuju Monitor Pesanan Dapur layar penuh secara real-time',
    icon: ChefHat,
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ firebaseConnected }) => {
  const [email, setEmail] = useState('admin@kasirniaga.id');
  const [password, setPassword] = useState('password123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDemoLogin = (role: UserRole) => {
    setError('');
    dataService.loginWithDemoRole(role);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await dataService.loginWithEmailPassword(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await dataService.loginWithGoogle();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Login Google dibatalkan atau belum diaktifkan.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F9F8F4] grid grid-cols-1 lg:grid-cols-12 items-stretch">
      {/* Left Side of Cover: Top Logo + Proportional Login Panel */}
      <div className="lg:col-span-6 xl:col-span-5 relative bg-[#F9F8F4] lg:border-r lg:border-[#E2DAC7] flex flex-col justify-between px-5 sm:px-8 lg:px-9 xl:px-12 py-5 lg:py-6">
        {/* Subtle inset hairline frame matching cover aesthetic */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute inset-4 rounded-xl border border-[#E5DEC9]/80"
        />

        <div className="relative z-10 w-full max-w-[464px] mx-auto flex-1 flex flex-col justify-between gap-4">
          {/* Top Brand Lockup (shifted cleanly to the top) */}
          <header className="pt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="w-[216px] h-[64px] overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/Logo_Teras_Niaga_467b9151.jpg"
                alt="TerasNiaga — Satu Kasir untuk Rak & Dapur Anda."
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center scale-[1.36] mix-blend-multiply"
              />
            </div>
            <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
              POS Toserba &amp; Rumah Makan
            </span>
          </header>

          {/* Mobile & Tablet Cover Photo Preview (< 1024px) */}
          <div className="lg:hidden relative h-44 sm:h-56 w-full rounded-2xl overflow-hidden border border-[#E2DAC7] bg-[#EAE2D3]">
            <img
              src="/assets/aistudio/Cover_Teras_Niaga_453d0249.jpg"
              alt="Suasana kasir toko serba ada dan rumah makan menggunakan TerasNiaga POS"
              referrerPolicy="no-referrer"
              className="absolute top-0 right-0 h-full w-[200%] max-w-none object-cover object-right"
            />
          </div>

          {/* Login Menu Card neatly proportioned on the left cover side */}
          <div className="w-full bg-white border border-slate-200/90 rounded-2xl shadow-sm p-5 sm:p-6">
            <div className="mb-3.5">
              <h1
                className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Masuk ke Sistem Kasir
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih akun demo cepat atau masuk dengan email &amp; Google Firestore
              </p>
            </div>

            {error && (
              <div className="mb-3.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs leading-relaxed">
                {error}
              </div>
            )}

            {/* Quick Demo Role Accounts */}
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => handleDemoLogin(acc.role)}
                    className="w-full text-left px-3.5 py-2.5 bg-slate-50/80 hover:bg-emerald-50/70 border border-slate-200 hover:border-emerald-500 rounded-xl transition-all duration-150 flex items-center gap-3 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <div className="w-9 h-9 rounded-lg bg-emerald-100/80 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 text-sm truncate">
                          {acc.title}
                        </span>
                        <span className="text-xs font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0">
                          Masuk Cepat &rarr;
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {acc.name} · {acc.accessSummary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="my-3.5 flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                atau masuk dengan akun
              </span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            {/* Email & Password Login Form */}
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-[11px] font-semibold text-slate-700 mb-1"
                  >
                    Alamat Email
                  </label>
                  <div className="relative">
                    <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@kasirniaga.id"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] font-semibold text-slate-700 mb-1"
                  >
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Kata sandi"
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                    />
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <KeyRound className="w-3 h-3 shrink-0" />
                <span>
                  Kata sandi demo:{' '}
                  <span className="font-mono-tabular text-slate-600">password123</span>
                </span>
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{loading ? 'Memproses...' : 'Masuk Email'}</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                  className="w-full py-2.5 px-3.5 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-300 text-slate-800 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>Masuk Google</span>
                </button>
              </div>
            </form>
          </div>

          {/* Clean unboxed footer metadata */}
          <footer className="pb-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Data Pratinjau Siap Pakai</span>
            <span aria-hidden="true">·</span>
            <span>
              {firebaseConnected ? 'Cloud Firebase Terhubung' : 'Mode Offline Lokal'}
            </span>
          </footer>
        </div>
      </div>

      {/* Right Side of Cover: Completely Unobstructed Cover Photography */}
      <div className="hidden lg:block lg:col-span-6 xl:col-span-7 relative min-h-screen overflow-hidden bg-[#EAE2D3]">
        <img
          src="/assets/aistudio/Cover_Teras_Niaga_453d0249.jpg"
          alt="Cover TerasNiaga — Kasir Toserba & Rumah Makan di meja pelayanan"
          referrerPolicy="no-referrer"
          className="absolute top-0 right-0 h-full w-[200%] max-w-none object-cover object-right select-none pointer-events-none"
        />
      </div>
    </div>
  );
};
