#pragma once
#include "wasapi.hpp"
#include <deque>
#include <memory>
#include <mutex>
#include <thread>

namespace resona {
struct SahteOrtam { static constexpr int64_t N = 1 << 19; std::vector<std::atomic<float>> v = std::vector<std::atomic<float>>((size_t)N * 2); std::atomic<int64_t> son{0}, q0{0}, gecikme{0}; std::atomic<int> oran{0}; };
inline SahteOrtam& sahteOrtam() { static SahteOrtam s; return s; }

class Cikis {
public:
  struct Saat { double kare; int64_t qpc; };
  struct RtDurum { int64_t a; int64_t nesil; int64_t aclik; int64_t calan; };
  int oran = 48000, aygitOrani = 0, kanal = 2, arabellek = 0, gecikme = 0;
  std::string kod, ileti;
  std::atomic<int> acilis{0};
  std::atomic<bool> bitti{false};
  std::atomic<float> eslik{1.f};
  std::atomic<bool> kayitta{false};

  Cikis(std::string id, bool sahte, int o) : oran(o), id_(std::move(id)), sahte_(sahte), kap_((int64_t)o * 8), rampa_(std::max(1, o / 200)), etiket_((size_t)kap_), ses_((size_t)kap_ * 2) {
    dur_ = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    sonBas_ = kap_;
  }
  ~Cikis() { SetEvent(dur_); if (is_.joinable()) is_.join(); CloseHandle(dur_); }
  void baslat() { is_ = std::thread([this] { calis(); acilis.store(acilis.load() == 0 ? 2 : acilis.load()); bitti = true; }); }

  bool cal(uint32_t nesil, int64_t konum) {
    std::lock_guard<std::mutex> l(m_);
    if (n_.var && (int32_t)(nesil - n_.no) < 0) return false;
    if (n_.var && nesil == n_.no && n_.cal) return false;
    if (!n_.var || nesil != n_.no) yeniNesil(nesil, konum);
    n_.cal = true; n_.konum = konum; n_.calMs = simdiMs(); calMs_ = n_.calMs;
    komut_.koy({1, 0, 0});
    dene(); return true;
  }
  void dur() { std::lock_guard<std::mutex> l(m_); if (n_.var) { n_.bitti = true; n_.cal = true; } komut_.koy({1, 0, 0}); }
  void blok(uint32_t nesil, int64_t konum, int kare, int k, const float* p) {
    std::lock_guard<std::mutex> l(m_);
    if (n_.var && (int32_t)(nesil - n_.no) < 0) return;
    if (!n_.var || nesil != n_.no) yeniNesil(nesil, konum);
    if (n_.bitti) return;
    if (konum - n_.proje > kap_ * 1000000 || konum - n_.proje < -kap_ * 1000000) return;
    const int64_t a0 = n_.taban + (konum - n_.proje);
    RtDurum r{}; const bool okundu = rt_.oku(r); const bool caliyor = okundu && r.calan;
    int64_t koru = caliyor ? std::min(r.a, n_.taban) : n_.taban; if (caliyor && (uint32_t)r.nesil == n_.no) koru = r.a;
    if (caliyor && (uint32_t)r.nesil != n_.no && n_.cal) koru = n_.taban;
    for (int i = 0; i < kare; i++) {
      const int64_t a = a0 + i;
      if (a < koru || a < n_.taban || a >= koru + kap_ - oran / 2) continue;
      const size_t j = (size_t)(a % kap_);
      ses_[2 * j].store(temiz(p[i * k]), std::memory_order_relaxed); ses_[2 * j + 1].store(temiz(p[i * k + (k > 1 ? 1 : 0)]), std::memory_order_relaxed);
      etiket_[j].store((uint32_t)a, std::memory_order_release);
      if (a + 1 > n_.son) n_.son = a + 1;
    }
    n_.blokMs = simdiMs(); dene();
  }
  bool tuketilen(uint32_t& nesil, int64_t& konum, int64_t& aclik) {
    RtDurum r{}; if (!rt_.oku(r) || !r.calan) return false;
    std::lock_guard<std::mutex> l(m_); if (!n_.var || n_.no != (uint32_t)r.nesil) return false;
    nesil = n_.no; konum = n_.proje + (r.a - 1 - n_.taban); aclik = r.aclik; return true;
  }

  struct Bolum { uint32_t nesil; int64_t s0, s1, konum; };
  template <class F, class K> void olaylar(F f, K kes) {
    { std::lock_guard<std::mutex> l(m_); dene(); }
    RtOlay o; while (olay_.al(o)) {
      if (o.tur == 0) { int64_t konum; { std::lock_guard<std::mutex> l(m_); auto i = baslayan_.begin(); while (i != baslayan_.end() && i->first != o.nesil) ++i; if (i == baslayan_.end()) continue; konum = i->second; baslayan_.erase(baslayan_.begin(), i + 1); } gecmis_.push_back({o.nesil, o.s, INT64_MAX, konum}); f(o.nesil); }
      else if (o.tur == 2) kes(o.kare);
      else if (!gecmis_.empty()) { Bolum b = gecmis_.back(); gecmis_.back().s1 = o.s; if (o.tur == 3) gecmis_.push_back({b.nesil, o.s, INT64_MAX, b.konum + (o.s - b.s0) + o.kare}); }
      while (gecmis_.size() > 16) gecmis_.pop_front();
    }
  }
  int64_t istenen() { std::lock_guard<std::mutex> l(m_); return n_.var && n_.cal && !n_.bitti ? (int64_t)n_.no : -1; }
  int duyulan(int64_t q, double& proje, uint32_t* nesil, bool bekleyenVardi, int64_t yalniz = -1) {
    Saat t; if (!saat_.oku(t)) return bekleyenVardi ? -1 : 0;
    const double s = t.kare + (double)(q - t.qpc) * oran / 1e7;
    for (auto i = gecmis_.rbegin(); i != gecmis_.rend(); ++i) if ((yalniz < 0 || i->nesil == (uint32_t)yalniz) && s >= (double)i->s0 && s < (double)i->s1) { proje = (double)i->konum + (s - (double)i->s0); if (nesil) *nesil = i->nesil; return 1; }
    if (!bekleyenVardi) return 0;
    for (auto& b : gecmis_) if ((yalniz < 0 || b.nesil == (uint32_t)yalniz) && s < (double)b.s0) { proje = (double)b.konum + (s - (double)b.s0); if (nesil) *nesil = b.nesil; return 1; }
    return -1;
  }
  bool bekleyen() { std::lock_guard<std::mutex> l(m_); return n_.var && n_.cal && !n_.bitti; }
  bool calan(uint32_t& nesil, int64_t& aclik) { RtDurum r{}; if (!rt_.oku(r) || !r.calan) return false; std::lock_guard<std::mutex> l(m_); if (n_.bitti || !n_.cal || n_.no != (uint32_t)r.nesil) return false; nesil = n_.no; aclik = r.aclik; return true; }

private:
  static constexpr int DOLUM_MS = 30, KAYIT_DOLUM_MS = 100;
  struct RtKomut { int64_t tur; int64_t nesil; int64_t a; };
  struct RtOlay { int tur; uint32_t nesil; int64_t s, kare; };
  struct Nesil { bool var = false, cal = false, yollandi = false, bitti = false; uint32_t no = 0; int64_t taban = 0, proje = 0, son = 0, konum = 0, calMs = 0, blokMs = 0; };
  std::string id_; bool sahte_; int64_t kap_; int rampa_;
  std::vector<std::atomic<uint32_t>> etiket_; std::vector<std::atomic<float>> ses_;
  std::mutex m_; Nesil n_; int64_t sonBas_, calMs_ = 0;
  std::deque<std::pair<uint32_t, int64_t>> baslayan_; std::deque<Bolum> gecmis_;
  Kuyruk<RtKomut, 256> komut_; Kuyruk<RtOlay, 256> olay_; Anlik<Saat> saat_; Anlik<RtDurum> rt_;
  HANDLE dur_; std::thread is_;

  static float temiz(float x) { return std::isfinite(x) ? std::clamp(x, -4.f, 4.f) : 0.f; }
  void yeniNesil(uint32_t no, int64_t konum) {
    sonBas_ = std::max(sonBas_, n_.var ? n_.son : 0) + oran / 10;
    n_ = Nesil{}; n_.var = true; n_.no = no; n_.taban = n_.son = sonBas_; n_.proje = konum;
  }
  void dene() {
    if (!n_.var || !n_.cal || n_.yollandi || n_.bitti) return;
    const int64_t a = n_.taban + (n_.konum - n_.proje), dolu = n_.son - std::max(a, n_.taban), t = simdiMs();
    if (dolu < oran / 5 && !(dolu >= oran / 50 && t - n_.blokMs > 150 && t - n_.calMs > 150)) return;
    n_.yollandi = true; baslayan_.push_back({n_.no, n_.konum}); komut_.koy({2, (int64_t)n_.no, a});
  }

  bool calan_ = false, inen_ = false, siradaVar_ = false; RtKomut sirada_{}; int64_t a_ = 0, aclik_ = 0; uint32_t nesil_ = 0; float g_ = 0, e_ = 1; int64_t atla_ = 0;
  double ofset_ = 0; int ofsetSay_ = 0, sapan_ = 0; int64_t bosQ_ = 0;
  bool dolu(int64_t a) const { return etiket_[(size_t)(a % kap_)].load(std::memory_order_acquire) == (uint32_t)a; }
  void uret(float* o, int n, int64_t s) {
    RtKomut k; while (komut_.al(k)) { if (k.tur == 1) { inen_ = calan_; siradaVar_ = false; } else { siradaVar_ = true; sirada_ = k; } }
    const float adim = 1.f / (float)rampa_, hedefE = eslik.load(std::memory_order_relaxed);
    for (int i = 0; i < n; i++) {
      if (!calan_ && siradaVar_) { calan_ = true; inen_ = siradaVar_ = false; a_ = sirada_.a; nesil_ = (uint32_t)sirada_.nesil; aclik_ = 0; g_ = 0; e_ = hedefE; atla_ = 0; olay_.koy({0, nesil_, s + i, 0}); }
      if (!calan_) { o[2 * i] = o[2 * i + 1] = 0; continue; }
      if (atla_ && g_ <= 0 && !inen_) { a_ += atla_; olay_.koy({3, nesil_, s + i, atla_}); atla_ = 0; }
      const float hedef = inen_ || atla_ || !dolu(a_ + rampa_) ? 0.f : 1.f;
      g_ += std::clamp(hedef - g_, -adim, adim); e_ += std::clamp(hedefE - e_, -2 * adim, 2 * adim);
      if (dolu(a_)) { const size_t j = (size_t)(a_ % kap_); for (int c = 0; c < 2; c++) o[2 * i + c] = std::clamp(ses_[2 * j + (size_t)c].load(std::memory_order_relaxed) * g_ * e_, -1.f, 1.f); }
      else { o[2 * i] = o[2 * i + 1] = 0; g_ = 0; if (!inen_) aclik_++; }
      a_++;
      if (inen_ && g_ <= 0) { calan_ = inen_ = false; atla_ = 0; olay_.koy({1, nesil_, s + i + 1, 0}); }
    }
    rt_.yaz({a_, (int64_t)nesil_, aclik_, calan_ ? 1 : 0});
  }

  void bosBulundu(int64_t q) { bosQ_ = q; }
  void saatKoy(double kare, int64_t q) {
    saat_.yaz({kare, q}); const double o = kare - (double)q * oran / 1e7, esik = oran * 0.002;
    if (ofsetSay_ < 10) { ofset_ = o; ofsetSay_++; return; }
    if (std::fabs(o - ofset_) <= esik) { sapan_ = 0; ofset_ += (o - ofset_) * 0.02; return; }
    if (++sapan_ < 6) return;
    const int64_t geri = std::llround(ofset_ - o); sapan_ = 0; ofset_ = o;
    if (geri <= 0 || !calan_ || inen_ || !bosQ_ || q - bosQ_ > 10000000) return;
    aclik_ += geri; olay_.koy({2, nesil_, 0, geri});
    if (kayitta.load(std::memory_order_relaxed) && geri <= 2 * (int64_t)oran) atla_ += geri;
  }

  void calis() { if (sahte_) sahteCalis(); else wasapiCalis(); }
  void sahteCalis() {
    const int donem = oran / 100; const int64_t dolum = 3 * donem, gec = oran / 40; int64_t kesBas = -1, kesBoy = 0, kayan = 0;
    if (id_.rfind("kesinti=", 0) == 0) { char* e; kesBas = strtoll(id_.c_str() + 8, &e, 10) * oran / 1000; if (*e == ':') kesBoy = std::clamp<int64_t>(strtoll(e + 1, nullptr, 10), 0, 5000) * oran / 1000; } std::vector<float> t((size_t)donem * 2);
    arabellek = (int)dolum; gecikme = (int)(dolum + gec); aygitOrani = oran; kanal = 2;
    ProAudio pa; Bekleyici b; const int64_t q0 = simdi100ns(); int64_t s = 0;
    auto& so = sahteOrtam(); so.son = 0; so.q0 = q0; so.gecikme = gec; so.oran = oran;
    acilis = 1;
    auto koy = [&](int64_t zaman, int i, bool ses) { for (int c = 0; c < 2; c++) so.v[(size_t)((zaman & (SahteOrtam::N - 1)) * 2 + c)].store(ses ? t[(size_t)(2 * i + c)] : 0.f, std::memory_order_relaxed); };
    for (;;) {
      int64_t q = simdi100ns(), calinan = (int64_t)((double)(q - q0) * oran / 1e7) - kayan;
      const int64_t dol = kayitta.load(std::memory_order_relaxed) ? KAYIT_DOLUM_MS / 10 * donem : dolum;
      if (kesBas >= 0 && calinan >= kesBas) {
        kesBas = -1; const int64_t sus = kesBoy - (s - calinan);
        if (WaitForSingleObject(dur_, (DWORD)(kesBoy * 1000 / oran)) == WAIT_OBJECT_0) break;
        if (sus > 0) { for (int64_t i = 0; i < sus; i++) koy(s + kayan + i, 0, false); kayan += sus; so.son.store(s + kayan, std::memory_order_release); calinan = s; bosBulundu(simdi100ns()); }
      }
      while (s < calinan + dol) {
        uret(t.data(), donem, s);
        for (int i = 0; i < donem; i++) koy(s + kayan + i, i, true);
        so.son.store(s + kayan + donem, std::memory_order_release);
        s += donem;
      }
      const int64_t q2 = simdi100ns(); saatKoy((double)(q2 - q0) * oran / 1e7 - (double)kayan - (double)gec, q2);
      if (!b.bekle(dur_, (int64_t)((double)(s + kayan - dol + donem) * 1e7 / oran) - (q2 - q0))) break;
    }
    so.oran = 0;
  }
  void wasapiCalis() {
    ComOturum co; Com<IMMDevice> a; Com<IAudioClient> c; Com<IAudioRenderClient> r; Com<IAudioClock> saat; Bicim b; HRESULT h;
    HANDLE olay = CreateEventW(nullptr, FALSE, FALSE, nullptr); UINT32 boy = 0; REFERENCE_TIME gec = 0; UINT64 hiz = 0;
    auto ac = [&]() -> HRESULT {
      if (FAILED(h = aygitBul(id_, eRender, a)) || FAILED(h = a->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, c.alV())) || FAILED(h = c->GetMixFormat(&b.p))) return h;
      aygitOrani = (int)b.p->nSamplesPerSec; kanal = b.p->nChannels;
      DWORD maske = b.p->wFormatTag == WAVE_FORMAT_EXTENSIBLE ? ((WAVEFORMATEXTENSIBLE*)b.p)->dwChannelMask : varsayilanMaske(kanal);
      auto w = bicimYap(oran, kanal, maske, Ornekleme::F32);
      DWORD bayrak = AUDCLNT_STREAMFLAGS_EVENTCALLBACK | (aygitOrani != oran ? AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM | AUDCLNT_STREAMFLAGS_SRC_DEFAULT_QUALITY : 0);
      if (FAILED(h = c->Initialize(AUDCLNT_SHAREMODE_SHARED, bayrak, KAYIT_DOLUM_MS * 10000, 0, &w.Format, nullptr)) || FAILED(h = c->SetEventHandle(olay)) || FAILED(h = c->GetBufferSize(&boy)) ||
          FAILED(h = c->GetService(__uuidof(IAudioRenderClient), r.alV())) || FAILED(h = c->GetService(__uuidof(IAudioClock), saat.alV())) || FAILED(h = saat->GetFrequency(&hiz)) || !hiz) return FAILED(h) ? h : E_FAIL;
      c->GetStreamLatency(&gec); arabellek = (int)boy; gecikme = (int)(gec * oran / 10000000) + std::min((int)boy, oran * DOLUM_MS / 1000); return S_OK;
    };
    h = ac();
    for (int n = 0; n < 6 && h == AUDCLNT_E_DEVICE_IN_USE && WaitForSingleObject(dur_, 250) == WAIT_TIMEOUT; n++) { if (b.p) { CoTaskMemFree(b.p); b.p = nullptr; } saat.birak(); r.birak(); c.birak(); h = ac(); }
    if (FAILED(h)) { wasapiHata(h, kod, ileti); if (kod == "aygitMesgul") ileti = "Kulaklık çıkışı şu an meşgul. Başka bir kulaklık seç ya da onu kullanan programı kapat. Boşalınca kendiliğinden bağlanır."; acilis = 2; CloseHandle(olay); return; }
    std::vector<float> t((size_t)boy * 2); int64_t s = 0; ProAudio pa;
    auto doldur = [&]() -> HRESULT {
      UINT32 dolu = 0; HRESULT x = c->GetCurrentPadding(&dolu); if (FAILED(x)) return x;
      if (!dolu && s) bosBulundu(simdi100ns());
      const UINT32 hedef = std::min<UINT32>(boy, (UINT32)(oran * (kayitta.load(std::memory_order_relaxed) ? KAYIT_DOLUM_MS : DOLUM_MS) / 1000));
      const UINT32 n = hedef - std::min(dolu, hedef); if (!n) return S_OK;
      BYTE* p = nullptr; if (FAILED(x = r->GetBuffer(n, &p))) return x;
      uret(t.data(), (int)n, s); float* o = (float*)p;
      if (kanal == 1) for (UINT32 i = 0; i < n; i++) o[i] = (t[2 * i] + t[2 * i + 1]) * 0.5f;
      else for (UINT32 i = 0; i < n; i++) { o[i * (UINT32)kanal] = t[2 * i]; o[i * (UINT32)kanal + 1] = t[2 * i + 1]; for (int k = 2; k < kanal; k++) o[i * (UINT32)kanal + (UINT32)k] = 0; }
      s += n; return r->ReleaseBuffer(n, 0);
    };
    if (FAILED(h = doldur()) || FAILED(h = c->Start())) { wasapiHata(h, kod, ileti); acilis = 2; CloseHandle(olay); return; }
    acilis = 1; HANDLE bek[2] = {dur_, olay}; int64_t sonOlay = simdiMs();
    for (;;) {
      const DWORD w = WaitForMultipleObjects(2, bek, FALSE, 500);
      if (w == WAIT_OBJECT_0) break;
      if (w == WAIT_OBJECT_0 + 1) sonOlay = simdiMs();
      else if (simdiMs() - sonOlay > 3000) { kod = "yanitYok"; ileti = "Ses çıkışı yanıt vermiyor."; break; }
      if (FAILED(h = doldur())) { wasapiHata(h, kod, ileti); break; }
      UINT64 kon = 0, q = 0; if (saat->GetPosition(&kon, &q) == S_OK && kon) saatKoy((double)kon * oran / (double)hiz, (int64_t)q);
    }
    c->Stop(); CloseHandle(olay);
  }
};
}
