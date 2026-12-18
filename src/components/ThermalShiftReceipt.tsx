import React from 'react';
import { Shift, StoreSettings, Transaction } from '../types/pos';
import { formatRupiah, formatTanggalJam } from '../utils/format';

interface ThermalShiftReceiptProps {
  shift: Shift;
  settings: StoreSettings;
  transactions: Transaction[];
  paperWidth: '58mm' | '80mm';
  actualCashOverride?: number;
  notesOverride?: string;
  isDraft?: boolean;
}

export const ThermalShiftReceipt: React.FC<ThermalShiftReceiptProps> = ({
  shift,
  settings,
  transactions,
  paperWidth,
  actualCashOverride,
  notesOverride,
  isDraft = false,
}) => {
  const shiftTx = transactions.filter((t) => t.shiftId === shift.id);
  const completedTx = shiftTx.filter((t) => t.status === 'completed');
  const voidedTx = shiftTx.filter((t) => t.status === 'voided');

  const qrisTotal = completedTx
    .filter((t) => t.paymentMethod === 'qris')
    .reduce((sum, t) => sum + t.total, 0);
  const transferTotal = completedTx
    .filter((t) => t.paymentMethod === 'transfer')
    .reduce((sum, t) => sum + t.total, 0);
  const totalDiscount = completedTx.reduce((sum, t) => sum + t.discount, 0);
  const totalOmzet = shift.cashSales + shift.nonCashSales;

  const actualCash =
    actualCashOverride !== undefined ? actualCashOverride : shift.actualCash ?? shift.expectedCash;
  const variance =
    actualCashOverride !== undefined
      ? actualCashOverride - shift.expectedCash
      : shift.variance ?? actualCash - shift.expectedCash;
  const notes = notesOverride !== undefined ? notesOverride : shift.notes;

  return (
    <div
      id="thermal-shift-print"
      className={`bg-white text-slate-900 p-5 border border-slate-200 shadow-xs font-mono-tabular text-xs leading-relaxed ${
        paperWidth === '58mm' ? 'w-[270px]' : 'w-[340px]'
      }`}
    >
      <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
        <p className="font-bold text-sm uppercase tracking-tight">{settings.storeName}</p>
        {settings.storeAddress && (
          <p className="text-[11px] text-slate-600">{settings.storeAddress}</p>
        )}
        {settings.storePhone && (
          <p className="text-[11px] text-slate-600">Telp: {settings.storePhone}</p>
        )}
        <p className="font-bold text-xs uppercase mt-2 pt-2 border-t border-dashed border-slate-300">
          {isDraft ? 'PRATINJAU REKAP SHIFT (X-REPORT)' : 'STRUK TUTUP SHIFT (Z-REPORT)'}
        </p>
      </div>

      <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
        <div className="flex justify-between gap-2">
          <span>Kasir</span>
          <span className="font-semibold text-right">{shift.cashierName}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Buka Shift</span>
          <span className="text-right">{formatTanggalJam(shift.openedAt)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Tutup Shift</span>
          <span className="text-right">
            {shift.closedAt ? formatTanggalJam(shift.closedAt) : formatTanggalJam(new Date().toISOString())}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Transaksi</span>
          <span className="text-right">
            {completedTx.length} Sukses{voidedTx.length > 0 ? ` · ${voidedTx.length} Void` : ''}
          </span>
        </div>
      </div>

      <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
        <p className="font-bold uppercase text-[10px] text-slate-600 mb-1">
          Ringkasan Penjualan
        </p>
        <div className="flex justify-between">
          <span>Penjualan Tunai</span>
          <span>{formatRupiah(shift.cashSales)}</span>
        </div>
        <div className="flex justify-between">
          <span>QRIS</span>
          <span>{formatRupiah(qrisTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Transfer Bank</span>
          <span>{formatRupiah(transferTotal)}</span>
        </div>
        {totalDiscount > 0 && (
          <div className="flex justify-between text-slate-600">
            <span>Total Diskon Diberikan</span>
            <span>{formatRupiah(totalDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-xs pt-1 border-t border-dotted border-slate-300">
          <span>TOTAL OMZET SHIFT</span>
          <span>{formatRupiah(totalOmzet)}</span>
        </div>
      </div>

      <div className="space-y-1 text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
        <p className="font-bold uppercase text-[10px] text-slate-600 mb-1">
          Rekonsiliasi Laci Kasir
        </p>
        <div className="flex justify-between">
          <span>Modal Awal Laci</span>
          <span>{formatRupiah(shift.openingCash)}</span>
        </div>
        <div className="flex justify-between">
          <span>(+) Penjualan Tunai</span>
          <span>{formatRupiah(shift.cashSales)}</span>
        </div>
        <div className="flex justify-between font-semibold pt-1 border-t border-dotted border-slate-300">
          <span>Kas Seharusnya</span>
          <span>{formatRupiah(shift.expectedCash)}</span>
        </div>
        <div className="flex justify-between font-semibold">
          <span>Uang Fisik Aktual</span>
          <span>{formatRupiah(actualCash)}</span>
        </div>
        <div className="flex justify-between font-bold text-xs pt-1 border-t border-dotted border-slate-300">
          <span>SELISIH KAS</span>
          <span
            className={
              variance === 0
                ? 'text-emerald-700'
                : variance > 0
                ? 'text-teal-700'
                : 'text-rose-600'
            }
          >
            {variance === 0
              ? 'Rp0 (PAS)'
              : `${variance > 0 ? '+' : ''}${formatRupiah(variance)}`}
          </span>
        </div>
      </div>

      {notes && (
        <div className="text-[11px] border-b border-dashed border-slate-300 pb-3 mb-3">
          <span className="font-semibold block">Catatan Shift:</span>
          <span className="text-slate-700">{notes}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 pt-3 pb-2 text-center text-[10px] text-slate-600">
        <div>
          <p className="mb-8">Kasir Bertugas</p>
          <p className="border-t border-slate-400 pt-1 font-medium text-slate-800">
            {shift.cashierName}
          </p>
        </div>
        <div>
          <p className="mb-8">Pemilik / Admin</p>
          <p className="border-t border-slate-400 pt-1 font-medium text-slate-800">
            ( ................... )
          </p>
        </div>
      </div>

      <p className="text-center text-[10px] text-slate-400 mt-2">
        Dicetak {formatTanggalJam(new Date().toISOString())}
      </p>
    </div>
  );
};
