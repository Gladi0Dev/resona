#pragma once
#include "asio.hpp"
#include "cikis.hpp"

namespace resona {
enum KayitDurumu : int { YOK = 0, ISTENDI = 1, SURUYOR = 2, DUR_ISTENDI = 3, DURDU = 4 };
struct OlcerVeri { float tepe[EN_COK_KANAL], rms[EN_COK_KANAL]; bool kirpma; };
struct BoslukHaber { int64_t kare; };

class Giris {
public:
  int oran, aygitOrani = 0, arabellek = 0, gecikme = 0; const std::vector<int> kanallar; const std::string kip;
  std::string kod, ileti, ad;
  std::atomic<int> acilis{0};
  std::atomic<bool> bitti{false};
  std::atomic<int> durum{YOK};
  Kuyruk<OlcerVeri, 64> olcer; Kuyruk<BoslukHaber, 256> bosluk;
  Halka halka; int arabellekIpucu = 0, oneriIpucu = 0; std::atomic<bool> bilgiVar{false};
  std::atomic<bool> yenileniyor{false}, oturdu{false}; std::atomic<int64_t> tutSonu{0};

  Giris(std::string id, std::string kp, int o, std::vector<int> k) : oran(o), kanallar(std::move(k)), kip(std::move(kp)), id_(std::move(id)), olcerKare_(std::max(1, o / 30)), oturma_(o / 2) {
    dur_ = CreateEventW(nullptr, TRUE, FALSE, nullptr); ara_.resize((size_t)PARCA * kanallar.size());
  }
  ~Giris() { durdur(); CloseHandle(dur_); }
  void baslat() { is_ = std::thread([this] { if (kip == "sahte") sahteCalis(); else if (kip == "asio") asioCalis(); else wasapiCalis(); if (acilis == 0) acilis = 2; bitti = true; }); }
  void durdur() { SetEvent(dur_); if (is_.joinable()) is_.join(); }
  void tut(int ms) { tutSonu = simdiMs() + ms; }
  void tutma() { tutSonu = 0; }
  bool hazirMi() { if (acilis != 1 || bitti || yenileniyor || !oturdu) return false; auto o = asio(); return !o || !(o->haber.load() & (AsioOrtak::YENIDEN_ISTENDI | AsioOrtak::HIZ_DEGISTI)); }
  void panelAc() { if (auto o = asio()) o->iste(AsioOrtak::PANEL); }
  bool panelYoktu() { auto o = asio(); return o && o->panelYok.exchange(false); }
  AsioBilgi bilgi() { if (auto o = asio()) { std::lock_guard<std::mutex> l(o->m); return o->bilgi; } return {}; }

private:
  static constexpr int PARCA = 4096;
  std::string id_; const int olcerKare_; const int64_t oturma_; HANDLE dur_; std::thread is_; std::vector<float> ara_;
  int64_t gecen_ = 0, bekleyen_ = 0; OlcerVeri o_{}; std::mutex asioM_; std::shared_ptr<AsioOrtak> asio_; double kareTop_[EN_COK_KANAL]{}; int olcerSay_ = 0; bool sonPaket_ = false;

  void boslukYaz(int64_t bas, int64_t boy) {
    Denetim* d = halka.d; const uint32_t n = d->boslukSayisi.load(std::memory_order_relaxed);
    if (n) { auto& s = d->bosluk[n - 1]; const int64_t b = s.bas.load(), y = s.boy.load(); if (b + y == bas || n >= BOSLUK_KAPASITE) { s.boy.store(bas + boy - b); return; } }
    d->bosluk[n].bas.store(bas); d->bosluk[n].boy.store(boy); d->boslukSayisi.store(n + 1, std::memory_order_release);
  }
  int64_t yer() const { return halka.kap - (halka.d->yaz.load(std::memory_order_relaxed) - halka.d->onay.load(std::memory_order_acquire)); }
  void sifirBosalt() {
    const int64_t n = std::min(bekleyen_, yer()); if (n <= 0) return;
    const int64_t y = halka.d->yaz.load(std::memory_order_relaxed);
    halka.parca(y, n, [&](float* p, int64_t m) { memset(p, 0, (size_t)m * (size_t)halka.kanal * 4); });
    bekleyen_ -= n; halka.d->yaz.store(y + n, std::memory_order_release);
  }
  void paket(const float* x, int64_t n, int64_t q, int64_t eksik) {
    Denetim* d = halka.d; const int k = halka.kanal;
    int s = durum.load(std::memory_order_acquire);
    if (s == ISTENDI && gecen_ + eksik >= oturma_) {
      const int64_t y = d->yaz.load(std::memory_order_relaxed); eksik = 0; bekleyen_ = 0; sonPaket_ = false;
      d->kayitQpc.store(q); d->kayitBas.store(y, std::memory_order_release);
      int e = ISTENDI; if (durum.compare_exchange_strong(e, SURUYOR)) s = SURUYOR; else s = e;
    }
    if (s == ISTENDI && gecen_ + eksik < oturma_) s = YOK;
    if ((s == SURUYOR || s == DUR_ISTENDI) && d->kayitBas.load(std::memory_order_relaxed) >= 0) {
      if (!sonPaket_) {
        if (eksik) { boslukYaz(d->yaz.load(std::memory_order_relaxed) + bekleyen_, eksik); bekleyen_ += eksik; bosluk.koy({eksik}); }
        if (bekleyen_) sifirBosalt();
        if (bekleyen_ || yer() < n) { boslukYaz(d->yaz.load(std::memory_order_relaxed) + bekleyen_, n); bekleyen_ += n; bosluk.koy({n}); }
        else {
          const int64_t y = d->yaz.load(std::memory_order_relaxed); const float* g = x;
          halka.parca(y, n, [&](float* p, int64_t m) { memcpy(p, g, (size_t)(m * k) * 4); g += m * k; });
          d->yaz.store(y + n, std::memory_order_release);
        }
        if (s == DUR_ISTENDI) sonPaket_ = true;
      } else sifirBosalt();
      if (s == DUR_ISTENDI && !bekleyen_) { d->kayitSon.store(d->yaz.load(std::memory_order_relaxed), std::memory_order_release); int e = DUR_ISTENDI; durum.compare_exchange_strong(e, DURDU); }
    }
    gecen_ += eksik + n; if (gecen_ >= oturma_ && !oturdu.load(std::memory_order_relaxed)) oturdu = true;
    for (int64_t i = 0; i < n; i++) {
      for (int c = 0; c < k; c++) { const float v = x[i * k + c], m = std::fabs(v); if (m > o_.tepe[c]) o_.tepe[c] = m; if (m >= 0.99999f) o_.kirpma = true; kareTop_[c] += (double)v * v; }
      if (++olcerSay_ >= olcerKare_) { for (int c = 0; c < k; c++) { o_.rms[c] = (float)std::sqrt(kareTop_[c] / olcerSay_); kareTop_[c] = 0; } olcer.koy(o_); o_ = OlcerVeri{}; olcerSay_ = 0; }
    }
  }
  void hamPaket(const uint8_t* veri, int64_t n, int aygitKanal, Ornekleme t, int64_t q, int64_t eksik) {
    const int b = baytSayisi(t), k = (int)kanallar.size();
    for (int64_t i = 0; i < n;) {
      const int64_t m = std::min<int64_t>(n - i, PARCA);
      if (veri) for (int64_t j = 0; j < m; j++) for (int c = 0; c < k; c++) ara_[(size_t)(j * k + c)] = ornekCevir(veri + ((i + j) * aygitKanal + kanallar[(size_t)c]) * b, t);
      else std::fill_n(ara_.begin(), (size_t)(m * k), 0.f);
      paket(ara_.data(), m, q + i * 10000000 / oran, i ? 0 : eksik); i += m;
    }
  }

  std::shared_ptr<AsioOrtak> asio() { std::lock_guard<std::mutex> l(asioM_); return asio_; }
  void asioCalis() {
    std::vector<int> tekil; std::vector<size_t> yer; for (int k : kanallar) { size_t i = 0; while (i < tekil.size() && tekil[i] != k) i++; if (i == tekil.size()) tekil.push_back(k); yer.push_back(i); }
    auto o = std::make_shared<AsioOrtak>(id_, oran, tekil, arabellekIpucu, oneriIpucu); { std::lock_guard<std::mutex> l(asioM_); asio_ = o; }
    AsioSurucu::baslat(o); ProAudio pa; HANDLE bek[2] = {dur_, o->olay}; AsioSaat saat(oran); std::deque<int64_t> yenilemeler; const size_t k = tekil.size();
    int gorulen = 0, oturumNo = 0, uyum = 0, hizKotu = 0; yenileniyor = true; bool konumGuven = false; int64_t basMs = simdiMs(), sonVeri = basMs, n = 0, onceKonum = -1, onceBoy = 0, gec = 0, hizN = 0, hizQ = 0;
    auto cik = [&](const char* kd, const char* il) { kod = kd; ileti = il; asioKapat(o, 0); };
    for (;;) {
      if (WaitForMultipleObjects(2, bek, FALSE, 50) == WAIT_OBJECT_0) { asioKapat(o, 1500); return; }
      if (o->hata) { std::lock_guard<std::mutex> l(o->m); kod = o->kod; ileti = o->ileti; return; }
      const int64_t t = simdiMs(); const bool kayitta = durum.load() != YOK, tutuk = kayitta || t < tutSonu.load();
      if (const int h = o->hazir; h != gorulen) {
        gorulen = h; oturdu = false; sonVeri = t; oturumNo = o->oturum; saat.sifirla(); n = gecen_ = 0; uyum = hizKotu = 0; konumGuven = false; onceKonum = -1; hizQ = 0;
        const AsioBilgi b = bilgi(); ad = b.ad; aygitOrani = b.aygitOrani; arabellek = b.arabellek; gecikme = b.gecikme; gec = b.gecikme; bilgiVar = true; yenileniyor = false;
      }
      if (yenileniyor) { if (o->panelAcik) basMs = t; if (t - basMs > 8000) return cik("surucuDondu", "ASIO sürücüsü yanıt vermiyor."); continue; }
      AsioBlok b;
      while (o->bloklar.al(b)) {
        const int64_t bas = o->halkaOku.load(std::memory_order_relaxed);
        if (b.oturum != oturumNo) { o->halkaOku.store(bas + b.kare, std::memory_order_release); continue; }
        int64_t eksik = b.dusen;
        if (onceKonum >= 0 && b.konum >= 0) {
          const int64_t fark = b.konum - onceKonum - onceBoy;
          if (!fark) { if (++uyum >= 16) konumGuven = true; }
          else if (konumGuven && fark > 0 && saat.olurMu(n + fark, b.q)) eksik = std::max(eksik, fark);
          else { uyum = 0; konumGuven = false; }
        }
        onceKonum = b.konum; onceBoy = b.kare; n += eksik; hizN += eksik;
        if (n < oran * 3 / 10) saat.sifirla();
        int64_t geciken = 0; const int64_t q = saat.ekle(n, b.kare, b.q, geciken) - gec * 10000000 / oran; n += geciken; eksik += geciken;
        if (eksik > 2 * (int64_t)oran) return cik("kesinti", "Ses akışı uzun süre kesildi (uyku ya da aygıt duraklaması).");
        for (int64_t i = 0; i < b.kare;) {
          const int64_t m = std::min<int64_t>(b.kare - i, PARCA);
          for (int64_t j = 0; j < m; j++) { const float* g = o->halka.data() + ((bas + i + j) % o->kap) * (int64_t)k; for (size_t c = 0; c < yer.size(); c++) ara_[(size_t)j * yer.size() + c] = g[yer[c]]; }
          paket(ara_.data(), m, q + i * 10000000 / oran, i ? 0 : eksik); i += m;
        }
        o->halkaOku.store(bas + b.kare, std::memory_order_release); n += b.kare; sonVeri = t; if (acilis == 0) acilis = 1;
        hizN += b.kare;
        if (!hizQ) { hizQ = b.q; hizN = 0; }
        else if (b.q - hizQ >= 5000000) {
          const double olculen = (double)hizN * 1e7 / (double)(b.q - hizQ), sapma = olculen / oran - 1; const int yonu = sapma > 0.03 ? 1 : sapma < -0.03 ? -1 : 0; hizKotu = yonu * hizKotu > 0 ? hizKotu + yonu : yonu; hizQ = b.q; hizN = 0;
          if (std::abs(hizKotu) >= 8) return cik("hizTutmuyor", "ASIO sürücüsü sesi söylediğinden başka bir hızda veriyor. Sürücü panelinden hızı düzelt.");
        }
      }
      const int haber = o->haber.fetch_and(kayitta ? AsioOrtak::YENIDEN_ISTENDI : tutuk ? AsioOrtak::YENIDEN_ISTENDI | AsioOrtak::HIZ_DEGISTI : 0);
      if (haber & AsioOrtak::GECIKME_DEGISTI) o->iste(AsioOrtak::GECIKME);
      if ((haber & AsioOrtak::HIZ_DEGISTI) && kayitta) return cik("hizDegisti", "Mikrofonun hızı kayıt sırasında değişti.");
      if ((haber & (AsioOrtak::YENIDEN_ISTENDI | AsioOrtak::HIZ_DEGISTI)) && !tutuk) {
        yenileniyor = true; if (durum.load() != YOK || simdiMs() < tutSonu.load()) { yenileniyor = false; o->haber.fetch_or(haber & (AsioOrtak::YENIDEN_ISTENDI | AsioOrtak::HIZ_DEGISTI)); continue; }
        yenilemeler.push_back(t); while (t - yenilemeler.front() > 10000) yenilemeler.pop_front();
        if (yenilemeler.size() > 4) return cik("surucuDongu", "ASIO sürücüsü sürekli yeniden başlamak istiyor.");
        oturdu = false; basMs = t; o->iste(AsioOrtak::YENIDEN); continue;
      }
      if (const AsioBilgi y = bilgi(); y.gecikme != gec) { gecikme = y.gecikme; gec = y.gecikme; bilgiVar = true; }
      if (o->panelAcik && !kayitta) sonVeri = t;
      if (t - sonVeri > std::max<int64_t>(2000, 8LL * arabellek * 1000 / oran)) return cik("yanitYok", "ASIO sürücüsünden ses gelmiyor.");
    }
  }

  void sahteCalis() {
    const int donem = oran / 100, k = (int)kanallar.size(); double hiz = oran; aygitOrani = oran; arabellek = donem; ad = "Sahte giriş";
    std::vector<float> t((size_t)donem * (size_t)k);
    auto ayar = [&](const char* ad) -> std::string { const std::string a = std::string(";") + ad, i = ";" + id_ + ";"; size_t n = i.find(a); if (n == std::string::npos) return {}; n += a.size(); return i.substr(n, i.find(';', n) - n) + (a.back() == '=' ? "" : "1"); };
    const std::string ppm = ayar("ppm="), bs = ayar("bosluk="), kop = ayar("kop="), degisti = ayar("degisti="), hk = ayar("hata="); if (!hk.empty()) { wasapiHata((HRESULT)strtoul(hk.c_str(), nullptr, 16), kod, ileti); acilis = 2; return; } const bool dongu = !ayar("dongu").empty();
    std::vector<std::pair<int64_t, int64_t>> dusen; for (const char* p = bs.c_str(); *p;) { char* e; int64_t a = strtoll(p, &e, 10); if (*e != ':') break; int64_t b = strtoll(e + 1, &e, 10); if (a < 0 || b < 1 || b > oran || dusen.size() >= 1000) break; dusen.push_back({a, b}); p = *e == ',' ? e + 1 : e; }
    size_t dus = 0; int64_t kayma = 0; bool bagli = false; auto& so = sahteOrtam(); const int64_t kopMs = kop.empty() ? 0 : atoll(kop.c_str()), basMs = simdiMs(); int64_t degisMs = degisti.empty() ? 0 : atoll(degisti.c_str());
    ProAudio pa; Bekleyici b; const int64_t q0 = simdi100ns(); int64_t n = 0;
    for (;;) {
      const int64_t q = simdi100ns();
      while (q0 + (int64_t)((double)(n + donem) * 1e7 / hiz) + 50000 <= q) {
        const int64_t ilk = q0 + (int64_t)((double)n * 1e7 / hiz); int64_t eksik = 0, m = donem;
        if (dus < dusen.size() && dusen[dus].first >= n && dusen[dus].first < n + m) {
          eksik = dusen[dus++].second; n += eksik;
          for (int64_t i = 0; i < m; i++) for (int c = 0; c < k; c++) t[(size_t)(i * k + c)] = (float)((n + i) & 0x7FFFFF) / 8388608.f;
          paket(t.data(), m, q0 + (int64_t)((double)n * 1e7 / hiz), eksik); n += m; continue;
        }
        if (dongu && so.oran == oran) {
          if (!bagli) { bagli = true; kayma = (int64_t)std::floor((double)(ilk - so.q0) * oran / 1e7 - (double)so.gecikme) - n; }
          const int64_t son = so.son.load(std::memory_order_acquire);
          for (int64_t i = 0; i < m; i++) { const int64_t s = n + i + kayma; const float v = s >= 0 && s < son && s > son - SahteOrtam::N ? so.v[(size_t)((s & (SahteOrtam::N - 1)) * 2)].load(std::memory_order_relaxed) : 0.f; for (int c = 0; c < k; c++) t[(size_t)(i * k + c)] = v; }
          paket(t.data(), m, ilk, 0); n += m; if (acilis == 0) acilis = 1; continue;
        }
        for (int64_t i = 0; i < m; i++) for (int c = 0; c < k; c++) t[(size_t)(i * k + c)] = (float)((n + i) & 0x7FFFFF) / 8388608.f;
        paket(t.data(), m, ilk, eksik); n += m; if (acilis == 0) acilis = 1;
      }
      if (degisMs && simdiMs() - basMs > degisMs) { degisMs = 0; auto& i = izleyici(); i.OnDeviceAdded(L""); i.OnDefaultDeviceChanged(eCapture, eConsole, L""); i.OnDefaultDeviceChanged(eRender, eMultimedia, L""); }
      if (kopMs && simdiMs() - basMs > kopMs) { kod = "aygitKoptu"; ileti = "Ses aygıtının bağlantısı koptu ya da ayarı değişti."; return; }
      if (!b.bekle(dur_, q0 + (int64_t)((double)(n + donem) * 1e7 / hiz) + 50000 - simdi100ns())) return;
    }
  }

  void wasapiCalis() {
    ComOturum co; Com<IMMDevice> a; Com<IAudioClient> c; Com<IAudioCaptureClient> y; Bicim b; HRESULT h; const bool ozel = kip == "ozel";
    HANDLE olay = CreateEventW(nullptr, FALSE, FALSE, nullptr); UINT32 boy = 0; int kn = 0; Ornekleme t = Ornekleme::F32; REFERENCE_TIME gec = 0;
    auto ac = [&]() -> HRESULT {
      if (FAILED(h = aygitBul(id_, eCapture, a))) return h;
      { Com<IPropertyStore> d; PROPVARIANT v; PropVariantInit(&v); if (SUCCEEDED(a->OpenPropertyStore(STGM_READ, d.al())) && SUCCEEDED(d->GetValue(PKEY_Device_FriendlyName, &v)) && v.vt == VT_LPWSTR) ad = dar(v.pwszVal); PropVariantClear(&v); }
      if (FAILED(h = a->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, c.alV())) || FAILED(h = c->GetMixFormat(&b.p))) return h;
      const DWORD maske = b.p->wFormatTag == WAVE_FORMAT_EXTENSIBLE ? ((WAVEFORMATEXTENSIBLE*)b.p)->dwChannelMask : varsayilanMaske(b.p->nChannels);
      if (!ozel) {
        kn = b.p->nChannels; aygitOrani = (int)b.p->nSamplesPerSec; auto w = bicimYap(oran, kn, maske, t);
        const DWORD bayrak = AUDCLNT_STREAMFLAGS_EVENTCALLBACK | (aygitOrani != oran ? AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY : 0);
        if (FAILED(h = c->Initialize(AUDCLNT_SHAREMODE_SHARED, bayrak, 2000000, 0, &w.Format, nullptr))) return h;
      } else {
        aygitOrani = oran; WAVEFORMATEXTENSIBLE w{}; bool var = false;
        const int adaylar[] = {(int)b.p->nChannels, 2, 1};
        for (Ornekleme u : {Ornekleme::S24_32, Ornekleme::S24, Ornekleme::S32, Ornekleme::F32, Ornekleme::S16}) { for (int x : adaylar) { w = bicimYap(oran, x, x == b.p->nChannels ? maske : varsayilanMaske(x), u); if (c->IsFormatSupported(AUDCLNT_SHAREMODE_EXCLUSIVE, &w.Format, nullptr) == S_OK) { var = true; kn = x; t = u; break; } } if (var) break; }
        if (!var) return AUDCLNT_E_UNSUPPORTED_FORMAT;
        REFERENCE_TIME p = 0, enAz = 0; if (FAILED(h = c->GetDevicePeriod(&p, &enAz))) return h;
        h = c->Initialize(AUDCLNT_SHAREMODE_EXCLUSIVE, AUDCLNT_STREAMFLAGS_EVENTCALLBACK, p, p, &w.Format, nullptr);
        if (h == AUDCLNT_E_BUFFER_SIZE_NOT_ALIGNED) {
          UINT32 n = 0; if (FAILED(h = c->GetBufferSize(&n))) return h;
          p = (REFERENCE_TIME)(10000.0 * 1000 / oran * n + 0.5);
          if (FAILED(h = a->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, c.alV()))) return h;
          h = c->Initialize(AUDCLNT_SHAREMODE_EXCLUSIVE, AUDCLNT_STREAMFLAGS_EVENTCALLBACK, p, p, &w.Format, nullptr);
        }
        if (FAILED(h)) return h;
      }
      for (int x : kanallar) if (x >= kn) { kod = "kanalYok"; ileti = "Seçilen giriş kanalı bu aygıtta yok (kanal sayısı " + std::to_string(kn) + ")."; return S_FALSE; }
      if (FAILED(h = c->SetEventHandle(olay)) || FAILED(h = c->GetBufferSize(&boy)) || FAILED(h = c->GetService(__uuidof(IAudioCaptureClient), y.alV()))) return h;
      c->GetStreamLatency(&gec); arabellek = (int)boy; gecikme = (int)(gec * oran / 10000000); return c->Start();
    };
    h = ac();
    if (h != S_OK) { if (kod.empty()) wasapiHata(FAILED(h) ? h : E_FAIL, kod, ileti); acilis = 2; CloseHandle(olay); return; }
    ProAudio pa; HANDLE bek[2] = {dur_, olay}; int64_t sonVeri = simdiMs(); bool ilk = true; UINT64 onceKonum = 0; UINT32 onceN = 0; int64_t onceQ = 0;
    const double donusum = (double)aygitOrani / oran; int birebir = 0, oranli = 0;
    HRESULT hata = S_OK; bool dur = false;
    while (!dur) {
      const DWORD w = WaitForMultipleObjects(2, bek, FALSE, 200); if (w == WAIT_OBJECT_0) break;
      for (;;) {
        BYTE* p = nullptr; UINT32 n = 0; DWORD f = 0; UINT64 konum = 0, qpc = 0;
        hata = y->GetBuffer(&p, &n, &f, &konum, &qpc);
        if (hata == AUDCLNT_S_BUFFER_EMPTY || (hata == S_OK && !n)) { if (n == 0 && hata == S_OK) y->ReleaseBuffer(0); hata = S_OK; break; }
        if (FAILED(hata)) { dur = true; break; }
        if (f & AUDCLNT_BUFFERFLAGS_TIMESTAMP_ERROR) qpc = (UINT64)(simdi100ns() - (int64_t)n * 10000000 / oran);
        int64_t eksik = 0;
        if (!ilk) {
          const int64_t fark = (int64_t)(konum - onceKonum);
          if (std::llabs(fark - (int64_t)onceN) <= 2) birebir++; else if (std::fabs((double)fark - onceN * donusum) <= 4) oranli++;
          const bool d1 = birebir >= oranli; const double kare = d1 ? (double)fark : (double)fark / donusum;
          const int64_t kayip = (int64_t)std::llround(kare) - onceN;
          if (kayip > (d1 ? 0 : 8)) eksik = kayip;
          else if (f & AUDCLNT_BUFFERFLAGS_DATA_DISCONTINUITY) {
            const int64_t s = ((int64_t)qpc - onceQ) * oran / 10000000 - onceN; if (s >= oran / 1000) eksik = s;
          }
        }
        if (eksik > 2 * (int64_t)oran) { y->ReleaseBuffer(n); kod = "kesinti"; ileti = "Ses akışı uzun süre kesildi (uyku ya da aygıt duraklaması)."; dur = true; break; }
        hamPaket(f & AUDCLNT_BUFFERFLAGS_SILENT ? nullptr : p, n, kn, t, (int64_t)qpc, eksik);
        if (FAILED(hata = y->ReleaseBuffer(n))) { dur = true; break; }
        ilk = false; onceKonum = konum; onceN = n; onceQ = (int64_t)qpc; sonVeri = simdiMs();
        if (acilis == 0) acilis = 1;
      }
      if (!dur && simdiMs() - sonVeri > (acilis == 0 ? 8000 : 2000)) { kod = "yanitYok"; ileti = "Mikrofondan ses gelmiyor."; break; }
    }
    c->Stop(); if (FAILED(hata) && kod.empty()) wasapiHata(hata, kod, ileti);
    CloseHandle(olay);
  }
};
}
