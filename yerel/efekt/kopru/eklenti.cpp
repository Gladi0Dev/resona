#include "node_api_asgari.h"

#include <windows.h>

#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstring>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

#include "efekt/efekt.h"

namespace {
struct NodeApi
{
#define X(ad, imza) int (__cdecl* ad) imza = nullptr;
    NODE_API_LISTESI(X)
#undef X
};

NodeApi api;

bool apiYukle()
{
    const HMODULE ev = GetModuleHandleW(nullptr);
    bool tamam = true;
#define X(ad, imza) \
    api.ad = reinterpret_cast<decltype(api.ad)>(reinterpret_cast<void*>(GetProcAddress(ev, #ad))); \
    tamam = tamam && api.ad;
    NODE_API_LISTESI(X)
#undef X
    return tamam;
}

struct Hata : std::runtime_error
{
    Hata(std::string k, const std::string& m) : std::runtime_error(m), kod(std::move(k)) {}
    std::string kod;
};

void bak(int durum)
{
    if (durum != napi_ok) {
        throw Hata("arguman", "Gecersiz arguman");
    }
}

const char* kodAdi(int h)
{
    switch (h) {
    case EFEKT_HATA_ARGUMAN: return "arguman";
    case EFEKT_HATA_BULUNAMADI: return "bulunamadi";
    case EFEKT_HATA_BELLEK: return "bellek";
    case EFEKT_HATA_DESTEK_YOK: return "destekYok";
    case EFEKT_IPTAL: return "iptal";
    case EFEKT_HATA_PROFIL_YOK: return "profilYok";
    default: return "islem";
    }
}

struct Is
{
    std::atomic<double> oran { 0 };
    std::atomic<bool> iptal { false };
};

struct ZincirSil
{
    void operator()(efekt_zincir* z) const { efekt_zincir_sil(z); }
};

struct ZincirKaydi
{
    std::unique_ptr<efekt_zincir, ZincirSil> z;
    std::size_t kanal = 0;
};

struct Durum
{
    std::map<int, ZincirKaydi> zincirler;
    std::map<int, std::shared_ptr<Is>> isler;
    int sonraki = 1;

    ~Durum()
    {
        for (auto& i : isler) {
            i.second->iptal = true;
        }
    }
};

template<typename T>
struct Dizi
{
    T* veri = nullptr;
    std::size_t boy = 0;
};

class Cagri
{
public:
    Cagri(napi_env e, napi_callback_info b) : env(e)
    {
        std::size_t n = std::size(mArg);
        void* v = nullptr;
        bak(api.napi_get_cb_info(e, b, &n, mArg, nullptr, &v));
        durum = static_cast<Durum*>(v);
    }

    napi_value arg(int i) const { return mArg[i]; }

    double sayi(napi_value v) const
    {
        double d = 0;
        bak(api.napi_get_value_double(env, v, &d));
        return d;
    }
    double sayi(int i) const { return sayi(mArg[i]); }

    int tam(int i) const
    {
        const double d = sayi(i);
        if (!(d >= -2147483648.0 && d <= 2147483647.0) || d != std::floor(d)) {
            throw Hata("arguman", "Tam sayi bekleniyordu");
        }
        return static_cast<int>(d);
    }

    std::int64_t uzun(int i) const
    {
        const double d = sayi(i);
        if (!(d >= 0 && d <= 9007199254740991.0) || d != std::floor(d)) {
            throw Hata("arguman", "Tam sayi bekleniyordu");
        }
        return static_cast<std::int64_t>(d);
    }

    std::string metin(napi_value v) const
    {
        char t[256];
        std::size_t n = 0;
        bak(api.napi_get_value_string_utf8(env, v, t, sizeof t, &n));
        return { t, n };
    }

    template<typename T>
    Dizi<T> dizi(napi_value v, bool bosOlabilir = false) const
    {
        bool evet = false;
        bak(api.napi_is_typedarray(env, v, &evet));
        if (!evet) {
            if (bosOlabilir) {
                return {};
            }
            throw Hata("arguman", "Dizi bekleniyordu");
        }
        int tur = -1;
        Dizi<T> d;
        void* p = nullptr;
        napi_value tampon = nullptr;
        std::size_t kayma = 0;
        bak(api.napi_get_typedarray_info(env, v, &tur, &d.boy, &p, &tampon, &kayma));
        const int beklenen = std::is_same_v<T, float> ? napi_float32_array
                             : std::is_same_v<T, double> ? napi_float64_array : napi_uint8_array;
        if (tur != beklenen || (d.boy > 0 && !p)) {
            throw Hata("arguman", "Dizinin turu yanlis");
        }
        d.veri = static_cast<T*>(p);
        return d;
    }

    std::vector<napi_value> liste(napi_value v) const
    {
        bool evet = false;
        bak(api.napi_is_array(env, v, &evet));
        if (!evet) {
            throw Hata("arguman", "Liste bekleniyordu");
        }
        std::uint32_t n = 0;
        bak(api.napi_get_array_length(env, v, &n));
        if (n > 1024) {
            throw Hata("arguman", "Liste cok uzun");
        }
        std::vector<napi_value> l(n);
        for (std::uint32_t i = 0; i < n; ++i) {
            bak(api.napi_get_element(env, v, i, &l[i]));
        }
        return l;
    }

    ZincirKaydi& zincir() const
    {
        const auto i = durum->zincirler.find(tam(0));
        if (i == durum->zincirler.end()) {
            throw Hata("arguman", "Boyle bir zincir yok");
        }
        return i->second;
    }

    napi_env env;
    Durum* durum = nullptr;

private:
    napi_value mArg[8] {};
};

napi_value sayiYap(napi_env e, double d)
{
    napi_value v = nullptr;
    bak(api.napi_create_double(e, d, &v));
    return v;
}

napi_value metinYap(napi_env e, const std::string& s)
{
    napi_value v = nullptr;
    bak(api.napi_create_string_utf8(e, s.data(), s.size(), &v));
    return v;
}

napi_value nesne(napi_env e)
{
    napi_value v = nullptr;
    bak(api.napi_create_object(e, &v));
    return v;
}

napi_value listeYap(napi_env e, std::size_t n)
{
    napi_value v = nullptr;
    bak(api.napi_create_array_with_length(e, n, &v));
    return v;
}

template<typename T>
napi_value diziYap(napi_env e, const T* veri, std::size_t n)
{
    void* p = nullptr;
    napi_value tampon = nullptr;
    napi_value v = nullptr;
    bak(api.napi_create_arraybuffer(e, n * sizeof(T), &p, &tampon));
    if (n > 0) {
        std::memcpy(p, veri, n * sizeof(T));
    }
    bak(api.napi_create_typedarray(e, std::is_same_v<T, float> ? napi_float32_array : napi_uint8_array, n, tampon, 0, &v));
    return v;
}

template<napi_value (*is)(Cagri&)>
napi_value __cdecl kapi(napi_env e, napi_callback_info b)
{
    napi_value v = nullptr;
    try {
        Cagri c(e, b);
        v = is(c);
        if (!v) {
            api.napi_get_undefined(e, &v);
        }
    } catch (const Hata& h) {
        api.napi_throw_error(e, h.kod.c_str(), h.what());
    } catch (const std::bad_alloc&) {
        api.napi_throw_error(e, "bellek", "Bellek yetmedi");
    } catch (const std::exception& h) {
        api.napi_throw_error(e, "islem", h.what());
    }
    return v;
}

napi_value surum(Cagri& c)
{
    return sayiYap(c.env, efekt_surum());
}

napi_value liste(Cagri& c)
{
    const napi_env e = c.env;
    const auto koy = [e](napi_value n, const char* ad, napi_value v) { bak(api.napi_set_named_property(e, n, ad, v)); };
    const napi_value l = listeYap(e, static_cast<std::size_t>(efekt_sayisi()));
    for (int i = 0; i < efekt_sayisi(); ++i) {
        const auto* t = efekt_tanimi(i);
        const napi_value n = nesne(e);
        koy(n, "kimlik", metinYap(e, t->kimlik));
        koy(n, "ad", metinYap(e, t->ad));
        koy(n, "grup", metinYap(e, t->grup));
        koy(n, "kaynak", metinYap(e, t->kaynak));
        koy(n, "lisans", metinYap(e, t->lisans));
        koy(n, "yetenek", sayiYap(e, t->yetenek));
        const napi_value pl = listeYap(e, static_cast<std::size_t>(t->parametre_sayisi));
        for (int j = 0; j < t->parametre_sayisi; ++j) {
            const auto& p = t->parametreler[j];
            const napi_value q = nesne(e);
            koy(q, "kimlik", metinYap(e, p.kimlik));
            koy(q, "ad", metinYap(e, p.ad));
            koy(q, "birim", metinYap(e, p.birim));
            koy(q, "enaz", sayiYap(e, p.enaz));
            koy(q, "encok", sayiYap(e, p.encok));
            koy(q, "varsayilan", sayiYap(e, p.varsayilan));
            koy(q, "tur", sayiYap(e, p.tur));
            koy(q, "duzeltme", sayiYap(e, p.duzeltme));
            const std::size_t adet = p.tur == EFEKT_PARAMETRE_SECIM ? static_cast<std::size_t>(p.encok) + 1 : 0;
            const napi_value s = listeYap(e, adet);
            for (std::size_t k = 0; k < adet; ++k) {
                bak(api.napi_set_element(e, s, static_cast<std::uint32_t>(k), metinYap(e, p.secenekler[k])));
            }
            koy(q, "secenekler", s);
            bak(api.napi_set_element(e, pl, static_cast<std::uint32_t>(j), q));
        }
        koy(n, "parametreler", pl);
        bak(api.napi_set_element(e, l, static_cast<std::uint32_t>(i), n));
    }
    return l;
}

napi_value zincirOlustur(Cagri& c)
{
    const auto kimlikler = c.liste(c.arg(0));
    const auto degerler = c.liste(c.arg(1));
    const auto etkin = c.dizi<std::uint8_t>(c.arg(2));
    const auto karisim = c.dizi<double>(c.arg(6));
    if (degerler.size() != kimlikler.size() || etkin.boy != kimlikler.size() || karisim.boy != kimlikler.size()) {
        throw Hata("arguman", "Listelerin boyu ayni degil");
    }
    std::vector<std::string> ad;
    for (const auto k : kimlikler) {
        ad.push_back(c.metin(k));
    }
    std::vector<efekt_dugum> d;
    for (std::size_t i = 0; i < ad.size(); ++i) {
        const auto v = c.dizi<double>(degerler[i]);
        if (v.boy > 4096) {
            throw Hata("arguman", "Ayar sayisi cok");
        }
        d.push_back({ ad[i].c_str(), v.veri, static_cast<int32_t>(v.boy), etkin.veri[i], karisim.veri[i] });
    }
    int32_t h = 0;
    ZincirKaydi k;
    const int kanal = c.tam(4);
    k.z.reset(efekt_zincir_olustur(d.data(), static_cast<int32_t>(d.size()), c.sayi(3), kanal, c.tam(5), &h));
    if (!k.z) {
        throw Hata(kodAdi(h), efekt_son_hata());
    }
    k.kanal = static_cast<std::size_t>(kanal);
    const int no = c.durum->sonraki++;
    c.durum->zincirler.emplace(no, std::move(k));
    return sayiYap(c.env, no);
}

napi_value zincirSil(Cagri& c)
{
    c.durum->zincirler.erase(c.tam(0));
    return nullptr;
}

napi_value kodVer(Cagri& c, int h)
{
    if (h < 0) {
        throw Hata(kodAdi(h), "Efekt zinciri istegi yapamadi");
    }
    return sayiYap(c.env, h);
}

napi_value zincirAyarla(Cagri& c)
{
    return kodVer(c, efekt_zincir_ayarla(c.zincir().z.get(), c.tam(1), c.tam(2), c.sayi(3)));
}

napi_value zincirAyarlaToplu(Cagri& c)
{
    const auto d = c.dizi<double>(c.arg(2));
    if (d.boy > 4096) {
        throw Hata("arguman", "Ayar sayisi cok");
    }
    return kodVer(c, efekt_zincir_ayarla_toplu(c.zincir().z.get(), c.tam(1), d.veri, static_cast<int32_t>(d.boy)));
}

napi_value zincirEtkin(Cagri& c)
{
    return kodVer(c, efekt_zincir_etkin(c.zincir().z.get(), c.tam(1), c.tam(2)));
}

napi_value zincirKarisim(Cagri& c)
{
    return kodVer(c, efekt_zincir_karisim(c.zincir().z.get(), c.tam(1), c.sayi(2)));
}

napi_value zincirBakim(Cagri& c)
{
    return kodVer(c, efekt_zincir_bakim(c.zincir().z.get()));
}

napi_value zincirSifirla(Cagri& c)
{
    return kodVer(c, efekt_zincir_sifirla(c.zincir().z.get()));
}

napi_value zincirGecikme(Cagri& c)
{
    return sayiYap(c.env, efekt_zincir_gecikme(c.zincir().z.get()));
}

napi_value zincirKuyruk(Cagri& c)
{
    return sayiYap(c.env, static_cast<double>(efekt_zincir_kuyruk(c.zincir().z.get())));
}

napi_value zincirIsle(Cagri& c)
{
    auto& k = c.zincir();
    const auto g = c.dizi<float>(c.arg(1));
    const auto d = c.dizi<float>(c.arg(2), true);
    const auto y = c.dizi<float>(c.arg(3));
    const std::int64_t kare = c.uzun(4);
    if (kare > 1 << 26) {
        throw Hata("arguman", "Blok cok buyuk");
    }
    const auto n = static_cast<std::size_t>(kare);
    if (g.boy < n * k.kanal || y.boy < n * k.kanal || (d.veri && d.boy < n)) {
        throw Hata("arguman", "Dizi kisa");
    }
    if (n == 0) {
        return sayiYap(c.env, 0);
    }
    const auto ortusur = [&](const float* a, std::size_t boy) {
        const auto a0 = reinterpret_cast<std::uintptr_t>(a), y0 = reinterpret_cast<std::uintptr_t>(y.veri);
        return a0 < y0 + n * k.kanal * sizeof(float) && y0 < a0 + boy * sizeof(float);
    };
    if ((g.veri != y.veri && ortusur(g.veri, n * k.kanal)) || (d.veri && ortusur(d.veri, n))) {
        throw Hata("arguman", "Giris ve cikis dizileri ortusuyor");
    }
    const float* gu[EFEKT_ENCOK_KANAL];
    float* yu[EFEKT_ENCOK_KANAL];
    for (std::size_t i = 0; i < k.kanal; ++i) {
        gu[i] = g.veri + i * n;
        yu[i] = y.veri + i * n;
    }
    return kodVer(c, efekt_zincir_isle(k.z.get(), gu, d.veri, yu, static_cast<int32_t>(n)));
}

napi_value zincirOlcer(Cagri& c)
{
    const auto y = c.dizi<float>(c.arg(2));
    if (y.boy < 4) {
        throw Hata("arguman", "Dizi kisa");
    }
    efekt_olcer o {};
    const int h = efekt_zincir_olcer_oku(c.zincir().z.get(), c.tam(1), &o);
    if (h == EFEKT_HATA_DESTEK_YOK) {
        return sayiYap(c.env, 0);
    }
    kodVer(c, h);
    y.veri[0] = o.azaltma_db;
    y.veri[1] = o.hedef_db;
    y.veri[2] = o.giris_db;
    y.veri[3] = o.cikis_db;
    return sayiYap(c.env, 1);
}

struct ParcaIsi
{
    Durum* durum = nullptr;
    int no = 0;
    std::shared_ptr<Is> is;
    std::string kimlik;
    double hiz = 0;
    std::vector<double> degerler;
    std::vector<std::vector<float>> kanallar;
    std::int64_t bas = 0;
    std::int64_t son = 0;
    std::vector<std::uint8_t> profil;
    bool ogren = false;
    int kod = 0;
    std::string hata;
    efekt_sonuc* sonuc = nullptr;
    napi_deferred soz = nullptr;
    napi_async_work calisma = nullptr;
    ~ParcaIsi() { efekt_sonuc_sil(sonuc); }
};

int32_t ilerle(void* k, double oran)
{
    auto* i = static_cast<Is*>(k);
    i->oran.store(oran, std::memory_order_relaxed);
    return i->iptal.load(std::memory_order_relaxed) ? 0 : 1;
}

struct OrnekSil
{
    void operator()(efekt_ornek* o) const { efekt_sil(o); }
};

void parcaYurut(ParcaIsi& p)
{
    const std::unique_ptr<efekt_ornek, OrnekSil> ornek(
        efekt_olustur(p.kimlik.c_str(), p.hiz, static_cast<int32_t>(p.kanallar.size()), 4096, &p.kod));
    efekt_ornek* o = ornek.get();
    if (o) {
        std::vector<const float*> uc;
        for (const auto& k : p.kanallar) {
            uc.push_back(k.data());
        }
        const efekt_parca s { uc.data(), static_cast<std::int64_t>(p.kanallar[0].size()), p.bas, p.son };
        p.kod = efekt_ayarla_toplu(o, p.degerler.data(), static_cast<int32_t>(p.degerler.size()));
        if (p.kod >= 0 && !p.profil.empty()) {
            p.kod = efekt_profil_ver(o, p.profil.data(), static_cast<std::int64_t>(p.profil.size()));
        }
        if (p.kod >= 0 && p.ogren) {
            p.kod = efekt_ogren(o, &s, ilerle, p.is.get());
            const auto n = p.kod >= 0 ? efekt_profil_al(o, nullptr, 0) : 0;
            p.profil.assign(static_cast<std::size_t>(std::max<std::int64_t>(n, 0)), 0);
            efekt_profil_al(o, p.profil.data(), n);
        } else if (p.kod >= 0) {
            p.kod = efekt_parca_isle(o, &s, ilerle, p.is.get(), &p.sonuc);
        }
    }
    if (p.kod < 0) {
        p.hata = p.kod == EFEKT_IPTAL ? "Iptal edildi" : efekt_son_hata();
        p.hata = p.hata.empty() ? "Efekt istegi yapamadi" : p.hata;
    }
}

void __cdecl parcaIsParcacigi(napi_env, void* v)
{
    auto& p = *static_cast<ParcaIsi*>(v);
    try {
        parcaYurut(p);
    } catch (const std::exception&) {
        p.kod = EFEKT_HATA_BELLEK;
    }
}

napi_value parcaSonucu(napi_env e, const ParcaIsi& p)
{
    const auto koy = [e](napi_value n, const char* ad, napi_value v) { bak(api.napi_set_named_property(e, n, ad, v)); };
    if (p.ogren) {
        return diziYap(e, p.profil.data(), p.profil.size());
    }
    const napi_value n = nesne(e);
    const int kanal = efekt_sonuc_kanal(p.sonuc);
    const napi_value kl = listeYap(e, static_cast<std::size_t>(kanal));
    for (int k = 0; k < kanal; ++k) {
        bak(api.napi_set_element(e, kl, static_cast<std::uint32_t>(k),
                                 diziYap(e, efekt_sonuc_veri(p.sonuc, k), static_cast<std::size_t>(efekt_sonuc_kare(p.sonuc)))));
    }
    koy(n, "kanallar", kl);
    const int adet = efekt_sonuc_aralik_sayisi(p.sonuc);
    const napi_value al = listeYap(e, static_cast<std::size_t>(adet));
    for (int i = 0; i < adet; ++i) {
        efekt_aralik a {};
        efekt_sonuc_aralik(p.sonuc, i, &a);
        const napi_value q = nesne(e);
        koy(q, "bas", sayiYap(e, static_cast<double>(a.bas)));
        koy(q, "son", sayiYap(e, static_cast<double>(a.son)));
        koy(q, "etiket", metinYap(e, a.etiket ? a.etiket : ""));
        bak(api.napi_set_element(e, al, static_cast<std::uint32_t>(i), q));
    }
    koy(n, "araliklar", al);
    const napi_value ol = nesne(e);
    for (int i = 0; i < efekt_sonuc_olcum_sayisi(p.sonuc); ++i) {
        const char* ad = efekt_sonuc_olcum_adi(p.sonuc, i);
        double d = 0;
        efekt_sonuc_olcum(p.sonuc, ad, &d);
        koy(ol, ad, sayiYap(e, d));
    }
    koy(n, "olcumler", ol);
    koy(n, "uyari", sayiYap(e, efekt_sonuc_uyari(p.sonuc)));
    return n;
}

void __cdecl parcaBitir(napi_env e, int, void* v)
{
    const std::unique_ptr<ParcaIsi> p(static_cast<ParcaIsi*>(v));
    p->durum->isler.erase(p->no);
    try {
        if (p->kod >= 0) {
            bak(api.napi_resolve_deferred(e, p->soz, parcaSonucu(e, *p)));
        } else {
            napi_value h = nullptr;
            bak(api.napi_create_error(e, metinYap(e, kodAdi(p->kod)), metinYap(e, p->hata), &h));
            bak(api.napi_reject_deferred(e, p->soz, h));
        }
    } catch (const std::exception&) {
        napi_value u = nullptr;
        if (api.napi_get_undefined(e, &u) == napi_ok) {
            api.napi_reject_deferred(e, p->soz, u);
        }
    }
    api.napi_delete_async_work(e, p->calisma);
}

napi_value parca(Cagri& c)
{
    auto p = std::make_unique<ParcaIsi>();
    p->durum = c.durum;
    p->kimlik = c.metin(c.arg(0));
    const auto d = c.dizi<double>(c.arg(1));
    p->degerler.assign(d.veri, d.veri + d.boy);
    p->hiz = c.sayi(2);
    const auto kanallar = c.liste(c.arg(3));
    if (kanallar.empty() || kanallar.size() > EFEKT_ENCOK_KANAL) {
        throw Hata("arguman", "Kanal sayisi sinir disinda");
    }
    for (const auto k : kanallar) {
        const auto v = c.dizi<float>(k);
        p->kanallar.emplace_back(v.veri, v.veri + v.boy);
        if (v.boy != p->kanallar[0].size()) {
            throw Hata("arguman", "Kanallarin boyu ayni degil");
        }
    }
    p->bas = c.uzun(4);
    p->son = c.uzun(5);
    const auto profil = c.dizi<std::uint8_t>(c.arg(6), true);
    p->profil.assign(profil.veri, profil.veri + profil.boy);
    p->ogren = c.tam(7) != 0;
    p->is = std::make_shared<Is>();
    p->no = c.durum->sonraki++;
    const napi_value n = nesne(c.env);
    napi_value soz = nullptr;
    bak(api.napi_set_named_property(c.env, n, "is", sayiYap(c.env, p->no)));
    bak(api.napi_create_async_work(c.env, nullptr, metinYap(c.env, "resona-efekt"), parcaIsParcacigi, parcaBitir, p.get(), &p->calisma));
    if (api.napi_create_promise(c.env, &p->soz, &soz) != napi_ok
        || api.napi_set_named_property(c.env, n, "soz", soz) != napi_ok
        || api.napi_queue_async_work(c.env, p->calisma) != napi_ok) {
        api.napi_delete_async_work(c.env, p->calisma);
        throw Hata("islem", "Is baslatilamadi");
    }
    c.durum->isler.emplace(p->no, p->is);
    p.release();
    return n;
}

napi_value ilerleme(Cagri& c)
{
    const auto i = c.durum->isler.find(c.tam(0));
    return sayiYap(c.env, i == c.durum->isler.end() ? 1 : i->second->oran.load(std::memory_order_relaxed));
}

napi_value iptal(Cagri& c)
{
    const auto i = c.durum->isler.find(c.tam(0));
    if (i != c.durum->isler.end()) {
        i->second->iptal = true;
    }
    return nullptr;
}

void __cdecl durumSil(napi_env, void* v, void*)
{
    delete static_cast<Durum*>(v);
}
}

extern "C" __declspec(dllexport) std::int32_t __cdecl node_api_module_get_api_version_v1()
{
    return 8;
}

extern "C" __declspec(dllexport) napi_value __cdecl napi_register_module_v1(napi_env e, napi_value disa)
{
    if (!apiYukle()) {
        if (api.napi_throw_error) {
            api.napi_throw_error(e, "eklenti", "Node-API islevleri bulunamadi");
        }
        return disa;
    }
    auto* d = new (std::nothrow) Durum();
    if (!d || api.napi_set_instance_data(e, d, durumSil, nullptr) != napi_ok) {
        delete d;
        api.napi_throw_error(e, "bellek", "Bellek yetmedi");
        return disa;
    }
    const struct
    {
        const char* ad;
        napi_callback is;
    } islevler[] { { "surum", kapi<surum> }, { "liste", kapi<liste> }, { "zincirOlustur", kapi<zincirOlustur> },
                   { "zincirSil", kapi<zincirSil> }, { "zincirAyarla", kapi<zincirAyarla> },
                   { "zincirAyarlaToplu", kapi<zincirAyarlaToplu> }, { "zincirEtkin", kapi<zincirEtkin> },
                   { "zincirKarisim", kapi<zincirKarisim> }, { "zincirBakim", kapi<zincirBakim> }, { "zincirSifirla", kapi<zincirSifirla> },
                   { "zincirGecikme", kapi<zincirGecikme> }, { "zincirKuyruk", kapi<zincirKuyruk> },
                   { "zincirIsle", kapi<zincirIsle> }, { "zincirOlcer", kapi<zincirOlcer> }, { "parca", kapi<parca> },
                   { "ilerleme", kapi<ilerleme> }, { "iptal", kapi<iptal> } };
    for (const auto& i : islevler) {
        napi_value f = nullptr;
        if (api.napi_create_function(e, i.ad, std::strlen(i.ad), i.is, d, &f) != napi_ok
            || api.napi_set_named_property(e, disa, i.ad, f) != napi_ok) {
            api.napi_throw_error(e, "eklenti", "Eklenti kurulamadi");
            return disa;
        }
    }
    return disa;
}
