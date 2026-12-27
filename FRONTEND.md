# Frontend entegrasyonu

Mevcut API adresini ve oturum yönetimini koru. API proxy kullanılıyorsa aşağıdaki yolları, sorgu parametrelerini, Authorization başlığını ve hata durum kodlarını ilet. Kullanıcıya özel yanıtları önbelleğe alma.

## Google ile giriş ve üyelik

Giriş ve kayıt ekranlarına Google Identity Services ile “Google ile devam et” düğmesi ekle. Web Client ID değerini frontend ortam ayarından oku.

```env
NEXT_PUBLIC_GOOGLE_CLIENT_ID=15290664549-k7a51a6cf7aqos5r6h2vhijanqvv3i6i.apps.googleusercontent.com
```

1. Google callback içindeki credential değerini JSON olarak POST /auth/google adresine gönder. Gövde `{"credential":"<Google ID token>"}` olmalı.
2. İlk girişte hesap oluşur. POST /auth/google ve POST /auth/login aynı biçimde `{token,user:{id,name,email,role}}` döner. Sonraki isteklerde API'nin verdiği token ile `Authorization: Bearer <token>` kullan.
3. Sayfa açıldığında oturum varsa GET /auth/me ile `{user}` al. Rol user veya admin olabilir. 401 durumunda geçersiz oturumu temizle.
4. Google girişinde 409 gelirse “Bu e-posta zaten kayıtlı. Mevcut giriş yöntemini kullan.” mesajını göster. 401 için Google girişini yeniden denet, 503 için şifreyle giriş seçeneğini sun.

## Rezervasyon yönetimi

Yalnızca admin rolünde yönetim bağlantısı göster. Frontend /admin sayfasına tarih filtresi, sayfalama ve salt okunur tablo ekle. API'ye GET /admin?page=1&limit=25 isteği gönder. Tarih seçilirse &date=2026-12-28 ekle. 403 gelirse erişim engellendi ekranı göster.

```json
{
  "timezone": "UTC",
  "page": 1,
  "limit": 25,
  "total": 1,
  "bookings": [{
    "id": "booking-id",
    "date": "2026-12-28",
    "hour": 18,
    "startAt": "2026-12-28T18:00:00.000Z",
    "createdAt": "2026-12-27T11:30:00.000Z",
    "user": {"id":"user-id","name":"Örnek Kullanıcı","email":"user@example.org"}
  }]
}
```

Tabloda ad, e-posta, saha başlangıcı (startAt) ve işlemin yapıldığı tarih ve saat (createdAt) yer alsın. user null ise “Kullanıcı bulunamadı” göster. Saat dilimini açıkça yaz. Tarih filtresi ve hour UTC kullanıyor. Türkiye saati gösterilecekse ISO değerlerini Europe/Istanbul ile dönüştür ve gün değişimini hesaba kat. İptal edilen kayıtlar listede yer almaz.

GET /slots yanıtında mine durumundaki saatlerin bookingId alanını DELETE /bookings/:id için kullan. Yönetici şifresini veya Google client secret değerini frontend koduna ekleme.

## Hesap ayarları

Mevcut tasarımı koruyarak /settings ekranını, profil menüsünü, ve rezervasyonlarım sayfasını ekle. API proxy PATCH ve DELETE gövdelerini iletsin. 204 yanıtlarında JSON okumaya çalışma. Bu bölümdeki tüm isteklerde Bearer token gönder.

- GET /auth/me ile dönen user nesnesinde provider ("password" veya "google"), avatarUrl (string veya null), id, name, email ve role var.
- PATCH /auth/me için {"name":"Ali Yılmaz","avatarUrl":"https://example.org/avatar.jpg"} alanlarından değişenleri gönder. Ad 2–80 karakter. Fotoğraf bağlantısını kaldırmak için null gönder. Yanıttaki user ile profil menüsünü de güncelle. Harici görseli referrerPolicy="no-referrer" ile göster.
- POST /auth/change-password için {"currentPassword":"...","newPassword":"..."} gönder. Yeni şifre en az 8 karakter, en fazla 72 UTF-8 bayt. İkinci kez yazdırıp eşleşmeyi kontrol et.
- E-posta adresini tüm hesaplarda salt okunur göster. Google hesaplarında şifre değiştirmeyi gizle. Google ile giriş seçeneğini koru.
- POST /auth/logout-all ile tüm cihazlardan çık. Normal çıkışta sadece yerel oturumu temizle.
- DELETE /auth/me öncesi kalıcı silme onayı iste. Şifreli hesap için {"currentPassword":"..."}, Google için aynı hesapla son 5 dakikada alınmış {"credential":"..."} gönder. Admin için silme seçeneğini gizle. 409 gelirse yaklaşan veya devam eden rezervasyonları göster. Bunlar otomatik iptal edilmez.
- Şifre değişikliği, tüm cihazlardan çıkış ve silme başarılı olunca (204) oturumu temizle ve giriş ekranına yönlendir. 401 oturum geçersiz, 403 doğrulama veya yetki hatası, 409 aktif rezervasyon demek.
- GET /bookings/me?status=all&page=1&limit=20 ile rezervasyonları listele. status için all, upcoming veya past kullan. Yanıt {page,limit,total,timezone,bookings:[{id,date,hour,startAt,createdAt}]}. Saatleri Europe/Istanbul ile göster. Başlamasına en az iki saat kalan rezervasyonlarda DELETE /bookings/:id kullan. İptal edilen kayıtlar listeden silinir.
