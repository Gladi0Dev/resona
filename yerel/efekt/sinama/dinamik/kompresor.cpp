#include "asil.h"
#include "ortak.h"

#include <algorithm>
#include <random>

#include "efekt/dinamik/rampa.h"
#include "efekt/temel/audacity_uyar.h"

#include "au3-dynamic-range-processor/CompressorProcessor.h"
#include "au3-dynamic-range-processor/DynamicRangeProcessorHistory.h"
#include "au3-dynamic-range-processor/DynamicRangeProcessorUtils.h"
#include "au3-dynamic-range-processor/SimpleCompressor/LookAheadGainReduction.h"
#include "effects/builtin_collection/dynamics/compressor/compressoreffect.h"
#include "effects/builtin_collection/dynamics/limiter/limitereffect.h"

using namespace sinama;
using namespace dinamik;

namespace {
bool yakin(double a, double b, double pay = 1e-4) { return std::abs(a - b) < pay; }

Kanallar parcala(CompressorProcessor& p, const Kanallar& g, int blok)
{
    Kanallar c = g;
    const int n = static_cast<int>(g[0].size());
    std::vector<const float*> gu(g.size());
    std::vector<float*> cu(g.size());
    for (int i = 0; i < n; i += blok) {
        for (std::size_t k = 0; k < g.size(); ++k) {
            gu[k] = g[k].data() + i;
            cu[k] = c[k].data() + i;
        }
        p.Process(gu.data(), cu.data(), std::min(blok, n - i));
    }
    return c;
}

template<typename E>
Kanallar audacityYolu(const Kanallar& g, double hiz, const std::vector<std::pair<const wchar_t*, double>>& ayar)
{
    using namespace resona::efekt;
    AudacityEfekti a;
    a.yap = yapici<E>();
    std::vector<double> d;
    for (const auto& [ad, deger] : ayar) {
        a.baglantilar.push_back({ ad });
        d.push_back(deger);
    }
    Ses s;
    s.kanallar = g;
    s.kare = s.son = static_cast<std::int64_t>(g[0].size());
    Ilerleme i(nullptr, nullptr);
    Sonuc c;
    BEKLE(audacityCalistir(a, { hiz, static_cast<int>(g.size()), 512 }, s, d, i, c) == EFEKT_TAMAM);
    return c.kanallar;
}

int olculenGecikme(const Kanallar& g, const Kanallar& c, int encok)
{
    for (int d = 0; d <= encok; ++d) {
        bool ayni = true;
        for (std::size_t i = 0; ayni && i + static_cast<std::size_t>(d) < c[0].size(); ++i) {
            ayni = std::abs(c[0][i + static_cast<std::size_t>(d)] - g[0][i]) < 1e-6f;
        }
        if (ayni) {
            return d;
        }
    }
    return -1;
}
}

SINAMA("kompresor: Audacity sinamalari (GetMaxCompressionDb, on ayar sayisi, gecmis)")
{
    DynamicRangeProcessorSettings s { LimiterSettings {} };
    s.inCompressionThreshDb = -20;
    s.outCompressionThreshDb = -10;
    s.kneeWidthDb = 0;
    s.compressionRatio = std::numeric_limits<float>::infinity();
    BEKLE(yakin(CompressorProcessor::GetMaxCompressionDb(s), 20));
    s.compressionRatio = 2;
    BEKLE(yakin(CompressorProcessor::GetMaxCompressionDb(s), 10));
    s.kneeWidthDb = 40;
    BEKLE(yakin(CompressorProcessor::GetMaxCompressionDb(s), 10));
    s.kneeWidthDb = 60;
    BEKLE(CompressorProcessor::GetMaxCompressionDb(s) > 10);

    namespace U = DynamicRangeProcessorUtils;
    BEKLE(U::GetCompressorPresets().size() == U::Detail::serializedCompressorPresets.size());
    BEKLE(U::GetLimiterPresets().size() == U::Detail::serializedLimiterPresets.size());
    olc("kompresor on ayari", static_cast<double>(U::GetCompressorPresets().size()), "adet");
    olc("limiter on ayari", static_cast<double>(U::GetLimiterPresets().size()), "adet");

    DynamicRangeProcessorHistory h { 10 / DynamicRangeProcessorHistory::maxTimeSeconds };
    const auto& p = h.GetSegments();
    BEKLE(p.empty());
    h.Push({ { 1, 1 }, { 2, 1 } });
    BEKLE(!p.empty() && p.front().size() == 2);
    h.Push({ { 1, 1 }, { 2, 1 }, { 3, 1 } });
    BEKLE(p.front().size() == 3);
    h.Push({ { 4, 1 }, { 5, 1 } });
    BEKLE(p.front().size() == 5);
}

SINAMA("kompresor: Audacity duman sinamasi (5 ms, 44100 blok, yerinde)")
{
    CompressorSettings a;
    a.lookaheadMs = 5;
    CompressorProcessor p { a };
    p.Init(44100, 2, 44100);
    Kanallar b(2, std::vector<float>(88200));
    for (auto& k : b) {
        std::fill(k.begin() + 44100, k.end(), 1.0f);
    }
    float* u[] { b[0].data(), b[1].data() };
    p.Process(u, u, 44100);
    float* v[] { b[0].data() + 44100, b[1].data() + 44100 };
    p.Process(v, v, 44100);
    BEKLE(yakin(b[0].back(), 1.0, 0.01));
    olc("0 dBFS sabit giriste cikis", b[0].back(), "");
}

SINAMA("kompresor: duzeltme kapali cekirdek ozgun Audacity dosyasiyla birebir")
{
    std::mt19937 r(5);
    const auto rast = [&](double a, double b) { return a + (b - a) * (r() / 4294967295.0); };
    int kosu = 0;
    for (int i = 0; i < 60; ++i) {
        const int hiz = std::vector<int> { 44100, 48000, 96000 }[static_cast<std::size_t>(i % 3)];
        const int kanal = 1 + i % 2;
        const int blok = std::vector<int> { 1, 64, 480, 512, 4096 }[static_cast<std::size_t>(i % 5)];
        CompressorSettings k { rast(-60, 0), rast(-30, 30), rast(0, 30), rast(1, 100), rast(0, 20), rast(0, 200), rast(0, 1000) };
        LimiterSettings l { rast(-30, 0), rast(-30, 0), rast(0, 10), rast(0, 20), rast(0, 1000) };
        const DynamicRangeProcessorSettings a = i % 4 == 3 ? DynamicRangeProcessorSettings(l) : DynamicRangeProcessorSettings(k);
        const auto g = konusma(kanal, 12000, hiz, static_cast<unsigned>(i + 1));
        asil::Islemci eski(a, hiz, kanal, blok);
        CompressorProcessor yeni(a);
        yeni.Init(hiz, kanal, blok);
        Kanallar e;
        const auto d = eski.isle(g, e, blok);
        BEKLE(birebir(e, parcala(yeni, g, blok)));
        BEKLE(d.giris == yeni.GetLastFrameStats().maxInputSampleDb);
        BEKLE(d.kazanc == yeni.GetLastFrameStats().dbGainOfMaxInputSample);
        ++kosu;
    }
    olc("karsilastirilan ayar", kosu, "adet");
}

SINAMA("kompresor: duzeltme kapali parca Audacity'nin gercek islem yoluyla birebir")
{
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2 }) {
            const auto g = konusma(kanal, 150001, hiz);
            Ornek k("kompresor", hiz, kanal, 480);
            efekt_ayarla(k, "blok-bagimsiz", 0);
            BEKLE(birebir(parcaKos(k, g).ses, audacityYolu<au::effects::CompressorEffect>(g, hiz, {})));
            efekt_ayarla(k, "esik", -30);
            efekt_ayarla(k, "oran", 10);
            efekt_ayarla(k, "atak", 0.2);
            efekt_ayarla(k, "makyaj", 2);
            BEKLE(birebir(parcaKos(k, g).ses, audacityYolu<au::effects::CompressorEffect>(
                              g, hiz, { { L"thresholdDb", -30 }, { L"compressionRatio", 10 }, { L"attackMs", 0.2 },
                                        { L"makeupGainDb", 2 } })));
            Ornek l("limiter", hiz, kanal, 480);
            efekt_ayarla(l, "blok-bagimsiz", 0);
            BEKLE(birebir(parcaKos(l, g).ses, audacityYolu<au::effects::LimiterEffect>(g, hiz, {})));
        }
    }
}

SINAMA("kompresor: rampa, Audacity on bakisinin 1 karelik blok sonucuyla ayni")
{
    double enCok = 0;
    for (const int gecikme : { 1, 2, 48, 144, 1000 }) {
        for (unsigned tohum = 1; tohum < 5; ++tohum) {
            std::mt19937 r(tohum);
            DanielRudrich::LookAheadGainReduction a;
            a.setDelayTime(static_cast<float>(gecikme + 0.5f) / 1000);
            a.prepare(1000, 1);
            BEKLE(a.getDelayInSamples() == gecikme);
            resona::efekt::Rampa b;
            b.hazirla(1000, gecikme);
            float g = 0;
            for (int i = 0; i < 20000; ++i) {
                const auto x = r() % 100;
                g = x < 3 ? -static_cast<float>(r() % 4000) / 100.0f : x < 50 ? g * 0.98f : x < 60 ? g - 0.3f : g;
                float c = g;
                a.pushSamples(&c, 1);
                a.process();
                a.readSamples(&c, 1);
                enCok = std::max<double>(enCok, std::abs(c - b.isle(g)));
            }
        }
    }
    olc("en buyuk fark", enCok, "dB");
    BEKLE(enCok < 1e-3);
}

SINAMA("kompresor ve limiter: blok boyundan bagimsiz")
{
    for (const char* ad : { "kompresor", "limiter" }) {
        for (const int acik : { 1, 0 }) {
            constexpr int kare = 10000 / bolen;
            double fark = 0;
            for (const double hiz : hizlar) {
                for (const int kanal : { 1, 2 }) {
                    const auto g = konusma(kanal, kare, hiz);
                    Kanallar ilk;
                    for (const int blok : { 1, 64, 480, 4096 }) {
                        Ornek o(ad, hiz, kanal, blok);
                        efekt_ayarla(o, "blok-bagimsiz", acik);
                        efekt_sifirla(o);
                        const auto c = canliKos(o, g, blok);
                        if (ilk.empty()) {
                            ilk = c;
                            const auto p = parcaKos(o, g).ses;
                            const int d = efekt_gecikme(o);
                            fark = std::max(fark, enBuyukFark(kaydir(c, d), kes(p, kare - static_cast<std::size_t>(d))));
                        } else {
                            fark = std::max(fark, enBuyukFark(ilk, c));
                        }
                    }
                }
            }
            olc((std::string(ad) + (acik ? " duzeltme acik, blok farki" : " duzeltme kapali, blok farki")).c_str(), fark, "");
            BEKLE(acik ? fark == 0 : fark > 0);
        }
    }
}

SINAMA("kompresor ve limiter: duzeltmenin Audacity'den farki")
{
    for (const char* ad : { "kompresor", "limiter" }) {
        const auto g = konusma(2, 480000, 48000);
        Ornek o(ad, 48000, 2, 480);
        const auto a = parcaKos(o, g).ses;
        efekt_ayarla(o, "blok-bagimsiz", 0);
        const auto b = parcaKos(o, g).ses;
        double enCokDb = 0;
        std::size_t farkli = 0;
        Kanallar f = a;
        for (std::size_t i = 0; i < a[0].size(); ++i) {
            f[0][i] = a[0][i] - b[0][i];
            if (std::abs(b[0][i]) > 1e-4f) {
                const double d = std::abs(db(std::abs(a[0][i] / b[0][i])));
                enCokDb = std::max(enCokDb, d);
                farkli += d > 0.01 ? 1 : 0;
            }
        }
        olc((std::string(ad) + " en buyuk kazanc farki").c_str(), enCokDb, "dB");
        olc((std::string(ad) + " 0,01 dB'den cok ayrilan ornek").c_str(), 100.0 * farkli / a[0].size(), "%");
        olc((std::string(ad) + " fark sinyali").c_str(), db(etkinDeger(f[0], 0, f[0].size()) / etkinDeger(b[0], 0, b[0].size())), "dB");
    }
}

SINAMA("kompresor ve limiter: bildirilen gecikme olculenle ayni")
{
    int yanlisAudacity = 0;
    int kosu = 0;
    for (const double hiz : hizlar) {
        for (const double ms : { 0.0, 0.01, 0.5, 1.0, 1.3, 3.0, 5.0, 7.7, 10.0, 20.0, 50.0, 100.0 }) {
            const auto g = gurultu(1, 14000, 0.5f);
            Ornek o("kompresor", hiz, 1, 480);
            efekt_ayarla(o, "oran", 1);
            efekt_ayarla(o, "makyaj", 0);
            efekt_ayarla(o, "on-bakis", ms);
            const int hemen = efekt_gecikme(o);
            const int d = olculenGecikme(g, canliKos(o, g, 480), 10000);
            BEKLE(d == hemen && d == efekt_gecikme(o));
            yanlisAudacity += d != static_cast<int>(ms * hiz / 1000) ? 1 : 0;
            ++kosu;
            const auto p = parcaKos(o, g).ses;
            BEKLE(enBuyukFark(p, g) < 1e-6);
        }
    }
    olc("Audacity'nin bildirdigi gecikme yanlis olan ayar", yanlisAudacity, "adet");
    olc("denenen ayar", kosu, "adet");
}

SINAMA("kompresor: Audacity'nin yanlis gecikmesi parcayi bir ornek kaydirir, bizimki kaydirmaz")
{
    const auto g = konusma(1, 60000, 48000);
    Ornek o("kompresor", 48000, 1, 480);
    efekt_ayarla(o, "blok-bagimsiz", 0);
    efekt_ayarla(o, "on-bakis", 5);
    BEKLE(efekt_gecikme(o) == 239);
    const auto biz = parcaKos(o, g).ses;
    const auto a = audacityYolu<au::effects::CompressorEffect>(g, 48000, { { L"lookaheadMs", 5 } });
    BEKLE(!birebir(biz, a));
    BEKLE(birebir(kaydir(biz, 1), kes(a, 59999)));
}

SINAMA("kompresor: duragan egri formulle ayni")
{
    double enCok = 0;
    for (const double giris : { -50.0, -30.0, -14.0, -12.0, -10.0, -6.0, 0.0 }) {
        Ornek o("kompresor", 48000, 1, 480);
        const Kanallar g(1, std::vector<float>(96000, static_cast<float>(std::pow(10, giris / 20))));
        const double cikis = db(canliKos(o, g, 480)[0].back());
        const double asim = giris + 12;
        const double azalt = asim <= -3 ? 0 : asim <= 3 ? -0.75 * (asim + 3) * (asim + 3) / 12 : -0.75 * asim;
        enCok = std::max(enCok, std::abs(cikis - (giris + azalt + 9)));
    }
    olc("kuramdan en buyuk sapma (FastLog2)", enCok, "dB");
    BEKLE(enCok < 0.05);
}

SINAMA("limiter: tavan asimi")
{
    for (const double hiz : hizlar) {
        for (const int acik : { 0, 1 }) {
            float tepe = 0;
            for (unsigned t = 1; t < 5; ++t) {
                auto g = konusma(2, 96000, hiz, t);
                for (auto& k : g) {
                    for (auto& x : k) {
                        x *= 1.0f + 0.7f * t;
                    }
                }
                Ornek o("limiter", hiz, 2, 480);
                efekt_ayarla(o, "blok-bagimsiz", acik);
                for (const auto& k : canliKos(o, g, 480)) {
                    for (const float x : k) {
                        tepe = std::max(tepe, std::abs(x));
                    }
                }
            }
            olc(acik ? "tavan -1 dB, duzeltme acik: ornek tepesi" : "tavan -1 dB, duzeltme kapali: ornek tepesi", db(tepe), "dBFS");
            BEKLE(db(tepe) < -1 + 0.06);
        }
    }
}

SINAMA("kompresor: 8 kanalda butun kanallar ayni kazanci alir")
{
    for (const int acik : { 0, 1 }) {
        auto g = Kanallar(8, std::vector<float>(20000, 0.01f));
        g[6] = konusma(1, 20000, 48000)[0];
        Ornek o("kompresor", 48000, 8, 480);
        efekt_ayarla(o, "blok-bagimsiz", acik);
        efekt_ayarla(o, "esik", -30);
        const auto c = canliKos(o, g, 480);
        for (std::size_t k = 1; k < 6; ++k) {
            BEKLE(c[k] == c[0]);
        }
        Ornek m("kompresor", 48000, 1, 480);
        efekt_ayarla(m, "blok-bagimsiz", acik);
        efekt_ayarla(m, "esik", -30);
        BEKLE(birebir(canliKos(m, { g[6] }, 480), { c[6] }));
    }
}

SINAMA("kompresor: olcer azaltmayi gosterir")
{
    Dogrudan d("kompresor", 48000, 2, 480);
    const Kanallar g(2, std::vector<float>(480, 1.0f));
    BEKLE(d.olc().azaltmaDb == 0);
    for (int i = 0; i < 200; ++i) {
        d.isle(g);
    }
    d.olc();
    d.isle(g);
    auto o = d.olc();
    olc("0 dBFS giriste azaltma (beklenen -9)", o.azaltmaDb, "dB");
    olc("cikis", o.cikisDb, "dB");
    BEKLE(yakin(o.azaltmaDb, -9, 0.05) && yakin(o.hedefDb, -9, 0.05) && yakin(o.girisDb, 0, 0.05) && yakin(o.cikisDb, 0, 0.05));
    BEKLE(d.olc().azaltmaDb == o.azaltmaDb);
    const Kanallar s(2, std::vector<float>(480));
    for (int i = 0; i < 100; ++i) {
        d.isle(s);
    }
    d.olc();
    d.isle(s);
    o = d.olc();
    BEKLE(o.azaltmaDb > -0.01f && o.girisDb == -150 && o.cikisDb == -150);
    d.canli->sifirla();
    BEKLE(d.olc().girisDb == -150);
}

SINAMA("kompresor ve limiter: her parametre sonucu degistirir, calisirken degisim bellek ayirmaz")
{
    for (const char* ad : { "kompresor", "limiter" }) {
        const auto* t = efekt_bul(ad);
        const auto g = konusma(2, 20000, 192000);
        Ornek o(ad, 192000, 2, 480);
        const auto ilk = canliKos(o, g, 480);
        for (int i = 0; i < t->parametre_sayisi; ++i) {
            const auto& p = t->parametreler[i];
            Ornek b(ad, 192000, 2, 480);
            efekt_ayarla_sira(b, i, p.varsayilan == p.encok ? p.enaz : p.encok);
            BEKLE(!birebir(ilk, canliKos(b, g, 480)));
            for (const double d : { p.enaz, p.encok, p.varsayilan }) {
                efekt_ayarla_sira(o, i, d);
                canliKos(o, kes(g, 2000), 480);
            }
        }
    }
}

SINAMA("kompresor ve limiter: hiz")
{
    for (const char* ad : { "kompresor", "limiter" }) {
        for (const int kanal : { 1, 2 }) {
            olc((std::string(ad) + " 48 kHz, blok 480, kanal " + std::to_string(kanal)).c_str(), hizKati(ad, 48000, kanal, 480, {}, 20), "kat");
        }
    }
    const double uc = hizKati("kompresor", 192000, 2, 64, { { "on-bakis", 100 }, { "atak", 200 } }, 5);
    olc("en agir: 192 kHz, stereo, blok 64, 100 ms on bakis", uc, "kat");
#ifndef EFEKT_DENETIM
    BEKLE(uc > 5);
#endif
}
