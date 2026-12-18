# Spesifikasi Keamanan Firestore POS Terpadu (Phase 0 TDD)

## 1. Invarian Data
1. Semua dokumen bisnis (`shifts`, `products`, `transactions`, `kitchen_orders`, `settings`) wajib memiliki `ownerId` yang valid (`^[a-zA-Z0-9_\-]+$`) dan sesuai dengan `request.auth.uid` saat pembuatan (atau admin terverifikasi).
2. Pengguna tidak boleh menetapkan atau mengubah peran (`role`) mereka sendiri menjadi `admin` pada `/users/{userId}` saat registrasi atau pembaruan profil.
3. Subkoleksi `/transactions/{transactionId}/items/{itemId}` dan `/kitchen_orders/{orderId}/items/{itemId}` wajib memverifikasi keberadaan dokumen induk melalui `get()` / `exists()` (Master Gate).
4. Semua dokumen yang memiliki status terminal (`shifts` -> `closed`, `transactions` -> `voided`, `kitchen_orders` -> `selesai`) dikunci terhadap modifikasi lanjutan kecuali oleh admin.
5. Semua field timestamp (`createdAt`, `updatedAt`) wajib divalidasi terhadap `request.time`.
6. Data PII pada `/users/{userId}` hanya dapat dibaca oleh pemilik (`isOwner`) atau `isAdmin()`.

## 2. The "Dirty Dozen" Payloads (Harus Menghasilkan PERMISSION_DENIED)
1. **Unauthenticated Read**: `get(/products/p1)` tanpa `request.auth`.
2. **Self-Privilege Escalation**: `create(/users/u2)` dengan `{ uid: "u2", role: "admin" }` oleh pengguna biasa.
3. **Role Tampering on Update**: `update(/users/u2)` mencoba mengubah field `role` dari `kasir` ke `admin`.
4. **Shadow Field Injection**: `create(/products/p_shadow)` menyertakan field liar `isDiscountBypassed: true`.
5. **OwnerId Spoofing**: `create(/products/p_spoof)` oleh `u1` dengan `ownerId: "u2"`.
6. **ID Poisoning**: `create(/products/invalid!id*with*1kb*garbage...)` melanggar `^[a-zA-Z0-9_\-]+$`.
7. **Orphan Subcollection Write**: `create(/transactions/tx_missing/items/i1)` saat `/transactions/tx_missing` belum ada.
8. **Blanket List Query Scraping**: `list(/transactions)` oleh `u2` tanpa filter `where('ownerId', '==', 'u2')`.
9. **Terminal State Mutation**: `update(/shifts/sh_closed)` saat `status == 'closed'` oleh non-admin.
10. **Client Timestamp Forgery**: `create(/shifts/sh1)` dengan `createdAt` string palsu bukan `request.time`.
11. **PII Leak**: `get(/users/u1)` oleh pengguna lain `u2` yang bukan admin.
12. **Unverified Email Bypass**: Akses tulis oleh akun dengan `email_verified == false`.
