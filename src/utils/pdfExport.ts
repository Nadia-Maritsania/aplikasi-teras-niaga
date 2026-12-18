import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Shift, StoreSettings, Transaction } from '../types/pos';
import { formatRupiah, formatTanggalJam } from './format';

interface PdfCommonMeta {
  settings: StoreSettings;
  printedBy: string;
}

function addDocumentHeader(
  doc: jsPDF,
  title: string,
  subtitleLines: string[],
  meta: PdfCommonMeta
): number {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(meta.settings.storeName || 'KasirNiaga POS', 14, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const addressLine = [
    meta.settings.storeAddress,
    meta.settings.storePhone ? `Telp: ${meta.settings.storePhone}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  if (addressLine) {
    doc.text(addressLine, 14, 21.5);
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(14, 24.5, pageWidth - 14, 24.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(5, 150, 105);
  doc.text(title, 14, 31.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  let cursorY = 36.5;
  for (const line of subtitleLines) {
    doc.text(line, 14, cursorY);
    cursorY += 4.5;
  }

  return cursorY + 1.5;
}

function addPageFooters(doc: jsPDF, printedBy: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const printedAt = formatTanggalJam(new Date().toISOString());

  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Dicetak oleh ${printedBy} pada ${printedAt}`, 14, pageHeight - 8);
    doc.text(
      `Halaman ${i} dari ${pageCount}`,
      pageWidth - 14,
      pageHeight - 8,
      { align: 'right' }
    );
  }
}

export function exportFinancialReportPDF(params: {
  transactions: Transaction[];
  settings: StoreSettings;
  printedBy: string;
  isAdmin: boolean;
  periodLabel: string;
  shiftLabel: string;
}): void {
  const { transactions, settings, printedBy, isAdmin, periodLabel, shiftLabel } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const startY = addDocumentHeader(
    doc,
    'LAPORAN KEUANGAN & RINCIAN TRANSAKSI',
    [
      `Periode: ${periodLabel}   |   Shift: ${shiftLabel}`,
      `Jumlah Data: ${transactions.length} transaksi tercatat`,
    ],
    { settings, printedBy }
  );

  const completed = transactions.filter((t) => t.status === 'completed');
  const voided = transactions.filter((t) => t.status === 'voided');

  const grossSubtotal = completed.reduce((s, t) => s + t.subtotal, 0);
  const totalDiscount = completed.reduce((s, t) => s + t.discount, 0);
  const totalTax = completed.reduce((s, t) => s + t.taxAmount, 0);
  const netRevenue = completed.reduce((s, t) => s + t.total, 0);

  const cashTotal = completed
    .filter((t) => t.paymentMethod === 'tunai')
    .reduce((s, t) => s + t.total, 0);
  const qrisTotal = completed
    .filter((t) => t.paymentMethod === 'qris')
    .reduce((s, t) => s + t.total, 0);
  const transferTotal = completed
    .filter((t) => t.paymentMethod === 'transfer')
    .reduce((s, t) => s + t.total, 0);

  let toserbaGross = 0;
  let rmGross = 0;
  let totalCost = 0;
  for (const tx of completed) {
    for (const item of tx.items) {
      const lineSales = item.unitPrice * item.qty;
      totalCost += item.costPrice * item.qty;
      if (item.businessUnit === 'toserba') {
        toserbaGross += lineSales;
      } else {
        rmGross += lineSales;
      }
    }
  }
  const estimatedGrossProfit = Math.max(0, netRevenue - totalTax - totalCost);

  const summaryRows: [string, string, string, string][] = [
    [
      'Transaksi Sukses',
      `${completed.length} Struk`,
      'Pembayaran Tunai',
      formatRupiah(cashTotal),
    ],
    [
      'Transaksi Dibatalkan (Void)',
      `${voided.length} Struk`,
      'Pembayaran QRIS',
      formatRupiah(qrisTotal),
    ],
    [
      'Subtotal Penjualan Kotor',
      formatRupiah(grossSubtotal),
      'Transfer Bank',
      formatRupiah(transferTotal),
    ],
    [
      'Total Diskon & Promo',
      `-${formatRupiah(totalDiscount)}`,
      'Unit Toserba (Bruto)',
      formatRupiah(toserbaGross),
    ],
    [
      'Pajak & Biaya Layanan',
      formatRupiah(totalTax),
      'Unit Rumah Makan (Bruto)',
      formatRupiah(rmGross),
    ],
    [
      'TOTAL OMZET BERSIH',
      formatRupiah(netRevenue),
      isAdmin ? 'Estimasi Laba Kotor' : 'Ringkasan Laporan',
      isAdmin ? formatRupiah(estimatedGrossProfit) : 'Akses Kasir',
    ],
  ];

  autoTable(doc, {
    startY,
    head: [['Ringkasan Pendapatan', 'Nilai', 'Metode & Unit Usaha', 'Nilai']],
    body: summaryRows,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.4,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 52 },
      1: { halign: 'right', fontStyle: 'bold', cellWidth: 38 },
      2: { cellWidth: 54 },
      3: { halign: 'right', fontStyle: 'bold', cellWidth: 38 },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.index === summaryRows.length - 1) {
        hookData.cell.styles.fillColor = [236, 253, 245];
        hookData.cell.styles.textColor = [6, 95, 70];
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const lastTableY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ??
    startY + 45;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Daftar Rincian Transaksi', 14, lastTableY + 8);

  const txRows = transactions.map((tx) => [
    tx.receiptNo,
    formatTanggalJam(tx.createdAt),
    tx.cashierName,
    tx.orderType === 'dine_in'
      ? `Dine-in${tx.tableNumber ? ` (${tx.tableNumber})` : ''}`
      : tx.orderType === 'take_away'
      ? 'Bungkus'
      : 'Toserba',
    tx.itemsSummary || '-',
    tx.paymentMethod.toUpperCase(),
    formatRupiah(tx.total),
    tx.status === 'completed' ? 'Selesai' : 'Void',
  ]);

  autoTable(doc, {
    startY: lastTableY + 11,
    head: [['No. Struk', 'Waktu', 'Kasir', 'Tipe', 'Item', 'Bayar', 'Total', 'Status']],
    body:
      txRows.length > 0
        ? txRows
        : [['-', '-', '-', '-', 'Tidak ada data transaksi pada filter ini', '-', '-', '-']],
    theme: 'striped',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 23 },
      1: { cellWidth: 25 },
      2: { cellWidth: 22 },
      3: { cellWidth: 18 },
      4: { cellWidth: 44 },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 14, halign: 'center' },
    },
  });

  addPageFooters(doc, printedBy);

  const dateTag = new Date().toISOString().slice(0, 10);
  doc.save(`laporan-keuangan-kasirniaga-${dateTag}.pdf`);
}

export function exportShiftRecapPDF(params: {
  shifts: Shift[];
  transactions: Transaction[];
  settings: StoreSettings;
  printedBy: string;
  selectedShiftId: string;
}): void {
  const { shifts, transactions, settings, printedBy, selectedShiftId } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  const targetShifts =
    selectedShiftId && selectedShiftId !== 'all'
      ? shifts.filter((s) => s.id === selectedShiftId)
      : shifts;

  const filterLabel =
    selectedShiftId && selectedShiftId !== 'all' && targetShifts[0]
      ? `${targetShifts[0].cashierName} (${formatTanggalJam(targetShifts[0].openedAt)})`
      : `Semua Shift (${targetShifts.length} sesi)`;

  const startY = addDocumentHeader(
    doc,
    'LAPORAN REKAPITULASI SHIFT KASIR',
    [
      `Cakupan Shift: ${filterLabel}`,
      `Total Sesi Tercatat: ${targetShifts.length} shift`,
    ],
    { settings, printedBy }
  );

  const totalOpening = targetShifts.reduce((s, sh) => s + sh.openingCash, 0);
  const totalCashSales = targetShifts.reduce((s, sh) => s + sh.cashSales, 0);
  const totalNonCash = targetShifts.reduce((s, sh) => s + sh.nonCashSales, 0);
  const totalExpected = targetShifts.reduce((s, sh) => s + sh.expectedCash, 0);
  const totalActual = targetShifts.reduce(
    (s, sh) => s + (sh.actualCash ?? sh.expectedCash),
    0
  );
  const totalVariance = targetShifts.reduce((s, sh) => s + (sh.variance ?? 0), 0);

  autoTable(doc, {
    startY,
    head: [
      [
        'Total Modal Awal',
        'Penjualan Tunai',
        'Penjualan Non-Tunai',
        'Total Kas Sistem',
        'Total Kas Fisik / Est.',
        'Akumulasi Selisih',
      ],
    ],
    body: [
      [
        formatRupiah(totalOpening),
        formatRupiah(totalCashSales),
        formatRupiah(totalNonCash),
        formatRupiah(totalExpected),
        formatRupiah(totalActual),
        totalVariance === 0
          ? 'Rp0 (Pas)'
          : `${totalVariance > 0 ? '+' : ''}${formatRupiah(totalVariance)}`,
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      halign: 'right',
      fontStyle: 'bold',
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      halign: 'right',
    },
  });

  const lastTableY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ??
    startY + 25;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Rincian Sesi Buka & Tutup Shift Kasir', 14, lastTableY + 8);

  const shiftRows = targetShifts.map((sh) => {
    const shiftTxCount = transactions.filter(
      (t) => t.shiftId === sh.id && t.status === 'completed'
    ).length;
    const varianceStr =
      sh.variance === undefined
        ? '-'
        : sh.variance === 0
        ? 'Pas (Rp0)'
        : `${sh.variance > 0 ? '+' : ''}${formatRupiah(sh.variance)}`;

    return [
      sh.cashierName,
      sh.status === 'open' ? 'Aktif' : 'Tutup',
      formatTanggalJam(sh.openedAt),
      sh.closedAt ? formatTanggalJam(sh.closedAt) : '-',
      `${shiftTxCount} tx`,
      formatRupiah(sh.openingCash),
      formatRupiah(sh.cashSales),
      formatRupiah(sh.nonCashSales),
      formatRupiah(sh.expectedCash),
      sh.actualCash !== undefined ? formatRupiah(sh.actualCash) : '-',
      varianceStr,
      sh.notes || '-',
    ];
  });

  autoTable(doc, {
    startY: lastTableY + 11,
    head: [
      [
        'Kasir',
        'Status',
        'Jam Buka',
        'Jam Tutup',
        'Transaksi',
        'Modal Awal',
        'Tunai',
        'Non-Tunai',
        'Kas Sistem',
        'Kas Aktual',
        'Selisih',
        'Catatan',
      ],
    ],
    body:
      shiftRows.length > 0
        ? shiftRows
        : [['-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', 'Belum ada data shift']],
    theme: 'striped',
    styles: {
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 13, halign: 'center' },
      2: { cellWidth: 25 },
      3: { cellWidth: 25 },
      4: { cellWidth: 14, halign: 'center' },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 22, halign: 'right' },
      8: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
      9: { cellWidth: 22, halign: 'right' },
      10: { cellWidth: 20, halign: 'right' },
      11: { cellWidth: 36 },
    },
  });

  addPageFooters(doc, printedBy);

  const dateTag = new Date().toISOString().slice(0, 10);
  doc.save(`rekap-shift-kasirniaga-${dateTag}.pdf`);
}
