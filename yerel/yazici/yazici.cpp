#include "disk.hpp"
#include <condition_variable>
#include <mutex>
#include <thread>
#include <deque>
#include <memory>
using namespace resona;

namespace {
struct Parca { std::wstring yol; int64_t bas; std::wstring gunluk; };
struct Kayip { int64_t bas, boy; };

Disk disk;
Halka halka;
Kanal* cikis = nullptr;
void yolla(const std::string& s) { cikis->cerceveYaz(s); }
void uyar(const char* kod, const std::string& ileti) { yolla(Yaz().s("t", "uyari").s("kod", kod).s("ileti", ileti).bitir()); }

struct Hedef {
  std::vector<Parca> parcalar;
  HANDLE h = INVALID_HANDLE_VALUE; Gunluk g;
  bool canli = false;
  int64_t yazilan = 0, bosaltilan = 0;
  uint32_t veriCrc = 0; std::string satir;
  size_t boslukYazilan = 0; int64_t boslukSon = 0;
  const Parca& son() const { return parcalar.back(); }
  void birak() { if (h != INVALID_HANDLE_VALUE) CloseHandle(h); h = INVALID_HANDLE_VALUE; g.kapat(); }
};

struct Kayit {
  std::string kimlik, neden, aygitAdi, basladi;
  Hedef ana, kopya; bool kopyaIstendi = false, yedegeGecti = false;
  std::wstring yedek, ilkKlasor;
  int64_t bas = -1;
  int64_t tepeKare = 0;
  bool bitirIstendi = false, durIstendi = false, yavasDendi = false; int64_t sonBosaltma = 0, sonDeneme = 0;
};
std::vector<float> tampon;

std::string simdiIso() { SYSTEMTIME t; GetSystemTime(&t); char b[40]; snprintf(b, sizeof b, "%04d-%02d-%02dT%02d:%02d:%02d.%03dZ", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, t.wMilliseconds); return b; }

std::wstring gunlukAdi(const std::wstring& wav) { return klasoru(wav) + L"\\" + govde(adi(wav)) + L".gunluk.jsonl"; }

bool parcaAc(Kayit& k, Hedef& t, const std::wstring& yol, const std::wstring& gunluk, int64_t bas, DWORD& hata) {
  HANDLE h = disk.yeni(yol, hata);
  if (h == INVALID_HANDLE_VALUE) return false;
  Gunluk g; Baslik b = baslikYap(halka.oran, halka.kanal, 0);
  bool ok = disk.yaz(h, yol, 0, b.b, (size_t)b.boy, hata) && g.yeni(disk, gunluk, hata) &&
    g.yaz(disk, Yaz().s("tur", "basla").s("kayit", k.kimlik).n("oran", halka.oran).n("kanal", halka.kanal).s("depo", "f32").n("veriBas", b.boy)
      .s("dosya", dar(adi(yol))).n("parca", (int64_t)t.parcalar.size() + 1).n("basKare", bas).b("kopya", &t == &k.kopya).s("aygit", k.aygitAdi).n("surec", GetCurrentProcessId()).s("zaman", simdiIso()).bitir(), hata);
  if (!ok) { const bool gv = g.acik(); g.kapat(); CloseHandle(h); DeleteFileW(yol.c_str()); if (gv) DeleteFileW(gunluk.c_str()); return false; }
  t.birak(); t.h = h; t.g = std::move(g); g = Gunluk();
  t.parcalar.push_back({yol, bas, gunluk}); t.yazilan = t.bosaltilan = bas; t.veriCrc = 0; t.satir.clear(); t.canli = true; t.boslukYazilan = 0; t.boslukSon = 0;
  return true;
}
bool yeniParca(Kayit& k, Hedef& t, const std::wstring& klasor, const std::wstring& ad, int64_t bas, DWORD& hata) {
  for (size_t n = t.parcalar.size() + 1, d = 0; d < 100; n++, d++) {
    std::wstring y = klasor + L"\\" + ad + L".p" + std::to_wstring(n) + L".wav";
    if (parcaAc(k, t, y, gunlukAdi(y), bas, hata)) return true;
    if (hata != ERROR_FILE_EXISTS && hata != ERROR_ALREADY_EXISTS) return false;
  }
  return false;
}

std::string parcaJson(const Hedef& t) {
  std::string s = "[";
  for (auto& p : t.parcalar) { if (s.size() > 1) s += ','; s += Yaz().s("yol", yolGoster(p.yol)).n("bas", p.bas).s("gunluk", yolGoster(p.gunluk)).bitir(); }
  return s + "]";
}
void durumYolla(const Kayit& k) {
  yolla(Yaz().s("t", "parcalar").ham("ana", parcaJson(k.ana)).ham("kopya", parcaJson(k.kopya)).b("kopyaCanli", k.kopya.canli).b("yedegeGecti", k.yedegeGecti).bitir());
}

bool satirYaz(Hedef& t, DWORD& hata) { if (!t.satir.empty() && !t.g.yaz(disk, t.satir, hata)) return false; t.satir.clear(); return true; }
bool ilerlet(Kayit& k, Hedef& t, int64_t son, DWORD& hata) {
  const int blok = halka.kanal * 4, vb = baslikBoyu(halka.kanal);
  while (t.yazilan < son) {
    if (!satirYaz(t, hata)) return false;
    const int64_t n = std::min<int64_t>(son - t.yazilan, halka.oran), dosya = t.yazilan - t.son().bas;
    int64_t yer = 0;
    halka.parca(k.bas + t.yazilan, n, [&](const float* p, int64_t m) { memcpy(tampon.data() + yer * halka.kanal, p, (size_t)(m * blok)); yer += m; });
    const size_t bayt = (size_t)(n * blok);
    if (!disk.yaz(t.h, t.son().yol, vb + dosya * blok, tampon.data(), bayt, hata)) return false;
    float tepe = 0; for (int64_t i = 0; i < n * halka.kanal; i++) tepe = std::max(tepe, std::fabs(tampon[(size_t)i]));
    uint32_t c = crc32(tampon.data(), bayt);
    t.veriCrc = crc32(tampon.data(), bayt, t.veriCrc); t.yazilan += n;
    t.satir = Yaz().s("tur", "blok").n("bas", dosya * blok).n("bayt", (int64_t)bayt).s("crc", onaltilik(c)).d("tepe", tepe).bitir();
  }
  return satirYaz(t, hata);
}
bool boslukSatiri(Hedef& t, int64_t bas, int64_t boy, DWORD& hata) { return t.g.yaz(disk, Yaz().s("tur", "bosluk").n("bas", bas).n("boy", boy).bitir(), hata); }
bool boslukYaz(Kayit& k, Hedef& t, DWORD& hata) {
  Denetim* d = halka.d; const uint32_t say = std::min(d->boslukSayisi.load(std::memory_order_acquire), BOSLUK_KAPASITE);
  for (size_t i = t.boslukYazilan; i < say; i++) {
    int64_t b = std::max(d->bosluk[i].bas.load() - k.bas, t.boslukSon), s = std::min(d->bosluk[i].bas.load() + d->bosluk[i].boy.load() - k.bas, t.yazilan);
    b = std::max(b, t.son().bas);
    if (s > b) { if (!boslukSatiri(t, b - t.son().bas, s - b, hata)) return false; t.boslukSon = s; }
    if (i + 1 < say) t.boslukYazilan = i + 1;
  }
  return true;
}
bool bosalt(Hedef& t, DWORD& hata) {
  Baslik b = baslikYap(halka.oran, halka.kanal, t.yazilan - t.son().bas);
  if (!disk.yaz(t.h, t.son().yol, 0, b.b, (size_t)b.boy, hata) || !disk.bosalt(t.h, t.son().yol, hata) || !t.g.bosalt(disk, hata)) return false;
  t.bosaltilan = t.yazilan; return true;
}
void onayla(Kayit& k) {
  int64_t o = k.ana.bosaltilan; if (k.kopya.canli) o = std::min(o, k.kopya.bosaltilan);
  if (k.bas >= 0 && k.bas + o > halka.d->onay.load()) halka.d->onay.store(k.bas + o, std::memory_order_release);
}

void anaHata(Kayit& k, DWORD hata) {
  const bool ilk = k.ana.canli; DWORD h3 = 0;
  if (ilk && k.ana.h != INVALID_HANDLE_VALUE && k.ana.yazilan > k.ana.bosaltilan) bosalt(k.ana, h3);
  k.ana.canli = false; k.ana.birak(); k.sonDeneme = simdiMs();
  if (ilk) uyar("diskHatasi", "Kayıt dosyasına yazılamadı: " + hataMetni(hata));
  if (k.ana.parcalar.size() > 1 && k.ana.bosaltilan == k.ana.son().bas) {
    DeleteFileW(k.ana.son().yol.c_str()); DeleteFileW(k.ana.son().gunluk.c_str()); k.ana.parcalar.pop_back();
  }
  const std::wstring ad = govde(adi(k.ana.parcalar.front().yol)); DWORD h2 = 0;
  const int64_t bas = k.ana.bosaltilan;
  auto kopyayaGec = [&] { std::swap(k.ana, k.kopya); k.kopya.canli = false; k.yedegeGecti = true; durumYolla(k); };
  if (k.kopya.canli && klasoru(k.kopya.son().yol) == k.yedek) return kopyayaGec();
  if (!k.yedek.empty() && klasoru(k.ana.son().yol) != k.yedek && yeniParca(k, k.ana, k.yedek, ad, bas, h2)) { k.yedegeGecti = true; durumYolla(k); return; }
  if (k.kopya.canli) return kopyayaGec();
  if (yeniParca(k, k.ana, k.ilkKlasor, ad, bas, h2) || (!k.yedek.empty() && yeniParca(k, k.ana, k.yedek, ad, bas, h2))) durumYolla(k);
}
void kopyaHata(Kayit& k, DWORD hata) {
  k.kopya.canli = false; k.kopya.birak();
  uyar("diskHatasi", "İkinci kopya yazılamıyor, kayıt ana klasörde sürüyor: " + hataMetni(hata)); durumYolla(k);
}
template <class F> bool dene(F f, DWORD& hata) {
  for (int i = 0;; i++) {
    if (f()) return true;
    if (i == 3 || (hata != ERROR_LOCK_VIOLATION && hata != ERROR_SHARING_VIOLATION && hata != ERROR_ACCESS_DENIED)) return false;
    Sleep(60);
  }
}

bool adim(Kayit& k, bool bitiyor) {
  Denetim* d = halka.d;
  if (k.bas < 0) { k.bas = d->kayitBas.load(std::memory_order_acquire); if (k.bas < 0) return bitiyor && d->kayitSon.load() < 0; }
  const int64_t kSon = d->kayitSon.load(std::memory_order_acquire), yaz = d->yaz.load(std::memory_order_acquire);
  const int64_t son = (kSon >= 0 ? std::min(kSon, yaz) : yaz) - k.bas;
  DWORD hata = 0;
  if (!k.ana.canli && simdiMs() - k.sonDeneme >= 500) anaHata(k, 0);
  const bool bosaltZamani = bitiyor || simdiMs() - k.sonBosaltma >= 1000;
  for (int i = 0; i < 4 && k.ana.canli; i++) {
    if (dene([&] { return ilerlet(k, k.ana, son, hata) && boslukYaz(k, k.ana, hata) && (!bosaltZamani || bosalt(k.ana, hata)); }, hata)) break;
    anaHata(k, hata);
  }
  if (k.kopya.canli && !dene([&] { return ilerlet(k, k.kopya, son, hata) && boslukYaz(k, k.kopya, hata) && (!bosaltZamani || bosalt(k.kopya, hata)); }, hata)) kopyaHata(k, hata);
  if (bosaltZamani) k.sonBosaltma = simdiMs();
  onayla(k);

  std::string tp; const int64_t ozetSon = std::min(k.ana.yazilan, k.tepeKare + 256 * 1500);
  for (; k.tepeKare + 256 <= ozetSon; k.tepeKare += 256) {
    float a = 1e9f, b = -1e9f;
    halka.parca(k.bas + k.tepeKare, 256, [&](const float* p, int64_t m) { for (int64_t i = 0; i < m; i++) { float x = p[i * halka.kanal]; a = std::min(a, x); b = std::max(b, x); } });
    char s[48]; snprintf(s, sizeof s, "%s%.4g,%.4g", tp.empty() ? "" : ",", a, b); tp += s;
  }
  yolla(Yaz().s("t", "ilerledi").n("kare", k.ana.yazilan).n("diskte", k.ana.bosaltilan).ham("tepeler", "[" + tp + "]").bitir());

  const int64_t geri = yaz - k.bas - k.ana.bosaltilan;
  if (geri > 6 * (int64_t)halka.oran && !k.yavasDendi) { k.yavasDendi = true; uyar("diskYavas", "Disk kayda yetişemiyor. Ses bellekte tutuluyor."); }
  if (!k.ana.canli && geri > 15 * (int64_t)halka.oran && !k.durIstendi) { k.durIstendi = true; yolla(Yaz().s("t", "durdur").bitir()); }
  return bitiyor && kSon >= 0 && k.ana.canli && k.ana.bosaltilan == son && kSon <= yaz && (!k.kopya.canli || k.kopya.bosaltilan == son);
}

std::vector<Kayip> bosluklar(const Kayit& k, int64_t kare) {
  std::vector<Kayip> v; Denetim* d = halka.d;
  const uint32_t say = std::min(d->boslukSayisi.load(std::memory_order_acquire), BOSLUK_KAPASITE);
  for (uint32_t i = 0; i < say; i++) { int64_t b = std::max<int64_t>(d->bosluk[i].bas.load() - k.bas, 0), s = std::min(d->bosluk[i].bas.load() + d->bosluk[i].boy.load() - k.bas, kare); if (s > b) v.push_back({b, s - b}); }
  return v;
}

std::vector<Kayip> birlesim(std::vector<Kayip> v) {
  std::sort(v.begin(), v.end(), [](const Kayip& a, const Kayip& b) { return a.bas < b.bas; }); std::vector<Kayip> o;
  for (auto& x : v) if (!o.empty() && x.bas <= o.back().bas + o.back().boy) o.back().boy = std::max(o.back().boy, x.bas + x.boy - o.back().bas); else o.push_back(x);
  return o;
}

std::string ozetle(const std::wstring& yol, const Hedef* t, bool& saglam) {
  DWORD hata = 0; HANDLE h = disk.okumaya(yol, hata); saglam = false;
  if (h == INVALID_HANDLE_VALUE) return {};
  Sha256 s; std::vector<uint8_t> b(1 << 20); int64_t konum = 0; uint32_t c = 0; const int vb = baslikBoyu(halka.kanal);
  int64_t kalan = t ? (t->yazilan - t->son().bas) * halka.kanal * 4 : 0;
  for (;;) {
    size_t n = 0; if (!disk.oku(h, yol, konum, b.data(), b.size(), hata, &n)) { CloseHandle(h); return {}; }
    if (!n) break;
    s.ekle(b.data(), n); size_t atla = konum == 0 ? std::min<size_t>((size_t)vb, n) : 0; const size_t m = (size_t)std::min<int64_t>(kalan, (int64_t)(n - atla)); c = crc32(b.data() + atla, m, c); kalan -= (int64_t)m; konum += (int64_t)n;
  }
  CloseHandle(h); saglam = !t || (!kalan && c == t->veriCrc && (t->yazilan > t->son().bas || konum <= vb)); return s.bitir();
}
void muhurle(const std::wstring& yol) { DWORD o = GetFileAttributesW(yol.c_str()); if (o != INVALID_FILE_ATTRIBUTES) SetFileAttributesW(yol.c_str(), o | FILE_ATTRIBUTE_READONLY); }

int64_t parcaSonu(const Hedef& t, size_t i, int64_t kare) { return i + 1 < t.parcalar.size() ? t.parcalar[i + 1].bas : std::min(kare, t.bosaltilan); }
void turetilmisiSil(Hedef& t) { t.birak(); for (auto& p : t.parcalar) { DeleteFileW(p.yol.c_str()); DeleteFileW(p.gunluk.c_str()); } t.parcalar.clear(); }

bool birlestir(Kayit& k, int64_t kare, Hedef& yeni, const std::vector<Kayip>& bos, std::vector<Kayip>& kayip) {
  const int blok = halka.kanal * 4, vb = baslikBoyu(halka.kanal);
  const std::wstring kls = klasoru(k.ana.son().yol), ad = govde(adi(k.ana.parcalar.front().yol));
  DWORD hata = 0; bool acildi = false;
  for (int i = 1; i < 50 && !acildi; i++) {
    std::wstring y = kls + L"\\" + ad + L".birlesik" + (i > 1 ? std::to_wstring(i) : L"") + L".wav";
    acildi = parcaAc(k, yeni, y, gunlukAdi(y), 0, hata);
    if (!acildi && hata != ERROR_FILE_EXISTS && hata != ERROR_ALREADY_EXISTS) break;
  }
  if (!acildi) return false;
  struct Acik { const Parca* p; int64_t son; HANDLE h; };
  std::vector<Acik> kaynak;
  for (Hedef* t : {&k.ana, &k.kopya}) for (size_t i = 0; i < t->parcalar.size(); i++) {
    const int64_t s = parcaSonu(*t, i, kare);
    if (s > t->parcalar[i].bas) kaynak.push_back({&t->parcalar[i], s, disk.okumaya(t->parcalar[i].yol, hata)});
  }
  bool tamam = true;
  for (auto& b : bos) tamam = tamam && boslukSatiri(yeni, b.bas, b.boy, hata);
  for (int64_t n = 0; n < kare && tamam;) {
    int64_t m = std::min<int64_t>(kare - n, halka.oran); bool okundu = false;
    for (auto& a : kaynak) if (a.p->bas > n) m = std::min(m, a.p->bas - n); else if (a.son > n) m = std::min(m, a.son - n);
    const size_t bayt = (size_t)(m * blok);
    for (auto& a : kaynak) {
      if (a.h == INVALID_HANDLE_VALUE || a.p->bas > n || a.son < n + m) continue;
      if (disk.oku(a.h, a.p->yol, vb + (n - a.p->bas) * blok, tampon.data(), bayt, hata)) { okundu = true; break; }
    }
    if (!okundu) { memset(tampon.data(), 0, bayt); if (!kayip.empty() && kayip.back().bas + kayip.back().boy == n) kayip.back().boy += m; else kayip.push_back({n, m}); }
    float tepe = 0; for (int64_t i = 0; i < m * halka.kanal; i++) tepe = std::max(tepe, std::fabs(tampon[(size_t)i]));
    tamam = disk.yaz(yeni.h, yeni.son().yol, vb + n * blok, tampon.data(), bayt, hata) &&
      yeni.g.yaz(disk, Yaz().s("tur", "blok").n("bas", n * blok).n("bayt", (int64_t)bayt).s("crc", onaltilik(crc32(tampon.data(), bayt))).d("tepe", tepe).bitir(), hata);
    yeni.veriCrc = crc32(tampon.data(), bayt, yeni.veriCrc); n += m; yeni.yazilan = n;
  }
  for (auto& a : kaynak) if (a.h != INVALID_HANDLE_VALUE) CloseHandle(a.h);
  for (auto& b : kayip) tamam = tamam && boslukSatiri(yeni, b.bas, b.boy, hata);
  if (tamam && bosalt(yeni, hata)) return true;
  turetilmisiSil(yeni); return false;
}
bool dosyaKopyala(Kayit& k, const std::wstring& kaynak, Hedef& t, int64_t kare, const std::vector<Kayip>& bos) {
  const int blok = halka.kanal * 4, vb = baslikBoyu(halka.kanal); DWORD hata = 0;
  const std::wstring y = klasoru(k.kopya.son().yol) + L"\\" + adi(kaynak);
  if (!parcaAc(k, t, y, gunlukAdi(y), 0, hata)) return false;
  HANDLE h = disk.okumaya(kaynak, hata); bool ok = h != INVALID_HANDLE_VALUE;
  for (auto& b : bos) ok = ok && boslukSatiri(t, b.bas, b.boy, hata);
  for (int64_t n = 0; n < kare && ok;) {
    const int64_t m = std::min<int64_t>(kare - n, halka.oran); const size_t bayt = (size_t)(m * blok);
    ok = disk.oku(h, kaynak, vb + n * blok, tampon.data(), bayt, hata) && disk.yaz(t.h, y, vb + n * blok, tampon.data(), bayt, hata) &&
      t.g.yaz(disk, Yaz().s("tur", "blok").n("bas", n * blok).n("bayt", (int64_t)bayt).s("crc", onaltilik(crc32(tampon.data(), bayt))).bitir(), hata);
    t.veriCrc = crc32(tampon.data(), bayt, t.veriCrc); n += m; t.yazilan = n;
  }
  if (h != INVALID_HANDLE_VALUE) CloseHandle(h);
  if (ok && bosalt(t, hata)) return true;
  turetilmisiSil(t); return false;
}

void bitirSatiri(Hedef& t, int64_t kare, const std::string& sha, const std::string& neden, const std::string& birlesik) {
  DWORD hata = 0; Yaz y; y.s("tur", "bitti").n("kare", kare).s("sha256", sha).s("neden", neden);
  if (!birlesik.empty()) y.s("birlesik", birlesik.substr(birlesik.find_last_of("\\/") + 1));
  t.g.yaz(disk, y.bitir(), hata); t.g.bosalt(disk, hata); t.g.kapat();
}
void parcalariKapat(Hedef& t, int64_t kare, const std::string& neden, const std::string& birlesik, const std::vector<std::wstring>& haric = {}) {
  for (size_t i = 0; i < t.parcalar.size(); i++) {
    const Parca& p = t.parcalar[i]; if (std::find(haric.begin(), haric.end(), p.yol) != haric.end()) continue;
    bool saglam; std::string sha = ozetle(p.yol, nullptr, saglam);
    if (sha.empty()) continue;
    DWORD hata = 0; Hedef x;
    if (x.g.surdur(disk, p.gunluk, hata)) bitirSatiri(x, std::max<int64_t>(0, parcaSonu(t, i, kare) - p.bas), sha, neden, birlesik);
    muhurle(p.yol);
  }
}

int64_t dosyaKaresi(const std::wstring& yol) {
  DWORD hata = 0; HANDLE h = disk.okumaya(yol, hata); if (h == INVALID_HANDLE_VALUE) return 0;
  const int vb = baslikBoyu(halka.kanal), blok = halka.kanal * 4; uint8_t b[104]; LARGE_INTEGER boy; int64_t n = 0;
  if (GetFileSizeEx(h, &boy) && disk.oku(h, yol, 0, b, (size_t)vb, hata)) {
    if (!memcmp(b, "RF64", 4)) memcpy(&n, b + 36, 8); else { uint32_t v; memcpy(&v, b + vb - 4, 4); n = v / (uint32_t)blok; }
    n = std::clamp<int64_t>(n, 0, (boy.QuadPart - vb) / blok);
  }
  CloseHandle(h); return n;
}

struct Bitmis { std::wstring yol, gunluk; int64_t bas, kare; std::string sha; std::vector<Kayip> bos; };
std::string bosJson(const std::vector<Kayip>& v, size_t& hak) {
  std::string s = "["; for (auto& x : v) { if (!hak) break; hak--; if (s.size() > 1) s += ','; s += Yaz().n("bas", x.bas).n("boy", x.boy).bitir(); } return s + "]";
}
void bittiYolla(const Kayit& k, const std::vector<Bitmis>& d, const std::string& neden, const std::string& kopyaYol, const std::string& kopyaSha) {
  size_t hak = 1500, say = 0; for (auto& x : d) say += x.bos.size();
  const std::string ilkBos = bosJson(d[0].bos, hak); std::string ek = "[";
  for (size_t i = 1; i < d.size(); i++) { if (i > 1) ek += ','; ek += Yaz().s("yol", yolGoster(d[i].yol)).n("basKare", d[i].bas).n("kare", d[i].kare).s("sha256", d[i].sha).ham("bosluklar", bosJson(d[i].bos, hak)).bitir(); }
  if (say > 1500) uyar("bosluk", "Bu tekrarda çok fazla boşluk var; ilk 1500'ü listelendi.");
  yolla(Yaz().s("t", "bitti").s("yol", yolGoster(d[0].yol)).sBos("kopyaYol", kopyaYol).n("basKare", d[0].bas).n("kare", d[0].kare).s("sha256", d[0].sha).sBos("kopyaSha256", kopyaSha)
    .ham("bosluklar", ilkBos).ham("ekParcalar", ek + "]").b("yedegeGecti", k.yedegeGecti).s("neden", neden).bitir());
}
void tamamla(const Bitmis& d, const std::string& neden) { muhurle(d.yol); DWORD hata = 0; Hedef x; if (!d.sha.empty() && x.g.surdur(disk, d.gunluk, hata)) bitirSatiri(x, d.kare, d.sha, neden, {}); }

void parcaliBitir(Kayit& k, int64_t kare, const std::string& neden, const std::vector<Kayip>& bos) {
  std::vector<Bitmis> d; std::vector<std::wstring> alinan; bool eksik = false;
  auto al = [&](Hedef& t, size_t i) {
    const Parca& p = t.parcalar[i]; if (std::find(alinan.begin(), alinan.end(), p.yol) != alinan.end()) return true;
    bool saglam; Bitmis b{p.yol, p.gunluk, p.bas, dosyaKaresi(p.yol), ozetle(p.yol, i + 1 == t.parcalar.size() && t.yazilan > p.bas ? &t : nullptr, saglam), {}};
    if (b.sha.empty() || !saglam || b.kare < parcaSonu(t, i, kare) - p.bas) return false;
    for (auto& x : bos) { const int64_t u = std::max(x.bas, b.bas), v = std::min(x.bas + x.boy, b.bas + b.kare); if (v > u) b.bos.push_back({u - b.bas, v - u}); }
    alinan.push_back(p.yol); d.push_back(std::move(b)); return true;
  };
  for (size_t i = 0; i < k.ana.parcalar.size(); i++) {
    const int64_t b = k.ana.parcalar[i].bas, s = parcaSonu(k.ana, i, kare); if (s <= b) continue;
    bool ok = al(k.ana, i);
    for (size_t j = 0; j < k.kopya.parcalar.size() && !ok; j++) if (k.kopya.parcalar[j].bas <= b && parcaSonu(k.kopya, j, kare) >= s) ok = al(k.kopya, j);
    if (!ok) eksik = true;
  }
  if (d.empty()) { const Parca& p = k.ana.parcalar.front(); bool x; d.push_back({p.yol, p.gunluk, p.bas, std::min(dosyaKaresi(p.yol), parcaSonu(k.ana, 0, kare) - p.bas), ozetle(p.yol, nullptr, x), {}}); alinan.push_back(p.yol); }
  if (eksik) uyar("diskHatasi", "Kaydın bir bölümü doğrulanamadı ve tekrara konmadı. Dosyası duruyor.");
  else if (d.size() > 1) uyar("diskHatasi", "Kayıt tek dosyada birleştirilemedi, " + std::to_string(d.size()) + " parça hâlinde duruyor. Ses eksilmedi.");
  for (auto& x : d) tamamla(x, neden);
  const std::string yer = eksik ? "" : yolGoster(d[0].yol);
  parcalariKapat(k.ana, kare, neden, yer, alinan); parcalariKapat(k.kopya, kare, neden, yer, alinan);
  bittiYolla(k, d, neden, {}, {});
}

void bitir(Kayit& k) {
  const int64_t kare = k.ana.bosaltilan;
  const std::string neden = k.ana.canli ? k.neden : "disk";
  std::vector<Kayip> bos = k.bas >= 0 ? birlesim(bosluklar(k, kare)) : std::vector<Kayip>();
  Hedef birlesik, kopya2; Hedef *son = nullptr, *kopya = nullptr; std::string sha, kopyaSha; bool saglam = false, kopyaSaglam = false;
  k.ana.birak(); k.kopya.birak();
  if (k.ana.parcalar.size() == 1) { sha = ozetle(k.ana.son().yol, &k.ana, saglam); son = &k.ana; }
  else {
    std::vector<Kayip> kayip;
    if (birlestir(k, kare, birlesik, bos, kayip)) {
      birlesik.birak(); sha = ozetle(birlesik.son().yol, &birlesik, saglam);
      if (saglam) {
        son = &birlesik; bos.insert(bos.end(), kayip.begin(), kayip.end()); bos = birlesim(bos);
        if (!kayip.empty()) uyar("diskHatasi", "Kaydın bir bölümü bozulan diskten okunamadı. Yeri sessizlikle dolduruldu ve işaretlendi.");
      } else turetilmisiSil(birlesik);
    }
  }
  if (k.kopya.canli && k.kopya.parcalar.size() == 1) {
    kopyaSha = ozetle(k.kopya.son().yol, &k.kopya, kopyaSaglam); kopyaSaglam = kopyaSaglam && k.kopya.bosaltilan == kare;
    if (!kopyaSaglam) uyar("diskHatasi", "İkinci kopya doğrulanamadı.");
    else if (!saglam) { son = &k.kopya; sha = kopyaSha; saglam = true; k.yedegeGecti = true; uyar("diskHatasi", "Asıl kayıt dosyası doğrulanamadı; sağlam olan ikinci kopya kullanılıyor."); }
    else kopya = &k.kopya;
  } else if (k.kopya.canli && son == &birlesik && dosyaKopyala(k, son->son().yol, kopya2, kare, bos)) {
    kopya2.birak(); kopyaSha = ozetle(kopya2.son().yol, &kopya2, kopyaSaglam); if (kopyaSaglam) kopya = &kopya2; else turetilmisiSil(kopya2);
  }
  if (!son) return parcaliBitir(k, kare, neden, bos);
  int64_t dosyada = kare; if (!saglam) { uyar("diskHatasi", "Kayıt dosyası geri okunduğunda doğrulanamadı."); dosyada = dosyaKaresi(son->son().yol); }

  auto yaz = [&](Hedef& t, const std::string& s) { Bitmis d{t.son().yol, t.son().gunluk, 0, dosyada, s, {}}; tamamla(d, neden); return d; };
  Bitmis d = yaz(*son, sha); d.bos = std::move(bos); std::string kopyaYol;
  if (kopya) { yaz(*kopya, kopyaSha); kopyaYol = yolGoster(kopya->son().yol); } else kopyaSha.clear();
  const std::string yer = saglam ? yolGoster(d.yol) : "";
  if (son != &k.ana) parcalariKapat(k.ana, kare, neden, yer);
  if (son != &k.kopya && kopya != &k.kopya) parcalariKapat(k.kopya, kare, neden, yer);
  bittiYolla(k, {d}, neden, kopyaYol, kopyaSha);
}

bool ac(const Json& j, Kayit& k, std::string& kod, std::string& ileti) {
  k.kimlik = j.yazi("kayit"); k.aygitAdi = j.yazi("aygit");
  const std::wstring yol = yolHazirla(j.yazi("yol")), gunluk = yolHazirla(j.yazi("gunlukYol"));
  const std::wstring kopya = j.yaziMi("kopyaYol") ? yolHazirla(j.yazi("kopyaYol")) : L"";
  if (j.yaziMi("yedekKlasor")) { k.yedek = yolHazirla(j.yazi("yedekKlasor")); while (!k.yedek.empty() && k.yedek.back() == L'\\') k.yedek.pop_back(); }
  kod = "yolGecersiz"; ileti = "Kayıt yolu geçersiz.";
  if (yol.empty() || gunluk.empty() || yol == gunluk || (j.yaziMi("kopyaYol") && (kopya.empty() || kopya == yol)) || (j.yaziMi("yedekKlasor") && k.yedek.empty())) return false;
  k.kopyaIstendi = !kopya.empty(); k.ilkKlasor = klasoru(yol);
#ifdef RESONA_SINAMA
  disk.bozuk = ortam("RESONA_DISK_HEDEF") == "kopya" ? klasoru(kopya) : k.ilkKlasor;
#endif
  DWORD hata = 0; const Json* devam = j.al("devam");
  if (devam && devam->tur == Json::Nesne) {
    k.bas = halka.d->kayitBas.load(std::memory_order_acquire);
    auto al = [&](const char* ad, Hedef& t) { if (auto* d = devam->al(ad)) for (auto& p : d->dizi) { int64_t b = 0; std::wstring y = yolHazirla(p.yazi("yol")); if (y.empty() || !p.tam("bas", 0, 1LL << 53, b)) continue; std::wstring g = yolHazirla(p.yazi("gunluk")); t.parcalar.push_back({y, b, g.empty() ? gunlukAdi(y) : g}); } };
    al("ana", k.ana); al("kopya", k.kopya);
    k.yedegeGecti = devam->mantik("yedegeGecti"); devam->tam("tepeKare", 0, 1LL << 53, k.tepeKare);
    const int64_t bas = k.bas < 0 ? 0 : halka.d->onay.load(std::memory_order_acquire) - k.bas;
    const std::wstring ad = govde(adi(yol));
    k.ana.bosaltilan = k.kopya.bosaltilan = bas;
    const std::wstring kls = k.ana.parcalar.empty() ? k.ilkKlasor : klasoru(k.ana.son().yol);
    if (!yeniParca(k, k.ana, kls, ad, bas, hata)) {
      if (k.ana.parcalar.empty()) k.ana.parcalar.push_back({yol, 0, gunluk});
      k.ana.canli = false; k.ana.bosaltilan = bas; k.sonDeneme = 0;
    }
    if (k.kopyaIstendi && devam->mantik("kopyaCanli")) { if (!yeniParca(k, k.kopya, klasoru(kopya), govde(adi(kopya)), bas, hata)) { k.kopya.canli = false; k.kopya.bosaltilan = bas; } }
    durumYolla(k); return true;
  }
  if (!parcaAc(k, k.ana, yol, gunluk, 0, hata)) {
    const bool var = hata == ERROR_FILE_EXISTS || hata == ERROR_ALREADY_EXISTS;
    kod = var ? "dosyaVar" : "dosyaAcilamadi"; ileti = var ? "Bu adla bir kayıt dosyası zaten var." : "Kayıt dosyası açılamadı: " + hataMetni(hata); return false;
  }
  if (k.kopyaIstendi && !parcaAc(k, k.kopya, kopya, gunlukAdi(kopya), 0, hata)) uyar("diskHatasi", "İkinci kopya açılamadı, kayıt tek dosyaya yazılıyor: " + hataMetni(hata));
  durumYolla(k); return true;
}
}

int main(int argc, char** argv) {
  sertlestir();
  HANDLE gir = GetStdHandle(STD_INPUT_HANDLE), cik = GetStdHandle(STD_OUTPUT_HANDLE);
  if (argc != 5 || !boruMu(gir) || !boruMu(cik)) return 2;
  HANDLE bolum = (HANDLE)(uintptr_t)strtoull(argv[1], nullptr, 10), aygit = (HANDLE)(uintptr_t)strtoull(argv[2], nullptr, 10);
  const int oran = atoi(argv[3]), kanal = atoi(argv[4]);
  if (!oranGecerli(oran) || kanal < 1 || kanal > EN_COK_KANAL || !halka.bagla(bolum, oran, kanal) || halka.d->sihir != HALKA_SIHIR) return 3;
  tampon.resize((size_t)oran * (size_t)kanal);
  SetPriorityClass(GetCurrentProcess(), ABOVE_NORMAL_PRIORITY_CLASS);
  Kanal giris(gir), cikisK(cik); cikis = &cikisK;

  std::mutex m; std::deque<Json> gelen; bool kapandi = false; HANDLE uyandir = CreateEventW(nullptr, FALSE, FALSE, nullptr);
  std::thread([&] {
    for (;;) {
      Json j; const bool ok = giris.cerceveOku(j) == Kanal::Tamam;
      { std::lock_guard<std::mutex> l(m); if (ok) gelen.push_back(std::move(j)); else kapandi = true; }
      SetEvent(uyandir); if (!ok) return;
    }
  }).detach();

  std::unique_ptr<Kayit> k; bool aygitGitti = false; int64_t sonra = simdiMs(), vazgec = 0, sonKare = -1;
  for (;;) {
    HANDLE b[2] = {uyandir, aygit};
    if (!aygitGitti) WaitForMultipleObjects(2, b, FALSE, (DWORD)std::clamp<int64_t>(sonra - simdiMs(), 0, 100)); else Sleep(5);
    std::deque<Json> is; bool kap;
    { std::lock_guard<std::mutex> l(m); is.swap(gelen); kap = kapandi; }
    for (auto& j : is) {
      const std::string t = j.yazi("t");
      if (t == "ac" && !k) {
        k = std::make_unique<Kayit>(); std::string kod, ileti;
        if (ac(j, *k, kod, ileti)) { yolla(Yaz().s("t", "acildi").b("tamam", true).bitir()); k->sonBosaltma = sonra = simdiMs(); }
        else { yolla(Yaz().s("t", "acildi").b("tamam", false).s("kod", kod).s("ileti", ileti).bitir()); k.reset(); }
      } else if (t == "bitir" && k) { k->bitirIstendi = true; k->neden = j.yazi("neden"); sonra = simdiMs(); }
    }
    if (!aygitGitti && (kap || WaitForSingleObject(aygit, 0) == WAIT_OBJECT_0)) {
      if (!k) return 0;
      WaitForSingleObject(aygit, 3000);
      aygitGitti = true;
      if (!k->bitirIstendi) { k->bitirIstendi = true; k->neden = "aygitOldu"; }
      if (halka.d->kayitBas.load() >= 0 && halka.d->kayitSon.load() < 0) halka.d->kayitSon.store(halka.d->yaz.load());
    }
    if (k && (simdiMs() >= sonra || aygitGitti)) {
      sonra = std::max(sonra + 100, simdiMs());
      const bool tam = adim(*k, k->bitirIstendi);
      if (k->bitirIstendi && !tam && (!vazgec || k->ana.bosaltilan != sonKare)) { vazgec = simdiMs() + 6000; sonKare = k->ana.bosaltilan; }
      if (tam || (k->bitirIstendi && simdiMs() > vazgec)) { bitir(*k); k.reset(); vazgec = 0; }
    }
    if (!k && aygitGitti) return 0;
  }
}
