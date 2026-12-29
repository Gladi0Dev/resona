#include "../temel/audacity_uyar.h"
#include "olcum.h"

#include <algorithm>
#include <cmath>
#include <string>

#include "effects/builtin_collection/loudness/normalizeloudnesseffect.h"

using namespace resona::efekt;
using namespace resona::efekt::duzey;

namespace {
const char* const yontemler[] { "Ses yüksekliği (LUFS)", "Ortalama güç (RMS)" };
constexpr double enAzHiz = 4000;

enum Sira {
    Hedef,
    Yontem,
    HedefRms,
    CiftMono,
    Ayri,
    YuksekSes
};

bool hizUygun(double hiz)
{
    if (hiz < enAzHiz) {
        hataYaz("Ses yüksekliği ölçümü en az 4000 Hz örnekleme hızı ister");
        return false;
    }
    return true;
}

double enBuyukKazanc(const Ses& ses, const std::vector<float>& cikis, std::size_t k)
{
    float t = 0;
    double g = 0;
    for (auto i = static_cast<std::size_t>(ses.bas); i < static_cast<std::size_t>(ses.son); ++i) {
        const float x = std::fabs(ses.kanallar[k][i]);
        if (x > t) {
            t = x;
            g = std::fabs(static_cast<double>(cikis[i])) / x;
        }
    }
    return g;
}

class SesYuksekligi final : public Parca
{
public:
    explicit SesYuksekligi(const Baglam& b) : mB(b)
    {
        mA.yap = yapici<au::effects::NormalizeLoudnessEffect>();
        mA.baglantilar = { { L"LUFSLevel" }, { L"NormalizeTo" }, { L"RMSLevel" }, { L"DualMono" },
                           { L"StereoIndependent" }, { nullptr } };
    }

    int isle(const Ses& ses, const std::vector<double>& d, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        const bool rms = d[Yontem] >= 0.5;
        const bool ayri = d[Ayri] >= 0.5;
        if (!hizUygun(mB.hiz)) {
            return EFEKT_HATA_ISLEM;
        }
        const Secim s { ses.kanallar, ses.bas, ses.son };
        const double olcek = tasmayanOlcek(s, mB.hiz);
        const double islemOlcegi = !rms && d[YuksekSes] >= 0.5 ? olcek : 1.0;
        Yukseklik y;
        AltIlerleme ilk(ilerleme, 0.0, 0.4);
        if (!yukseklikOlc(s, mB.hiz, olcek, ilk, y)) {
            return EFEKT_IPTAL;
        }
        AltIlerleme ikinci(ilerleme, 0.4, 1.0);
        const int h = mB.kanal > 2 && !ayri ? bagliIsle(ses, d, rms, islemOlcegi, ikinci, sonuc)
                                          : audacityIsle(ses, d, islemOlcegi, ikinci, sonuc);
        if (h != EFEKT_TAMAM) {
            return h;
        }
        yaz(ses, ayri, y, sonuc);
        return EFEKT_TAMAM;
    }

private:
    int audacityIsle(const Ses& ses, std::vector<double> d, double olcek, Ilerleme& ilerleme, Sonuc& sonuc)
    {
        if (mB.kanal == 2 && d[Ayri] >= 0.5) {
            d[CiftMono] = 1;
        }
        int h;
        if (olcek == 1.0) {
            h = audacityCalistir(mA, mB, ses, d, ilerleme, sonuc);
        } else {
            Ses kisik = ses;
            for (auto& k : kisik.kanallar) {
                for (auto& x : k) {
                    x = static_cast<float>(x * olcek);
                }
            }
            h = audacityCalistir(mA, mB, kisik, d, ilerleme, sonuc);
            for (std::size_t k = 0; h == EFEKT_TAMAM && k < sonuc.kanallar.size(); ++k) {
                const auto& g = ses.kanallar[k];
                std::copy(g.begin(), g.begin() + ses.bas, sonuc.kanallar[k].begin());
                std::copy(g.begin() + ses.son, g.end(), sonuc.kanallar[k].begin() + ses.son);
            }
        }
        if (h == EFEKT_HATA_ISLEM) {
            sessizHatasi();
        }
        return h;
    }

    int bagliIsle(const Ses& ses, const std::vector<double>& d, bool rms, double olcek, Ilerleme& ilerleme, Sonuc& sonuc)
    {
        const Secim s { ses.kanallar, ses.bas, ses.son };
        const float oran = static_cast<float>(
            std::pow(10.0, std::clamp(rms ? d[HedefRms] : d[Hedef] * 2, -145.0, 0.0) / 20.0));
        float olculen = 0;
        if (rms) {
            double toplam = 0;
            for (const auto& k : ses.kanallar) {
                const float r = static_cast<float>(etkin(k, ses.bas, ses.son));
                toplam += r * r;
            }
            olculen = static_cast<float>(std::sqrt(toplam / static_cast<double>(ses.kanallar.size())));
        } else {
            Yukseklik y;
            if (!yukseklikOlc(s, mB.hiz, olcek, ilerleme, y)) {
                return EFEKT_IPTAL;
            }
            olculen = static_cast<float>(y.guc);
        }
        if (olculen == 0.0f) {
            sessizHatasi();
            return EFEKT_HATA_ISLEM;
        }
        float carpan = oran / olculen;
        if (!rms) {
            carpan = std::sqrt(carpan);
        }
        sonuc.kanallar = ses.kanallar;
        for (auto& k : sonuc.kanallar) {
            for (auto i = ses.bas; i < ses.son; ++i) {
                auto& x = k[static_cast<std::size_t>(i)];
                x = static_cast<float>(x * olcek) * carpan;
            }
        }
        return ilerleme.bildir(1.0) ? EFEKT_TAMAM : EFEKT_IPTAL;
    }

    static void sessizHatasi()
    {
        hataYaz("Seçimde ölçülebilir ses yok: ses sessiz, -70 LUFS altında ya da 0 LUFS düzeltmesi kapalıyken bütünüyle 0 LUFS üstünde");
    }

    static void yaz(const Ses& ses, bool ayri, const Yukseklik& y, Sonuc& sonuc)
    {
        if (y.var) {
            sonuc.olcumler["olculen-lufs"] = y.lufs;
        }
        sonuc.olcumler["sonuc-tepe-dbfs"] = dbYaz(tepe({ sonuc.kanallar, ses.bas, ses.son }));
        double enBuyuk = 0;
        for (std::size_t k = 0; k < sonuc.kanallar.size(); ++k) {
            const double g = enBuyukKazanc(ses, sonuc.kanallar[k], k);
            enBuyuk = std::max(enBuyuk, g);
            if (ayri && g > 0) {
                sonuc.olcumler["kazanc-db-" + std::to_string(k + 1)] = dbYaz(g);
            }
        }
        if (!ayri && enBuyuk > 0) {
            sonuc.olcumler["kazanc-db"] = dbYaz(enBuyuk);
        }
    }

    Baglam mB;
    AudacityEfekti mA;
};

class Olcer final : public Parca
{
public:
    explicit Olcer(const Baglam& b) : mB(b) {}

    int isle(const Ses& ses, const std::vector<double>&, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        if (!hizUygun(mB.hiz)) {
            return EFEKT_HATA_ISLEM;
        }
        const Secim s { ses.kanallar, ses.bas, ses.son };
        Yukseklik y;
        if (!yukseklikOlc(s, mB.hiz, tasmayanOlcek(s, mB.hiz), ilerleme, y)) {
            return EFEKT_IPTAL;
        }
        if (y.var) {
            sonuc.olcumler["lufs"] = y.lufs;
        }
        double toplam = 0;
        for (std::size_t k = 0; k < ses.kanallar.size(); ++k) {
            const double r = etkin(ses.kanallar[k], ses.bas, ses.son);
            toplam += r * r;
            sonuc.olcumler["rms-dbfs-" + std::to_string(k + 1)] = dbYaz(r);
            sonuc.olcumler["tepe-dbfs-" + std::to_string(k + 1)] = dbYaz(tepe(ses.kanallar[k], ses.bas, ses.son));
        }
        sonuc.olcumler["rms-dbfs"] = dbYaz(std::sqrt(toplam / static_cast<double>(ses.kanallar.size())));
        sonuc.olcumler["tepe-dbfs"] = dbYaz(tepe(s));
        sonuc.kanallar = ses.kanallar;
        return EFEKT_TAMAM;
    }

private:
    Baglam mB;
};

Tanim sesYuksekligi()
{
    Tanim t;
    t.kimlik = "ses-yuksekligi";
    t.ad = "Ses yüksekliğini eşitle";
    t.grup = "Dengele";
    t.kaynak = "Audacity 4.0.2 normalizeloudnesseffect.cpp, EBUR128.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { sayi("hedef", "Hedef", "LUFS", -72, 0, -23), secim("yontem", "Yöntem", yontemler, 0),
                       sayi("hedef-rms", "Hedef RMS", "dB", -145, 0, -20),
                       acKapa("cift-mono", "Mono sesi iki hoparlörden çalınacak say", true),
                       acKapa("ayri", "Kanalları ayrı ayrı eşitle", false),
                       duzeltme(acKapa("yuksek-ses", "0 LUFS üstündeki bölümleri de ölç", true)) };
    t.parca = [](const Baglam& b) { return std::make_unique<SesYuksekligi>(b); };
    return t;
}

Tanim olcer()
{
    Tanim t;
    t.kimlik = "ses-yuksekligi-olc";
    t.ad = "Ses yüksekliğini ölç";
    t.grup = "Ölç";
    t.kaynak = "Audacity 4.0.2 EBUR128.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parca = [](const Baglam& b) { return std::make_unique<Olcer>(b); };
    t.ekYetenek = EFEKT_YETENEK_COZUMLER;
    return t;
}

EFEKT_KAYDET(sesYuksekligi);
EFEKT_KAYDET(olcer);
}
