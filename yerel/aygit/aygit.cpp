#include "giris.hpp"
#ifdef RESONA_SINAMA
#include "sahte-asio.hpp"
#endif
#include "boru.hpp"
#include <condition_variable>
#include <functional>
#include <mmsystem.h>
using namespace resona;

namespace {
constexpr int SURUCU_DONDU = 5, HAZIR_BEKLE_MS = 4000, HAZIR_TUT_MS = 8000;
struct Ileti { enum Tur { Komut, Bozuk, AnaGitti, YaziciOlay, YaziciOldu } tur; Json j; uint32_t kusak = 0; };
class Posta {
  std::mutex m; std::condition_variable c; std::deque<Ileti> q;
public:
  void koy(Ileti i) { { std::lock_guard<std::mutex> l(m); q.push_back(std::move(i)); } c.notify_one(); }
  bool al(Ileti& i, int ms) { std::unique_lock<std::mutex> l(m); if (!c.wait_for(l, std::chrono::milliseconds(ms), [&] { return !q.empty(); })) return false; i = std::move(q.front()); q.pop_front(); return true; }
} posta;

class Cikti {
  std::mutex m; std::condition_variable c; std::deque<std::string> q; bool yaziyor = false; Kanal k;
public:
  explicit Cikti(HANDLE h) : k(h) { std::thread([this] { for (;;) { std::string s; { std::unique_lock<std::mutex> l(m); yaziyor = false; c.wait(l, [&] { return !q.empty(); }); s = std::move(q.front()); q.pop_front(); yaziyor = true; } k.cerceveYaz(s); } }).detach(); }
  void yaz(std::string s, bool gecici = false) { { std::lock_guard<std::mutex> l(m); if (gecici && q.size() > 64) return; q.push_back(std::move(s)); } c.notify_one(); }
  void bosalt(int ms) { for (int64_t son = simdiMs() + ms; simdiMs() < son; Sleep(2)) { std::lock_guard<std::mutex> l(m); if (q.empty() && !yaziyor) return; } }
} *cikti;

void yanit(int64_t no, bool tamam, const std::string& kod = {}, const std::string& ileti = {}) {
  Yaz y; y.s("t", "yanit").n("no", no).b("tamam", tamam); if (!tamam) y.s("kod", kod).s("ileti", ileti); cikti->yaz(y.bitir());
}
void uyari(const std::string& kod, const std::string& ileti) { cikti->yaz(Yaz().s("t", "uyari").s("kod", kod).s("ileti", ileti).bitir()); }

class Yazici {
public:
  HANDLE surec = nullptr; std::unique_ptr<Kanal> gonder; HANDLE hG = nullptr; uint32_t kusak = 0;
  bool baslat(HANDLE bolum, int oran, int kanal) {
    birak(); static uint32_t sayac = 0; kusak = ++sayac;
    SECURITY_ATTRIBUTES sa{sizeof sa, nullptr, TRUE}; HANDLE ig = nullptr, iy = nullptr, og = nullptr, oy = nullptr, ben = nullptr;
    if (!CreatePipe(&ig, &iy, &sa, 1 << 16) || !CreatePipe(&og, &oy, &sa, 1 << 16)) return false;
    SetHandleInformation(iy, HANDLE_FLAG_INHERIT, 0); SetHandleInformation(og, HANDLE_FLAG_INHERIT, 0);
    DuplicateHandle(GetCurrentProcess(), GetCurrentProcess(), GetCurrentProcess(), &ben, SYNCHRONIZE, TRUE, 0);
    wchar_t yol[32768]; DWORD n = GetModuleFileNameW(nullptr, yol, 32768); std::wstring exe(yol, n); exe = exe.substr(0, exe.rfind(L'\\') + 1) + L"resona-yazici.exe";
    std::wstring ks = L"\"" + exe + L"\" " + std::to_wstring((uintptr_t)bolum) + L" " + std::to_wstring((uintptr_t)ben) + L" " + std::to_wstring(oran) + L" " + std::to_wstring(kanal);
    HANDLE liste[4] = {ig, oy, bolum, ben}; SIZE_T b = 0; InitializeProcThreadAttributeList(nullptr, 1, 0, &b); std::vector<uint8_t> a(b); auto* l = (LPPROC_THREAD_ATTRIBUTE_LIST)a.data();
    InitializeProcThreadAttributeList(l, 1, 0, &b); UpdateProcThreadAttribute(l, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, liste, sizeof liste, nullptr, nullptr);
    STARTUPINFOEXW si{}; si.StartupInfo.cb = sizeof si; si.StartupInfo.dwFlags = STARTF_USESTDHANDLES; si.StartupInfo.hStdInput = ig; si.StartupInfo.hStdOutput = oy; si.lpAttributeList = l;
    PROCESS_INFORMATION pi{}; const BOOL ok = CreateProcessW(exe.c_str(), ks.data(), nullptr, nullptr, TRUE, EXTENDED_STARTUPINFO_PRESENT | CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT, nullptr, nullptr, &si.StartupInfo, &pi);
    DeleteProcThreadAttributeList(l); CloseHandle(ig); CloseHandle(oy); CloseHandle(ben);
    if (!ok) { CloseHandle(iy); CloseHandle(og); return false; }
    CloseHandle(pi.hThread); surec = pi.hProcess; hG = iy; gonder = std::make_unique<Kanal>(iy);
    std::thread([og, k = kusak] { { Kanal o(og); for (;;) { Json j; if (o.cerceveOku(j) != Kanal::Tamam) break; posta.koy({Ileti::YaziciOlay, std::move(j), k}); } } CloseHandle(og); posta.koy({Ileti::YaziciOldu, {}, k}); }).detach();
    return true;
  }
  void yolla(const std::string& s) { if (gonder) gonder->cerceveYaz(s); }
  void birak() { gonder.reset(); if (hG) CloseHandle(hG); hG = nullptr; if (surec) CloseHandle(surec); surec = nullptr; }
};

struct Kayit {
  int64_t no; std::string kimlik, yol, gunlukYol, kopyaYol, yedekKlasor, neden, parcalar; std::vector<std::pair<std::string, int64_t>> anaParca; bool acildi = false, basladi = false, bitirYollandi = false, calmaVardi = false; int64_t calmaNesli = -1;
  int64_t tepeSay = 0, basMs = 0, durMs = 0, diskte = 0; int olum = 0;
  std::string ac(const std::string& aygit) const {
    Yaz y; y.s("t", "ac").s("kayit", kimlik).s("yol", yol).s("gunlukYol", gunlukYol).sBos("kopyaYol", kopyaYol).sBos("yedekKlasor", yedekKlasor).s("aygit", aygit);
    if (acildi) y.ham("devam", "{" + (parcalar.empty() ? std::string("\"ana\":[],\"kopya\":[]") : parcalar) + ",\"tepeKare\":" + std::to_string(tepeSay * 256) + "}");
    return y.bitir();
  }
};

class Program {
  std::unique_ptr<Cikis> cikis; std::unique_ptr<Boru> boru; std::unique_ptr<Giris> giris; HANDLE bolum = nullptr; Yazici yazici; std::unique_ptr<Kayit> kayit;
  int64_t cikisNo = -1, girisNo = -1, sonSaat = 0; bool anaVar = true; DWORD anaPid; int yaziciOlum = 0; bool uyanik = false; int64_t sonBosluk = 0;

  void girisBirak() {
    if (hazirlaNo >= 0) { yanit(hazirlaNo, false, "girisYok", "Mikrofon hazır değil."); hazirlaNo = -1; }
    if (girisNo >= 0) { yanit(girisNo, false, "iptal", "Giriş kapatıldı."); girisNo = -1; }
    if (giris) { giris->durdur(); yazici.birak(); giris->halka.coz(); giris.reset(); }
    if (bolum) CloseHandle(bolum);
    bolum = nullptr;
  }
  void cikisBirak() { if (cikisNo >= 0) { yanit(cikisNo, false, "iptal", "Çıkış kapatıldı."); cikisNo = -1; } boru.reset(); cikis.reset(); }

  void girisAc(int64_t no, const Json& j) {
    if (kayit) return yanit(no, false, "kayitVar", "Kayıt sürerken mikrofon değiştirilemez.");
    int64_t oran; const std::string kip = j.yazi("kip"); std::vector<int> kanal;
    if (auto* k = j.al("kanallar")) for (auto& x : k->dizi) { if (x.tur != Json::Sayi || x.s < 0 || x.s > 63 || std::floor(x.s) != x.s || kanal.size() >= (size_t)EN_COK_KANAL) return yanit(no, false, "gecersiz", "Kanal listesi geçersiz."); kanal.push_back((int)x.s); }
    if (!j.tam("oran", 1, 1000000, oran) || !oranGecerli(oran) || kanal.empty() || (kip != "paylasimli" && kip != "ozel" && kip != "asio" && kip != "sahte")) return yanit(no, false, "gecersiz", "Giriş ayarı geçersiz.");
    girisBirak();
    if (kip == "asio" && asioBekleyen().sure() >= 0) return yanit(no, false, "surucuDondu", "ASIO sürücüsü yanıt vermiyor.");
    const int64_t kap = oran * HALKA_SANIYE; const uint64_t boy = Halka::boy(kap, (int)kanal.size());
    SECURITY_ATTRIBUTES sa{sizeof sa, nullptr, TRUE}; bolum = CreateFileMappingW(INVALID_HANDLE_VALUE, &sa, PAGE_READWRITE, (DWORD)(boy >> 32), (DWORD)boy, nullptr);
    auto g = std::make_unique<Giris>(j.yazi("id"), kip, (int)oran, kanal); int64_t ip = 0; if (j.tam("arabellek", 1, 1 << 16, ip)) g->arabellekIpucu = (int)ip;
    if (j.tam("oneri", 1, 1 << 16, ip)) g->oneriIpucu = (int)ip;
    if (!bolum || !g->halka.bagla(bolum, (int)oran, (int)kanal.size())) { if (bolum) CloseHandle(bolum); bolum = nullptr; return yanit(no, false, "bellek", "Kayıt için bellek ayrılamadı."); }
    memset(g->halka.d, 0, boy);
    g->halka.d->sihir = HALKA_SIHIR; g->halka.d->surum = 1; g->halka.d->kayitBas = -1; g->halka.d->kayitSon = -1;
    if (!yazici.baslat(bolum, (int)oran, (int)kanal.size())) { g->halka.coz(); CloseHandle(bolum); bolum = nullptr; return yanit(no, false, "yaziciYok", "Kayıt yazıcısı başlatılamadı: " + hataMetni(GetLastError())); }
    yaziciOlum = 0; giris = std::move(g); girisNo = no; giris->baslat();
  }
  void cikisAc(int64_t no, const Json& j) {
    int64_t oran; const std::string kip = j.yazi("kip");
    if (!j.tam("oran", 1, 1000000, oran) || !oranGecerli(oran) || (kip != "paylasimli" && kip != "sahte")) return yanit(no, false, "gecersiz", "Çıkış ayarı geçersiz.");
    cikisBirak(); cikis = std::make_unique<Cikis>(j.yazi("id"), kip == "sahte", (int)oran); boru = std::make_unique<Boru>(*cikis, anaPid);
    if (!boru->ac(j.yazi("boru"), j.yazi("sir"))) { boru.reset(); cikis.reset(); return yanit(no, false, "boru", "Ses borusu açılamadı."); }
    cikis->kayitta = kayit != nullptr; cikisNo = no; cikis->baslat();
  }
  void kayitBasla(int64_t no, const Json& j) {
    if (kayit) return yanit(no, false, "kayitVar", "Önceki kayıt henüz kapanmadı.");
    if (!giris || giris->acilis != 1 || giris->bitti) return yanit(no, false, "girisYok", "Mikrofon hazır değil.");
    giris->tut(1000); if (giris->yenileniyor) { giris->tutma(); return yanit(no, false, "girisYok", "Mikrofon hazır değil."); }
    if (j.yazi("kayit").empty() || j.yazi("kayit").size() > 64 || !j.yaziMi("yol") || !j.yaziMi("gunlukYol")) return yanit(no, false, "gecersiz", "Kayıt isteği geçersiz.");
    if (!yazici.surec && !(yazici.baslat(bolum, giris->oran, (int)giris->kanallar.size()))) return yanit(no, false, "yaziciYok", "Kayıt yazıcısı başlatılamadı: " + hataMetni(GetLastError()));
    kayit = std::make_unique<Kayit>(); auto& k = *kayit; k.no = no; k.kimlik = j.yazi("kayit"); k.yol = j.yazi("yol"); k.gunlukYol = j.yazi("gunlukYol"); k.kopyaYol = j.yazi("kopyaYol"); k.yedekKlasor = j.yazi("yedekKlasor"); k.basMs = simdiMs();
    k.calmaNesli = cikis ? cikis->istenen() : -1; k.calmaVardi = k.calmaNesli >= 0; if (cikis) cikis->kayitta = true;
    Denetim* d = giris->halka.d; const int64_t y = d->yaz.load(); d->boslukSayisi = 0; d->kayitBas = -1; d->kayitSon = -1; d->onay = y;
    giris->durum.store(ISTENDI, std::memory_order_release);
    yazici.yolla(k.ac(giris->ad));
  }
  void sonlandir(const char* neden) {
    if (!kayit || !kayit->neden.empty()) return;
    kayit->neden = neden; kayit->durMs = simdiMs(); int e = ISTENDI; if (!giris->durum.compare_exchange_strong(e, DUR_ISTENDI) && e == SURUYOR) giris->durum.compare_exchange_strong(e, DUR_ISTENDI);
  }
  void sonuKoy() {
    Denetim* d = giris->halka.d; const int64_t y = d->yaz.load(); if (d->kayitBas.load() < 0) d->kayitBas = y;
    if (giris->durum.load() != DURDU) { giris->durum = DURDU; d->kayitSon = d->yaz.load(); }
  }
  void kayitTik() {
    if (!kayit) return;
    auto& k = *kayit; Denetim* d = giris->halka.d;
    if (giris->bitti && giris->durum != DURDU) { if (k.neden.empty()) { k.neden = "koptu"; k.durMs = simdiMs(); } sonuKoy(); }
    if (k.durMs && giris->durum == DUR_ISTENDI && simdiMs() - k.durMs > 1500 && !d->boslukSayisi) sonuKoy();
    if (k.durMs && giris->durum == DUR_ISTENDI && simdiMs() - k.durMs > 5000) sonuKoy();
    if (k.acildi && !k.basladi && d->kayitBas.load() >= 0 && d->kayitQpc.load()) {
      double p = 0; const int s = cikis ? cikis->duyulan(d->kayitQpc.load(), p, nullptr, k.calmaVardi && cikis->bekleyen(), k.calmaNesli) : 0;
      if (s >= 0 || simdiMs() - k.basMs > 2500) {
        k.basladi = true; Yaz y; y.s("t", "kayitBasladi").s("kayit", k.kimlik); if (s == 1) y.n("duyulanKonum", (int64_t)std::llround(p)); else y.ham("duyulanKonum", "null");
        cikti->yaz(y.n("oran", giris->oran).n("kanal", (int64_t)giris->kanallar.size()).bitir());
      }
    }
    if (k.acildi && !k.neden.empty() && giris->durum == DURDU && !k.bitirYollandi) { k.bitirYollandi = true; yazici.yolla(Yaz().s("t", "bitir").s("neden", k.neden).bitir()); }
  }
  void kayitKapandi() { kayit.reset(); if (cikis) cikis->kayitta = false; giris->tutma(); giris->durum = YOK; if (giris->halka.d) giris->halka.d->kayitQpc = 0; }

  void yaziciOlay(const Json& j) {
    const std::string t = j.yazi("t"); if (!kayit) return;
    auto& k = *kayit;
    if (t == "acildi") {
      if (j.mantik("tamam")) { if (!k.acildi) { k.acildi = true; yanit(k.no, true); } }
      else { const int64_t no = k.no; giris->durum = YOK; kayitKapandi(); yanit(no, false, j.yazi("kod"), j.yazi("ileti")); }
    } else if (t == "parcalar") {
      auto dizi = [](const Json* d) { std::string s = "["; if (d) for (auto& p : d->dizi) { double b = 0; p.sayi("bas", b); if (s.size() > 1) s += ','; s += Yaz().s("yol", p.yazi("yol")).n("bas", (int64_t)b).s("gunluk", p.yazi("gunluk")).bitir(); } return s + "]"; };
      k.anaParca.clear(); if (auto* a = j.al("ana")) for (auto& x : a->dizi) { double b = 0; x.sayi("bas", b); k.anaParca.push_back({x.yazi("yol"), (int64_t)b}); }
      k.parcalar = "\"ana\":" + dizi(j.al("ana")) + ",\"kopya\":" + dizi(j.al("kopya")) + ",\"kopyaCanli\":" + (j.mantik("kopyaCanli") ? "true" : "false") + ",\"yedegeGecti\":" + (j.mantik("yedegeGecti") ? "true" : "false");
    } else if (t == "ilerledi") {
      double a = 0, b = 0; j.sayi("kare", a); j.sayi("diskte", b); k.diskte = (int64_t)b; std::string s = "["; if (auto* p = j.al("tepeler")) { for (auto& x : p->dizi) { if (s.size() > 1) s += ','; s += Yaz::kisa(x.s); } k.tepeSay += (int64_t)p->dizi.size() / 2; }
      if (a > 0) cikti->yaz(Yaz().s("t", "kayitIlerledi").s("kayit", k.kimlik).n("kare", (int64_t)a).n("diskte", (int64_t)b).ham("tepeler", s + "]").bitir());
    } else if (t == "uyari") uyari(j.yazi("kod"), j.yazi("ileti"));
    else if (t == "durdur") sonlandir("disk");
    else if (t == "bitti") {
      auto say = [](const Json& x, const char* ad) { double v = 0; x.sayi(ad, v); return (int64_t)v; };
      auto bos = [&](const Json& x) { std::string b = "["; if (auto* p = x.al("bosluklar")) for (auto& y : p->dizi) { if (b.size() > 1) b += ','; b += Yaz().n("bas", say(y, "bas")).n("boy", say(y, "boy")).bitir(); } return b + "]"; };
      std::string ek = "["; if (auto* p = j.al("ekParcalar")) for (auto& x : p->dizi) { if (ek.size() > 1) ek += ','; ek += Yaz().s("yol", x.yazi("yol")).n("basKare", say(x, "basKare")).n("kare", say(x, "kare")).s("sha256", x.yazi("sha256")).ham("bosluklar", bos(x)).bitir(); }
      cikti->yaz(Yaz().s("t", "kayitBitti").s("kayit", k.kimlik).s("yol", j.yazi("yol")).sBos("kopyaYol", j.yazi("kopyaYol")).n("basKare", say(j, "basKare")).n("kare", say(j, "kare")).n("oran", giris->oran).n("kanal", (int64_t)giris->kanallar.size()).s("sha256", j.yazi("sha256")).sBos("kopyaSha256", j.yazi("kopyaSha256"))
        .ham("bosluklar", bos(j)).ham("ekParcalar", ek + "]").b("yedegeGecti", j.mantik("yedegeGecti")).s("neden", j.yazi("neden")).bitir());
      yaziciOlum = 0;
      kayitKapandi();
    }
  }
  void yaziciOldu() {
    if (!giris || !bolum) return;
    if (kayit && kayit->acildi) uyari("yaziciYeniden", "Kayıt yazıcısı beklenmedik biçimde kapandı ve yeniden başlatıldı. Kayıt sürüyor.");
    bool ok = ++yaziciOlum <= 8; if (ok && yaziciOlum > 1) Sleep(20);
    ok = ok && yazici.baslat(bolum, giris->oran, (int)giris->kanallar.size());
    if (!ok) yazici.birak();
    if (kayit && ok) { kayit->bitirYollandi = false; yazici.yolla(kayit->ac(giris->ad)); return; }
    if (kayit) {
      auto& k = *kayit; uyari("diskHatasi", "Kayıt yazıcısı çalıştırılamıyor. Kayıt durdu; yazılan bölüm kurtarılabilir."); giris->durum = YOK;
      if (!k.acildi) yanit(k.no, false, "yaziciYok", "Kayıt yazıcısı çalıştırılamıyor.");
      else {
        auto& a = k.anaParca; if (a.empty()) a.push_back({k.yol, 0}); auto son = [&](size_t i) { return std::max<int64_t>(0, (i + 1 < a.size() ? a[i + 1].second : k.diskte) - a[i].second); };
        std::string ek = "["; for (size_t i = 1; i < a.size(); i++) if (son(i)) { if (ek.size() > 1) ek += ','; ek += Yaz().s("yol", a[i].first).n("basKare", a[i].second).n("kare", son(i)).s("sha256", "").ham("bosluklar", "[]").bitir(); }
        cikti->yaz(Yaz().s("t", "kayitBitti").s("kayit", k.kimlik).s("yol", a[0].first).ham("kopyaYol", "null").n("basKare", 0).n("kare", son(0)).n("oran", giris->oran).n("kanal", (int64_t)giris->kanallar.size()).s("sha256", "").ham("kopyaSha256", "null").ham("bosluklar", "[]").ham("ekParcalar", ek + "]").b("yedegeGecti", false).s("neden", "disk").bitir());
      }
      yaziciOlum = 0;
      kayitKapandi();
    }
  }

  void kayitHazirla(int64_t no) {
    if (hazirlaNo >= 0) { yanit(hazirlaNo, false, "iptal", "Yeni bir kayıt istendi."); hazirlaNo = -1; }
    if (kayit) return yanit(no, false, "kayitVar", "Önceki kayıt henüz kapanmadı.");
    if (!giris || giris->bitti) return yanit(no, false, "girisYok", "Mikrofon hazır değil.");
    hazirlaNo = no; hazirlaMs = simdiMs();
  }
  void hazirlaTik() {
    if (hazirlaNo < 0) return;
    bool hazir = giris->hazirMi(); if (hazir) { giris->tut(HAZIR_TUT_MS); if (!giris->hazirMi()) { giris->tutma(); hazir = false; } }
    if (hazir) yanit(hazirlaNo, true); else if (simdiMs() - hazirlaMs > HAZIR_BEKLE_MS) yanit(hazirlaNo, false, "aciliyor", "Mikrofon açılıyor, birazdan yeniden bas."); else return;
    hazirlaNo = -1;
  }
  std::string asioYaz() {
    if (giris->kip != "asio") return "null";
    const AsioBilgi b = giris->bilgi(); std::string k = "["; for (auto& a : b.kanalAdlari) { if (k.size() > 1) k += ','; k += Yaz::tirnak(a); }
    return Yaz().n("aygitOrani", b.aygitOrani).n("arabellek", b.arabellek).n("oneri", b.oneri).n("gecikmeKare", b.gecikme).s("bicim", b.bicim).n("kanalSayisi", b.kanalSayisi).ham("kanalAdlari", k + "]").bitir();
  }
  void tik() {
    const int64_t t = simdiMs();
    if (const int n = izleyici().topla()) cikti->yaz(Yaz().s("t", "aygitDegisti").b("varsayilanGiris", n & AygitIzleyici::VARSAYILAN_GIRIS).b("varsayilanCikis", n & AygitIzleyici::VARSAYILAN_CIKIS).bitir());
    if (!kayit && asioBekleyen().sure() > 1500) kapan("istek", SURUCU_DONDU, 1000);
    if (giris) {
      const int a = giris->acilis;
      if (girisNo >= 0 && a == 1) { cikti->yaz(Yaz().s("t", "yanit").n("no", girisNo).b("tamam", true).n("oran", giris->oran).n("aygitOrani", giris->aygitOrani).n("kanal", (int64_t)giris->kanallar.size()).n("arabellek", giris->arabellek).n("gecikmeKare", giris->gecikme).ham("asio", asioYaz()).bitir()); girisNo = -1; giris->bilgiVar = false; }
      if (girisNo < 0 && a == 1 && giris->bilgiVar.exchange(false)) cikti->yaz(Yaz().s("t", "girisBilgi").ham("asio", asioYaz()).bitir());
      if (giris->panelYoktu()) uyari("panelYok", "Bu sürücünün ayar paneli yok.");
      OlcerVeri o, son{}; bool var = false; while (giris->olcer.al(o)) { for (int i = 0; i < EN_COK_KANAL; i++) { son.tepe[i] = std::max(son.tepe[i], o.tepe[i]); son.rms[i] = o.rms[i]; } son.kirpma |= o.kirpma; var = true; }
      if (var && a == 1) {
        std::string p = "[", r = "["; for (size_t i = 0; i < giris->kanallar.size(); i++) { if (i) { p += ','; r += ','; } p += Yaz::kisa(son.tepe[i]); r += Yaz::kisa(son.rms[i]); }
        cikti->yaz(Yaz().s("t", "olcer").ham("tepe", p + "]").ham("rms", r + "]").b("kirpma", son.kirpma).bitir(), true);
      }
      BoslukHaber b; int64_t eksik = 0; while (giris->bosluk.al(b)) eksik += b.kare;
      if (eksik && kayit && t - sonBosluk > 1000) { sonBosluk = t; uyari("bosluk", "Mikrofondan " + std::to_string(std::max<int64_t>(1, eksik * 1000 / giris->oran)) + " ms ses gelmedi. Yeri işaretlendi."); }
      kayitTik(); if (!giris->bitti) hazirlaTik();
      if (giris->bitti && !kayit) {
        const std::string kod = giris->kod, ileti = giris->ileti; const int64_t no = girisNo; girisNo = -1; girisBirak();
        if (no >= 0) yanit(no, false, kod.empty() ? "aygitHatasi" : kod, ileti); else cikti->yaz(Yaz().s("t", "koptu").s("yon", "giris").s("kod", kod).s("ileti", ileti).bitir());
      }
    }
    if (cikis) {
      if (cikisNo >= 0 && cikis->acilis == 1) { cikti->yaz(Yaz().s("t", "yanit").n("no", cikisNo).b("tamam", true).n("oran", cikis->oran).n("aygitOrani", cikis->aygitOrani).n("kanal", cikis->kanal).n("arabellek", cikis->arabellek).n("gecikmeKare", cikis->gecikme).bitir()); cikisNo = -1; }
      cikis->olaylar([](uint32_t n) { cikti->yaz(Yaz().s("t", "basladi").n("nesil", n).bitir()); },
        [&](int64_t kare) { if (kayit) uyari("cikisKesildi", "Kulaklıktaki ses " + std::to_string(std::max<int64_t>(1, kare * 1000 / cikis->oran)) + " ms kesildi. Kayıt eksilmedi" + (kare <= 2 * (int64_t)cikis->oran ? "; eşlik yerine hizalandı." : ", ama eşlik geride kaldı. Yeniden kaydetmek iyi olur.")); });
      uint32_t nesil = 0, duyulanN = 0; int64_t aclik = 0; double p = 0;
      if (t - sonSaat >= 32 && cikis->calan(nesil, aclik)) { const int64_t q = simdi100ns(); if (cikis->duyulan(q, p, &duyulanN, false) == 1 && duyulanN == nesil) { sonSaat = t; cikti->yaz(Yaz().s("t", "saat").n("nesil", nesil).n("duyulan", (int64_t)std::llround(p)).n("qpc", q).n("aclik", aclik).bitir(), true); } }
      if (cikis->bitti) {
        const std::string kod = cikis->kod.empty() ? "aygitHatasi" : cikis->kod, ileti = cikis->ileti; const int64_t no = cikisNo; cikisNo = -1; cikisBirak();
        if (no >= 0) yanit(no, false, kod, ileti); else cikti->yaz(Yaz().s("t", "koptu").s("yon", "cikis").s("kod", kod).s("ileti", ileti).bitir());
      }
    }
    if (uyanik != (kayit != nullptr)) { uyanik = kayit != nullptr; SetThreadExecutionState(ES_CONTINUOUS | (uyanik ? ES_SYSTEM_REQUIRED : 0)); }
  }

  bool komut(const Json& j) {
    int64_t no; if (!j.tam("no", 0, 1LL << 53, no) || !j.yaziMi("k")) return false;
    const std::string k = j.yazi("k");
    if (k == "listele") {
      std::thread([no] { std::string hata; const std::string l = asioEkle(aygitlariListele(hata)); cikti->yaz(Yaz().s("t", "yanit").n("no", no).b("tamam", true).b("izleniyor", izleyici().kayitli()).sBos("listeHatasi", hata).ham("aygitlar", l).bitir()); }).detach();
    } else if (k == "cikisAc") cikisAc(no, j);
    else if (k == "cikisKapat") { cikisBirak(); yanit(no, true); }
    else if (k == "girisAc") girisAc(no, j);
    else if (k == "panel") {
      if (kayit) yanit(no, false, "kayitVar", "Kayıt sürerken sürücü paneli açılmaz.");
      else if (!giris || giris->kip != "asio" || giris->acilis != 1 || giris->bitti) yanit(no, false, "girisYok", "Önce bir ASIO sürücüsü aç.");
      else { giris->panelAc(); yanit(no, true); }
    }
    else if (k == "duzey") {
      double e = 0; const bool koy = j.sayi("db", e); if (koy && !(e >= -200 && e <= 200)) return yanit(no, false, "gecersiz", "Ses düzeyi geçersiz."), true;
      if (koy && kayit) return yanit(no, false, "kayitVar", "Kayıt sürerken mikrofonun sesi değişmez."), true;
      std::thread([no, koy, e, id = j.yazi("id")] {
        Duzey d; const float y = (float)e; const HRESULT h = girisDuzeyi(id, koy ? &y : nullptr, d);
        if (FAILED(h)) return yanit(no, false, "duzey", "Mikrofonun sesi ayarlanamadı: " + hataMetni((DWORD)h));
        cikti->yaz(Yaz().s("t", "yanit").n("no", no).b("tamam", true).ham("duzey", d.var ? "{\"db\":" + Yaz::kisa(d.db) + ",\"enAz\":" + Yaz::kisa(d.enAz) + ",\"enCok\":" + Yaz::kisa(d.enCok) + ",\"adim\":" + Yaz::kisa(d.adim) + "}" : "null").bitir());
      }).detach();
    }
    else if (k == "girisKapat") { girisKapatlar.push_back(no); if (kayit) { sonlandir("istek"); girisKapanacak = true; } else girisBirak(); }
    else if (k == "kayitHazirla") kayitHazirla(no);
    else if (k == "kayitBasla") kayitBasla(no, j);
    else if (k == "kayitDur") { if (!kayit || j.yazi("kayit") != kayit->kimlik) yanit(no, false, "kayitYok", "Süren bir kayıt yok."); else { sonlandir("istek"); yanit(no, true); } }
    else if (k == "cal") {
      int64_t n, kon; if (!j.tam("nesil", 0, 0xFFFFFFFFLL, n) || !j.tam("konum", -(1LL << 52), 1LL << 52, kon)) return yanit(no, false, "gecersiz", "Çalma isteği geçersiz."), true;
      if (!cikis || cikis->acilis != 1) yanit(no, false, "cikisYok", "Ses çıkışı açık değil."); else if (!cikis->cal((uint32_t)n, kon)) yanit(no, false, "eskiNesil", "Bu çalma isteği geçersiz kaldı."); else yanit(no, true);
    } else if (k == "dur") { if (cikis) cikis->dur(); yanit(no, true); }
    else if (k == "kazanc") { double e; if (!j.sayi("eslik", e) || e < 0 || e > 2) return yanit(no, false, "gecersiz", "Kazanç 0 ile 2 arasında olmalı."), true; if (cikis) cikis->eslik = (float)e; eslik = (float)e; yanit(no, true); }
    else if (k == "kapat") { kapatNo = no; }
    else yanit(no, false, "bilinmeyenKomut", "Bilinmeyen komut.");
    if (k == "cikisAc" && cikis) cikis->eslik = eslik;
    return true;
  }
  int64_t kapatNo = -1, hazirlaNo = -1, hazirlaMs = 0; std::vector<int64_t> girisKapatlar; bool girisKapanacak = false; float eslik = 1;

  void isle(Ileti& i) { if (i.kusak != yazici.kusak) return; if (i.tur == Ileti::YaziciOlay) yaziciOlay(i.j); else if (i.tur == Ileti::YaziciOldu) yaziciOldu(); }
  [[noreturn]] void kapan(const char* neden, int kod, int beklemeMs) {
    if (cikis) cikis->dur();
    if (kayit) sonlandir(neden);
    if (giris) { for (int n = 0; kayit && giris->durum == DUR_ISTENDI && !giris->bitti && n < 30; n++) Sleep(5); giris->durdur(); }
    for (int64_t son = simdiMs() + beklemeMs; kayit && simdiMs() < son;) {
      Ileti i; if (posta.al(i, 5)) { if (i.tur == Ileti::AnaGitti) { anaVar = false; son = std::min(son, simdiMs() + 1000); } else isle(i); }
      kayitTik();
    }
    if (kapatNo >= 0) yanit(kapatNo, true);
    cikti->bosalt(anaVar ? 500 : 0); cikis.release();
    TerminateProcess(GetCurrentProcess(), (UINT)kod); for (;;) Sleep(1000);
  }
public:
  explicit Program(DWORD ana) : anaPid(ana) {}
  void calis() {
    for (;;) {
      Ileti i; int64_t sinir = simdiMs() + 8;
      while (posta.al(i, (int)std::max<int64_t>(0, sinir - simdiMs()))) {
        if (i.tur == Ileti::Bozuk) { fprintf(stderr, "bozuk çerçeve\n"); kapan("anaOldu", 3, 1000); }
        if (i.tur == Ileti::AnaGitti) { anaVar = false; kapan("anaOldu", 0, 1000); }
        if (i.tur == Ileti::Komut) { if (!komut(i.j)) kapan("anaOldu", 3, 1000); }
        else isle(i);
        if (kapatNo >= 0) kapan("istek", 0, 60000);
        if (simdiMs() >= sinir) break;
      }
      tik();
      if (girisKapanacak && !kayit) { girisKapanacak = false; girisBirak(); }
      if (!girisKapanacak && !girisKapatlar.empty() && asioBekleyen().sure() < 0) { for (int64_t no : girisKapatlar) yanit(no, true); girisKapatlar.clear(); }
    }
  }
};
}

int main() {
  sertlestir();
  HANDLE g = GetStdHandle(STD_INPUT_HANDLE), c = GetStdHandle(STD_OUTPUT_HANDLE);
  if (!boruMu(g) || !boruMu(c)) return 2;
  SetHandleInformation(g, HANDLE_FLAG_INHERIT, 0); SetHandleInformation(c, HANDLE_FLAG_INHERIT, 0);
  timeBeginPeriod(1); SetPriorityClass(GetCurrentProcess(), HIGH_PRIORITY_CLASS);
  cikti = new Cikti(c);
  auto bekci = [](int ms) { std::thread([ms] { Sleep((DWORD)ms); TerminateProcess(GetCurrentProcess(), 4); }).detach(); };
  std::thread([g, bekci] {
    Kanal k(g);
    for (;;) { Json j; const auto s = k.cerceveOku(j); if (s == Kanal::Tamam) { posta.koy({Ileti::Komut, std::move(j)}); continue; } bekci(1800); posta.koy({s == Kanal::Bozuk ? Ileti::Bozuk : Ileti::AnaGitti, {}}); return; }
  }).detach();
  const DWORD ana = ustSurec(GetCurrentProcessId());
  if (HANDLE h = ana ? OpenProcess(SYNCHRONIZE, FALSE, ana) : nullptr) {
    if (dogum(ana) <= dogum(GetCurrentProcessId())) std::thread([h, bekci] { WaitForSingleObject(h, INFINITE); bekci(1800); posta.koy({Ileti::AnaGitti, {}}); }).detach();
  }
  izleyici().baslat();
  (new Program(ana))->calis();
}
