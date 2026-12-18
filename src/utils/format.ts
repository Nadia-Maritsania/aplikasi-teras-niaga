import { Transaction } from '../types/pos';

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount || 0);
  const abs = Math.abs(rounded);
  const formatted = abs.toLocaleString('id-ID');
  return rounded < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatTanggal(iso: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTanggalJam(iso: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatJam(iso: string): string {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getElapsedMinutes(iso: string, nowMs: number = Date.now()): number {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 0;
  return Math.max(0, Math.floor((nowMs - date.getTime()) / 60000));
}

export function isSameDay(isoA: string, dateB: Date = new Date()): boolean {
  const a = new Date(isoA);
  if (Number.isNaN(a.getTime())) return false;
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

export function exportTransactionsToCSV(transactions: Transaction[], filename = 'laporan-transaksi-kasirniaga.csv') {
  const headers = [
    'No. Struk',
    'Tanggal & Jam',
    'Kasir',
    'Tipe Pesanan',
    'Meja',
    'Metode Bayar',
    'Ringkasan Item',
    'Subtotal (Rp)',
    'Diskon (Rp)',
    'Pajak/Layanan (Rp)',
    'Total (Rp)',
    'Status',
    'Alasan Void',
  ];

  const rows = transactions.map((tx) => [
    tx.receiptNo,
    formatTanggalJam(tx.createdAt),
    tx.cashierName,
    tx.orderType === 'dine_in' ? 'Makan di Tempat' : tx.orderType === 'take_away' ? 'Bungkus' : 'Toserba',
    tx.tableNumber || '-',
    tx.paymentMethod.toUpperCase(),
    tx.itemsSummary.replace(/"/g, '""'),
    tx.subtotal,
    tx.discount,
    tx.taxAmount,
    tx.total,
    tx.status === 'completed' ? 'Selesai' : 'Void',
    tx.voidReason || '-',
  ]);

  const csvContent =
    '\uFEFF' +
    [
      headers.join(','),
      ...rows.map((row) =>
        row
          .map((cell) => {
            const s = String(cell);
            return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s}"` : s;
          })
          .join(',')
      ),
    ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
