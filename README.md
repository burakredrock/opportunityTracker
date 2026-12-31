# Contract Hunter · yerel deneme
Python 3.11+ ile proje dizininde `python3 -m venv .venv`, `source .venv/bin/activate`, `python -m pip install -r requirements.txt`, `python app.py` çalıştırıp http://127.0.0.1:8741 adresini açın. Açılışta Find a Tender API üzerinden son 24 saat çekilir. Üç yerel kayıt yalnızca örnek düğmesiyle açılır. Anahtarsız da ham verileri inceleyebilir ve son 24 saati çekebilirsiniz. Ücretli analiz için proje kökündeki .env dosyasında OPENAI_API_KEY=sk-... tanımlayın. Terminaldeki OPENAI_API_KEY yalnızca .env içinde anahtar yoksa kullanılır. Varsayılan model gpt-4.1-mini, OPENAI_MODEL ile değişir. Anahtarı kodunuza yazmayın.

Önce tek bir kaydı analiz edin. Toplu buton seçime giren her bildirim için bir ücretli çağrı yapar. Tekil kart veya kayıt doğrulama hatası sonraki bildirimi engellemez. Bağlantı, yetkilendirme veya kota hatasında durur. Sayfayı açık bırakın. Sorgu son 24 saatte güncellenen ve aynı aralıkta yayınlanan UK6/7 bildirimlerini UTC ile alır. Aynı bildirim ID'si tekilleşir. Aynı sürecin UK6 ve UK7 bildirimleri ayrı kalır. Çoklu firma ve paket bağlantılarını elle teyit edin. İlan ekleri ve önceki bildirimler otomatik araştırılmaz. OpenAI'ye ilgili ihale alanları ve aynı sürece ait son üç kayıtlı not gönderilir. Veriyi ve notları kişisel bilgi açısından inceleyin. Paylaşılan ortam için tasarlanmamıştır.

Kabul ve ret sayaçları bildirim bazlıdır. Tek kabul birden çok kart üretebilir. Ret içinde teyit gerekenler ayrıca işaretlenir. Tümü, bekleyen ve başarısız kayıtları da gösterir. Geçmiş ekranı tüm analizleri tarih aralığı (UTC analiz tarihi), fırsat sektörü ve iş bölgesine göre filtreler; sonuçlar 25 kayıtlık sayfalarda gösterilir. SQLite verisi data/history.db içindedir. Notu kaydedip tekrar analiz edin. Yeni sürüm eski kararı silmez. Değişiklikler sadece yeni çağrılara yansır. Notlar genel politikayı otomatik değiştirmez.

## Birlikte nasıl geliştireceğiz?
- ai/skills/analysis.md iş modelini, decision.md kabul ve ret ilkelerini anlatır. Önce hangi kuralın neden değiştiğini kaydedin.
- ai/annual.json sıralaması 12 Aralık 2025 – 11 Aralık 2026 tarihli eski taramaya dayanır. 12.526 sürecin 3.901 adayında sektör başına süreç sayısı processes, küçük harfe çevrilmiş başlık ve idare adı çiftlerinin sayısı groups. Bu gösterge ayrı güzergâhları da birleştirebilir. İlk on grup örnek seçimi içindir. Eski tarama eksik adaylar içeriyor. Sonradan yalnız elenenler üzerinde yapılan 830 kayıtlık farklı sınıflandırma eklenmedi.
- ai/examples altında sektör başına 5 gerçek ilan başlığına dayanan olası satış, 3 kurgusal yanlış öneri, 2 kurgusal kontrol sorusu var. Hipotezler satın alma teyidi değildir. Kaynak adresi https://www.find-tender.service.gov.uk/Notice/ ardından notice kodu. Kısa mod her dosyadan ilk hipotez, ilk ret ve ilk soruyu seçer. Tam mod tümünü kullanır. Aynı notice örneklerden çıkarılır. Dosya sırasını koruyun.
- ai/context.py girdiyi kurar, ai/output.json modelin yanıt şemasıdır. Her değişiklikten sonra python3 test.py çalıştırın. Bu test model kalitesini ölçmez. Gerçek değerlendirmede örnek havuzundan ayrı tutulan data/FTS-3.json kayıtlarını eski ve yeni talimatlarla karşılaştırın. Hedef şirket, alıntı, dış alım dayanağı ve kaçırılan ihtiyaçları denetleyin. Bu üç kayıt istatistiksel başarı ölçümü için yetersizdir.

Kaynak Find a Tender, Birleşik Krallık kamu sektörü bilgileri. Open Government Licence v3.0 https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/

## v0.2 • Kontrollü deneyler
1. Açılışta verilerin yüklenmesini bekleyin veya Son 24 saati çek düğmesiyle yenileyin. Varsayılan seçim en yeni 10 bekleyen kayıttır. 20, 50, 100, tümü veya özel adet seçilebilir. İşlem öncesi ücretli çağrı adedini onaylayın. Seçim tüm listeden yapılır, açık sekmeden bağımsızdır. Elle seçimde yalnızca işaretli kayıtlar kullanılır. Daha önce çalıştırılanlar için “Sadece bekleyenler” seçimini kaldırın.
2. Rastgele seçim aynı kaydı iki kere seçmez. Çeşitlendirme mevcut ilk CPV kodunun ilk iki hanesine göre gruplardan sırayla örnek alır. Eksik CPV ayrı gruptur. Bu, ihale konusuna göre çeşitlilik sağlar. Tedarikçinin satış sektörü analiz sonrasında belirlenir.
3. İlk çalışmadan sonra sayfayı yenileyerek yeni talimat dosyalarını yükleyin. A çalışmasını seçin. Model, kısa/tam mod veya talimat sürümünü değiştirip “A’yı tekrarla”ya basın. A'nın kayıtları, tarihleri ve önceki notları korunur. Yarıda kalan grubu tekrarlamak da başlangıçtaki tüm seçimi işler. Yeni bir notun etkisini denemek için tekil yeniden analizi kullanın. Aynı ayarlarla dahi model çıktıları değişebilir.
4. A ve B karşılaştırması ortak bildirimleri yan yana gösterir. Eski sürümle kaydedilen analizler geçmişte kalır, geriye dönük ücret çıkarılmaz. SQLite dosyasını güncelleme öncesi yedekleyebilirsiniz.
5. Çağrı süresi istek ve yanıt doğrulamasını içerir. Toplam süre bu sürelerin toplamıdır. Ücret, Responses API kullanımından hesaplanan standart metin tahminidir. Fiyat bilgisi eksik çağrılar sayılır, toplamda yalnız bilinen maliyet yer alır. Kart başına maliyet retler dahil tüm çalışmanın maliyetini kart sayısına böler. API reddi ve doğrulama hataları ticari ret sayılmaz.
6. ai/prices.json içinde model başına bir milyon token için USD cinsinden sırasıyla normal girdi, önbellekli girdi, çıktı fiyatı vardır. Önbellekteki tokenlar çift sayılmaz. Fiyatlar çalışma başında kaydedilir. Güncellemeler için https://developers.openai.com/api/docs/pricing adresini kontrol edin. Bu hesap özel indirimler, vergiler veya ek hizmetleri içermez. Ek model tanımlamak için Responses API ve JSON şemasını destekleyen bir modelin anahtarını ve fiyatlarını ekleyin.

Testler için önce `python -m pip install -r requirements-dev.txt`, ardından `python test.py` kullanın. Testler MongoDB yazımlarını yerel mongomock ile taklit eder ve Atlas’a bağlanmaz. İsteğe bağlı tarayıcı testi için Playwright ile Chromium kurulu olmalı. `python3 browser_test.py` geçici bir veritabanı ve simüle edilmiş yanıtlarla çalışır. Test sırasında uygulamanın kendi sunucusunu kapatın.

## v0.4 • Sektörler ve satış tutarı
Kabul edilen her kart bir satış kalemidir. Birden fazla sektör etiketi aynı kalemi satabilecek alternatifleri gösterir. Tutarı etiket sayısıyla çarpmayın. Ayrı alımlar farklı kartlarda gösterilir. Önceki kayıtları güncel talimat sürümüyle tekrar analiz etmek ücretli bir model çağrısı gerektirir.

Tutar, tek seferlik, aylık, yıllık veya sözleşme boyunca GBP olarak gösterilir. İlanda belirtilen alt alım bedeli ile modelin birim fiyat aralığından hesaplanan satış tahmini ayrı etiketlenir. Miktar ve tutar alıntıları kaynakla karşılaştırılır. İlişkinin ticari doğruluğu, dışarıdan alım ve piyasa fiyatları ayrıca teyit edilmelidir. Fiyat ya da miktar için yeterli bilgi yoksa gerekçe gösterilir. Ana ihale bedeline sabit bir oran uygulanmaz. Satış tutarları için yeni bir dış API çağrısı yapılmaz.

## v0.5 • Sabit sektörler ve kapasite
- ai/sectors.json dosyasındaki 10 sektör hem model yanıt şemasında hem sunucuda sınırlandırılır. Sektör adları dışında kalan kalemler kabul edilmez. Modelin yanlış bir kalemi izinli bir sektöre ataması hâlâ mümkündür. Eşleşmenin dayanağını kontrol edin.
- Önceki sürümlerin kayıtları geçmişte kalır. Güncel akışta eski kurallarla işlenen kayıtlar tekrar bekleyen sayılır. “A’yı tekrarla” eski grubu seçili güncel kurallarla yeniden işler ve yeni analiz ücreti doğurur.
- Doğrudan birim adedi bulunmuyorsa model ölçülebilir iş hacmi üzerinden varsayımsal bir senaryo önerebilir. Alt ve üst sınır ayrı ayrı hacim × tüketim katsayısı × birim fiyat ile hesaplanır. Alıntı ve sayının varlığı yazılımla kontrol edilir. Bu kontrol miktarın neyi ifade ettiğini, katsayıyı veya fiyatları bağımsız olarak doğrulamaz. Tutarlar gerçekleşmiş satışlar değildir.
- “Kabul edilen 10 sektör ve kapasite kontrolü” bölümünde tedarikçinin üst sınırını ve dönemini girin. Kartın dönemi aynıysa aralık üst sınırla karşılaştırılır. Bu yerel önizleme e-posta göndermez, firma profiline kaydetmez ve ana sözleşme tutarını müşteri kapasitesi olarak kullanmaz. Teyit gereken durumlarda otomatik gönderim kararı vermeyin.

## v0.6 — English commercial assessments

New analyses use English instructions, examples, labels and output. Original notices, legal names, user notes and historical results keep their original wording. Replay an earlier batch with the new instruction version to get new assessments. Replays are chargeable.

Each opportunity includes a GBP range or a size band, time basis, qualitative confidence and rationale. Direct pricing, quantity-based estimates, operational estimates and commercial estimates use progressively weaker evidence. An award value may inform a commercial judgement even without explicit quantities. The range is indicative, not a statistical interval. Unit prices and assumed cost shares are not market-verified. Unmatched evidence and contractor names generate warnings. Python keeps the card and the model's totals. External buying without a supporting excerpt is labelled as a hypothesis. The ten sectors remain enforced by the response schema.

| Band | GBP lower bound inclusive | GBP upper bound exclusive |
|---|---:|---:|
| Micro | 0 | 2,000 |
| Small | 2,000 | 10,000 |
| Medium | 10,000 | 50,000 |
| Large | 50,000 | 250,000 |
| Enterprise | 250,000 | 1,000,000 |
| Major | 1,000,000 | open |

The website review checkbox is on by default. For an initially accepted notice the app reads up to four public HTTPS pages from matching supplier domains in the notice. This requires local DNS and outbound HTTPS. No general web search or independent price lookup is performed. If text is available, one additional paid Responses API call reassesses the draft using those excerpts. That assessment can revise the pricing or reject the initial opportunity. A site or review failure retains the draft. Review both the evidence and the supplied links before relying on a result. Website content can change between replays. Model costs and token counts include both stages when reported, with details under Model calls.

## Contract-Pulse müşteri sitesi

Yeni müşteri sitesi `website/` altında, mevcut Python analiz uygulamasından bağımsız çalışır. Node.js 20.9+ ile `cd website`, `npm ci`, `npm run dev` komutlarını çalıştırın ve http://localhost:3000 adresini açın. Müşteri sitesi MongoDB’de yayınlanan kabul edilmiş AI fırsatlarını okur ve OpenAI veya Find a Tender çağrısı yapmaz. Login, register ve üyelik ekranları önizlemedir; gerçek hesap ve ödeme bağlantısı henüz yoktur. Ayrıntılar: [website/README.md](website/README.md).

## v0.7 — MongoDB opportunity publication

Her iki uygulama proje kökündeki Git'e dahil edilmeyen `.env` dosyasını okur. Örnek değişkenler `.env.example` içinde. Mevcut dosyanızın üzerine yazmayın.

```sh
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m opportunity_store
python app.py
```

İlk komutlar Python sürücüsünü ve dotenv desteğini kurar. Bağlantı kontrolü `opportunities` collection'ının indekslerini oluşturur ve yayınlanan kart sayısını gösterir. Atlas'ta yerel IP adresinin Network Access listesinde ve database kullanıcısının ilgili veritabanı üzerinde readWrite rolünde olması gerekir. Şifreyi kod veya GitHub'a yazmayın. OpenAI anahtarı aynı yerel .env dosyasından okunur ve varsa terminalde tanımlı eski anahtardan önceliklidir.

Yeni analizde AI kabul ettiği her satış kartı için bir MongoDB belgesi kaydedilir. Bir ilan iki kart üretirse iki belge kaydedilir. Belgede ham ilan, AI kartı, kaynaklar, model/talimat sürümü, `created_at` (ilk kayıt, UTC BSON Date) ve `updated_at` bulunur. İlan ID'si, normalize edilen hedef firma ve teklif metni aynı olduğunda mevcut belge güncellenir; teklif metni değişirse yeni kart oluşabilir. Bir ret/review veya analiz hatası otomatik yayınlanmaz. Aynı ücretli çalışmanın yeniden çağrılması tekrar yayınlama yapmaz. Daha önceki SQLite geçmişi otomatik olarak yayınlanmaz; kartlardaki Publish opportunity düğmesiyle yayınlanabilir. Kayıt hatası SQLite sonucunu silmez; Retry save aynı sonucu tekrar AI çağrısı yapmadan kaydeder.

Delete opportunity yalnız ilgili MongoDB belgesini fiziksel olarak siler. Geçmiş ve API maliyeti SQLite'ta korunur; silinen kart geçmişte işaretlenir. Müşteri sitesi yeni sorguda kartı göstermez ve açık sayfayı yaklaşık 30 saniyede bir yeniler. Analizi baştan çalıştırmak yeni yayın oluşturabilir.

Müşteri sitesini ayrı terminalde çalıştırın: `cd website && npm ci && npm run dev`. İki uygulama aynı database adını kullanır. Üyelik test modunda çalışır; ödeme henüz yoktur. Konuklara yalnız sabit sektör etiketleri, fiyat aralığı, güven seviyesi, kayıt tarihi ve rastgele fırsat kimliği döndürülür. Üyelerin özel detaylara erişimi pakete göre sunucuda denetlenir. Eski Tender API endpoint'i kaldırılmıştır.

## v0.8 — Search, test member and work location

The customer search supports a normal GET form (sector, text, price, confidence, location, sort and pagination), including before client JavaScript has loaded. The previous shared demo sign-in has been replaced. See the membership section below.

New analyses extract explicitly stated work towns/cities with a source excerpt. Structured delivery addresses take precedence over registered company addresses (which are never used as work locations); region codes and country are displayed when no city is known. Existing MongoDB cards can get structured location fields without new AI calls:

```sh
source .venv/bin/activate
python -m opportunity_store backfill-locations
```

This does not change the original creation date or re-analyse the record. If the source only contains a region, the exact city remains unknown until it is confirmed from the scope. In admin, past records show the available location based on their stored raw notice.

Test work-location extraction with `python location_test.py`. After building the website, run `python website_browser_test.py` with Chromium from Playwright (or explicitly set CHROMIUM_PATH). The test uses a local simulated MongoDB server, never Atlas.

## v0.9 — Saved opportunities and contractor contacts

Signed-in test users can save or remove an opportunity from the list or detail page. The website uses a separate MongoDB collection named `saved_opportunities`, with one record per account/opportunity and a save timestamp. The saved tab reads these bookmarks; removing a bookmark does not delete the underlying opportunity. Guest bookmarks are browser-cookie based, independent of the member shortlist (up to 80). Previous localStorage-only bookmarks are not automatically migrated. Saved forms work even without client JavaScript.

New opportunity documents store `contractor_contact` from the award supplier's matching party, including contact point and website if published. A valid session is required to view these fields. Existing opportunities can be updated without reanalysis:

```sh
python -m opportunity_store backfill-contacts
```

Missing or ambiguous contact information is left empty. Website URLs permit only HTTP(S); public contact details are as published and are not independently verified.


## Membership — test mode

Run the website with the same root MongoDB variables. Open /register to create a real test account; no demo environment variables are needed. Starter: one user, one English work region, all sectors, 30-day region-change cooldown. Professional: all nine English regions and all sectors, advanced filters, CSV and three seats total including the admin. Optional team invitations are sent through Resend after the admin verifies email, with manual links as a delivery-failure fallback. Company profile, personal account, password changes and membership changes are stored in MongoDB. Bookmarks belong to individual accounts. No payment is collected. Registration requires email verification using Resend; see website/README.md for configuration. This is for local testing only; public launch requires payment, final terms/privacy and security hardening. See website/README.md for details.

## Opportunity management, deduplication, lifecycle and cost reporting

Use **Manage opportunities** in the local admin UI. Existing records are upgraded on the first management read or save; no records are physically deleted by the upgrade. The new canonical identity is procurement OCID (notice ID fallback), normalized contractor and normalized offer. UK6/UK7 with the same identity share one document and the earlier publication ID; later UK7 evidence supersedes UK6. Exact duplicates are consolidated and hidden, with their source IDs retained; similar but non-identical offers are indicated for human review rather than automatically merged. AI analysis still runs on new notices because later notices can supply new information. Archived/expired records are not automatically republished by reanalysis. Physically deleting a record is still possible in analysis history; use Archive to avoid republishing via reanalysis.

Manage opportunities supports search/filter, editing product/service offer, allowed sectors, estimated sale range, confidence, period, acceptance rationale and uncertainty. Original source tender and contractor identity remain unchanged. Edits survive subsequent AI reanalysis. The original AI history remains in SQLite.

Default expiry is 30 days after original publication or the matching contract end date, whichever is earlier. Change the date or explicitly archive/restore from management. Public feed and CSV exclude expired/archived/consolidated cards even with the admin shut down. Legacy records acquire lifecycle fields on first management read/save; website enforces a 30-day fallback in the meantime. Consolidated old IDs are retained but not displayed as independent opportunities, and old bookmarks are not remapped.

**Cost dashboard** shows 24-hour/7/30/90-day/all-time estimated OpenAI cost, call/notice/card/error counts, token usage, model and UTC day breakdown. Older analyses use batch creation date when no completion timestamp exists. Unknown pricing is counted separately; costs are estimated from stored rates and usage, not invoices, and do not include infrastructure/email. No paid AI calls are made to render the report.

Website password recovery uses the configured Resend sender, hashed single-use 30-minute reset links, one-minute resend cooldown, password confirmation and invalidates existing sessions. Verification status is preserved; a user not yet verified still has to verify their email. See website/README.md.

Test: `python lifecycle_test.py`, `python test.py`, `python browser_test.py`, and (after website build) `python website_browser_test.py`.

## Admin operator authentication, membership and system events

The Python admin remains bound to `http://127.0.0.1:8741`. Sign in using the
operator username (default `admin`) and the random password printed in the
Python terminal at each restart. To use a stable credential, set
`ADMIN_USERNAME` and a strong `ADMIN_PASSWORD` (at least 16 characters) in the
ignored root .env. Operator sessions last eight hours, are invalidated on
restart/logout, and use a separate HttpOnly/SameSite cookie. The local JSON API
also requires the existing CSRF token. Five failed sign-ins in five minutes
trigger a temporary lockout. Never expose the Python listener on the public
internet; production remote operator access requires a separate HTTPS access
configuration.

**Members** lists companies, their users, selected plan, primary sector, email
verification, last successful sign-in (where recorded), and synced Stripe
status for the selected test/live environment. Suspend revokes existing company
sessions and blocks login and protected requests. Restore lets users sign in
again, but does not override billing or seat rules. Suspending does not cancel,
pause or refund payments; handle billing separately using Stripe.

**System events** reads the shared local `data/system-events.jsonl` log. It includes
AI analysis errors, tender requests, publication failures, Stripe and Resend
provider failures, MongoDB connection/feed errors and operator security events.
The log contains fixed categories/actions and optional HTTP codes, not raw
responses, email addresses, customer data or credentials. Filter by period,
service and severity; the latest 250 matching events are displayed. This is
local operational logging, not distributed uptime monitoring. If the apps are
later deployed on different machines, configure shared log collection. The file
is ignored by Git; establish retention/rotation on deployment.

Tests: `python admin_security_test.py`, `node --test admin_tabs_test.cjs`.
