#include "ortak.h"

#include <algorithm>
#include <cstring>

#include "effects/builtin_collection/clickremoval/clickremovaleffect.h"

using namespace resona::efekt;

namespace {
constexpr std::int64_t dilim = 1048576;
constexpr std::int64_t pay = 4096;

struct AltIlerleme
{
    Ilerleme* ust;
    double bas;
    double oran;
};

int32_t altBildir(void* k, double oran)
{
    const auto& a = *static_cast<AltIlerleme*>(k);
    return a.ust->bildir(a.bas + oran * a.oran) ? 1 : 0;
}

std::int64_t yansit(std::int64_t i, std::int64_t n)
{
    if (n == 1) {
        return 0;
    }
    const auto tur = 2 * (n - 1);
    i = ((i % tur) + tur) % tur;
    return i < n ? i : tur - i;
}

class Citirti final : public Parca
{
public:
    explicit Citirti(const Baglam& b) : mB(b)
    {
        mA.yap = yapici<au::effects::ClickRemovalEffect>();
        mA.baglantilar = { { L"Threshold" }, { L"Width" }, { nullptr } };
    }

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        const int h = degerler[2] >= 0.5 ? tamTara(ses, degerler, ilerleme, sonuc)
                                        : calistir(mA, ses, degerler, ilerleme, sonuc);
        if (h == EFEKT_TAMAM) {
            isaretle(ses, sonuc);
        } else if (h == EFEKT_HATA_ISLEM) {
            temizlik::hatayiTurkceYaz();
        }
        return h;
    }

private:
    int calistir(const AudacityEfekti& a, const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme,
                 Sonuc& sonuc) const
    {
        const int h = audacityCalistir(a, mB, ses, degerler, ilerleme, sonuc);
        if (h == EFEKT_HATA_ISLEM && std::strncmp(efekt_son_hata(), "Algorithm not effective", 23) == 0) {
            hataYaz({});
            sonuc.kanallar = ses.kanallar;
            return EFEKT_TAMAM;
        }
        return h;
    }

    int tamTara(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) const
    {
        auto a = mA;
        a.hazirla = [](::Effect& e, EffectSettings&, const std::vector<double>&) {
            static_cast<au::effects::ClickRemovalEffect&>(e).sep = static_cast<int>(pay);
        };
        const auto kanal = ses.kanallar.size();
        const auto n = ses.son - ses.bas + 2 * pay;
        std::vector<std::vector<float>> genis(kanal, std::vector<float>(static_cast<std::size_t>(n)));
        for (std::size_t k = 0; k < kanal; ++k) {
            for (std::int64_t i = 0; i < n; ++i) {
                genis[k][static_cast<std::size_t>(i)]
                    = ses.kanallar[k][static_cast<std::size_t>(yansit(ses.bas - pay + i, ses.kare))];
            }
        }
        for (std::int64_t i = 0;; i += dilim - pay) {
            Ses parca;
            parca.kare = std::min(dilim, n - i);
            parca.son = parca.kare;
            for (const auto& g : genis) {
                parca.kanallar.emplace_back(g.begin() + i, g.begin() + i + parca.kare);
            }
            AltIlerleme alt { &ilerleme, static_cast<double>(i) / static_cast<double>(n),
                              static_cast<double>(parca.kare) / static_cast<double>(n) };
            Ilerleme altIlerleme(altBildir, &alt);
            Sonuc c;
            const int h = calistir(a, parca, degerler, altIlerleme, c);
            if (h != EFEKT_TAMAM) {
                return h;
            }
            for (std::size_t k = 0; k < kanal; ++k) {
                std::copy(c.kanallar[k].begin(), c.kanallar[k].end(), genis[k].begin() + i);
            }
            if (i + parca.kare >= n) {
                break;
            }
        }
        sonuc.kanallar = ses.kanallar;
        for (std::size_t k = 0; k < kanal; ++k) {
            std::copy(genis[k].begin() + pay, genis[k].end() - pay, sonuc.kanallar[k].begin() + ses.bas);
        }
        return EFEKT_TAMAM;
    }

    static void isaretle(const Ses& ses, Sonuc& sonuc)
    {
        constexpr std::int64_t birlestir = 8;
        std::int64_t ornek = 0;
        std::int64_t sonFark = -1;
        for (std::int64_t i = ses.bas; i < ses.son; ++i) {
            const auto j = static_cast<std::size_t>(i);
            int farkli = 0;
            for (std::size_t k = 0; k < ses.kanallar.size(); ++k) {
                farkli += ses.kanallar[k][j] != sonuc.kanallar[k][j] ? 1 : 0;
            }
            if (farkli == 0) {
                continue;
            }
            ornek += farkli;
            if (sonFark < 0 || i - sonFark > birlestir) {
                sonuc.araliklar.push_back({ i, i + 1, "Çıtırtı" });
            } else {
                sonuc.araliklar.back().son = i + 1;
            }
            sonFark = i;
        }
        sonuc.olcumler["onarilan-yer"] = static_cast<double>(sonuc.araliklar.size());
        sonuc.olcumler["onarilan-ornek"] = static_cast<double>(ornek);
    }

    AudacityEfekti mA;
    Baglam mB;
};

Tanim citirti()
{
    Tanim t;
    t.kimlik = "citirti-temizle";
    t.ad = "Çıtırtı temizleme";
    t.grup = "Temizle";
    t.kaynak = "Audacity 4.0.2 clickremovaleffect.cpp";
    t.lisans = "GPL-2.0-or-later";
    t.parametreler = { tam("esik", "Eşik", "", 0, 900, 200), tam("genislik", "En geniş çıtırtı", "örnek", 0, 40, 20),
                       duzeltme(acKapa("tam-tara", "Sesin tamamını tara", true)) };
    t.parca = [](const Baglam& b) { return std::make_unique<Citirti>(b); };
    return t;
}

EFEKT_KAYDET(citirti);
}
