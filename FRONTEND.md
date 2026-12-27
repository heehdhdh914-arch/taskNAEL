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
