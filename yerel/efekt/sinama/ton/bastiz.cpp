#include "ortak.h"

#include "effects/builtin_collection/basstreble/basstrebleeffect.h"

using namespace sinama;
using namespace sinama::ton;

namespace {
const Ayarlar ayar { { "bas", 12 }, { "tiz", -9 }, { "kazanc", 3 } };

struct Kuram
{
    double p[6];
    double q[6];
};

Kuram kur(double hiz, double bas, double tiz)
{
    Kuram k {};
    using I = BassTrebleBase::Instance;
    const double egim = 0.4f;
    I::Coefficients(250, egim, bas, hiz, kBass, k.p[0], k.p[1], k.p[2], k.p[3], k.p[4], k.p[5]);
    I::Coefficients(4000, egim, tiz, hiz, kTreble, k.q[0], k.q[1], k.q[2], k.q[3], k.q[4], k.q[5]);
    return k;
}

std::vector<double> ciftDuyarlik(const std::vector<float>& g, const double (&c)[6], std::vector<double> x)
{
    if (x.empty()) {
        x.assign(g.begin(), g.end());
    }
    std::vector<double> y(x.size());
    double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (std::size_t i = 0; i < x.size(); ++i) {
        y[i] = (c[3] * x[i] + c[4] * x1 + c[5] * x2 - c[1] * y1 - c[2] * y2) / c[0];
        x2 = x1;
        x1 = x[i];
        y2 = y1;
        y1 = y[i];
    }
    return y;
}
}

SINAMA("bas-tiz: canli ve parca birebir, blok boyundan bagimsiz")
{
    for (const double hiz : hizlar) {
        for (const int kanal : { 1, 2 }) {
            const auto g = gurultu(kanal, karsilastirmaKare, 0.2f);
            Ornek p("bas-tiz", hiz, kanal, 4096);
            ver(p, ayar);
            const auto bek = parcaKos(p, g).ses;
            for (const int blok : bloklar) {
                Ornek o("bas-tiz", hiz, kanal, blok);
                ver(o, ayar);
                BEKLE(birebir(canliKos(o, g, blok), bek));
            }
        }
    }
}

SINAMA("bas-tiz: Audacity ornegini dogrudan cagirmayla birebir")
{
    const auto g = gurultu(1, 9000, 0.2f);
    au::effects::BassTrebleEffect e;
    auto s = e.MakeSettings();
    auto& b = au::effects::BassTrebleEffect::GetSettings(s);
    b.mBass = 12;
    b.mTreble = -9;
    b.mGain = 3;
    BassTrebleState d {};
    BassTrebleBase::Instance::InstanceInit(s, d, 48000);
    std::vector<float> c(9000);
    const float* gu[] { g[0].data() };
    float* cu[] { c.data() };
    BassTrebleBase::Instance::InstanceProcess(s, d, gu, cu, 9000);
    Ornek o("bas-tiz", 48000, 1, 512);
    ver(o, ayar);
    BEKLE(birebir(canliKos(o, g, 512), { c }));
}

SINAMA("bas-tiz: frekans yaniti")
{
    Ornek o("bas-tiz", 48000, 1, 512);
    efekt_ayarla(o, "bas", 12);
    efekt_ayarla(o, "tiz", -9);
    const auto h = parcaKos(o, darbe(1, 48000)).ses[0];
    olc("20 Hz (istenen +12)", yanitDb(h, 48000, 20), "dB");
    olc("1 kHz", yanitDb(h, 48000, 1000), "dB");
    olc("20 kHz (istenen -9)", yanitDb(h, 48000, 20000), "dB");
    BEKLE(std::abs(yanitDb(h, 48000, 20) - 12) < 0.5);
    BEKLE(std::abs(yanitDb(h, 48000, 20000) + 9) < 0.5);
}

SINAMA("bas-tiz: yuvarlama gurultusu")
{
    for (const double hiz : { 48000.0, 96000.0, 192000.0 }) {
        const int kare = static_cast<int>(hiz) * 2;
        const auto g = sinus(1, kare, hiz, 100, 0.1f);
        Ornek o("bas-tiz", hiz, 1, 4096);
        efekt_ayarla(o, "bas", 12);
        efekt_ayarla(o, "tiz", 6);
        const auto k = kur(hiz, 12, 6);
        const auto d = ciftDuyarlik({}, k.q, ciftDuyarlik(g[0], k.p, {}));
        for (const int ince : { 0, 1 }) {
            efekt_ayarla(o, "ince-hesap", ince);
            efekt_sifirla(o);
            const auto c = canliKos(o, g, 4096);
            double t = 0;
            for (std::size_t i = c[0].size() / 2; i < c[0].size(); ++i) {
                t += (c[0][i] - d[i]) * (c[0][i] - d[i]);
            }
            const double fark = db(std::sqrt(t / (static_cast<double>(c[0].size()) / 2)) + 1e-15);
            olc((std::to_string(static_cast<int>(hiz)) + " Hz, ince hesap " + (ince ? "acik" : "kapali") + ": cift duyarliga gore fark").c_str(),
                fark, "dBFS");
            BEKLE(!ince || fark < -140);
            BEKLE(birebir(parcaKos(o, g).ses, c));
        }
    }
}

SINAMA("bas-tiz: 8 kHz sinirinda uzun ses buyumez")
{
    Ornek o("bas-tiz", 8000, 1, 4096);
    ver(o, { { "bas", 12 }, { "tiz", 30 } });
    const auto g = gurultu(1, 8000 * 60, 0.1f);
    const auto c = canliKos(o, g, 4096)[0];
    olc("ilk sn etkin", db(etkinDeger(c, 0, 8000)), "dBFS");
    olc("60. sn etkin", db(etkinDeger(c, 8000 * 59, 8000 * 60)), "dBFS");
    BEKLE(std::abs(db(etkinDeger(c, 0, 8000)) - db(etkinDeger(c, 8000 * 59, 8000 * 60))) < 1);
    int32_t h = 0;
    BEKLE(!efekt_olustur("bas-tiz", 7999, 1, 512, &h) && h == EFEKT_HATA_ISLEM);
}

SINAMA("bas-tiz: calarken ayar degisir")
{
    for (const int ince : { 0, 1 }) {
        Ornek o("bas-tiz", 48000, 1, 480);
        efekt_ayarla(o, "ince-hesap", ince);
        double enCok = 0;
        for (int i = 0; i < 100; ++i) {
            ver(o, { { "bas", i % 2 ? 30 : -30 }, { "tiz", i % 3 ? 30 : -30 } });
            const auto c = canliKos(o, gurultu(1, 480, 0.1f, static_cast<unsigned>(i + 1)), 480);
            for (const float x : c[0]) {
                enCok = std::max(enCok, static_cast<double>(std::abs(x)));
            }
        }
        BEKLE(enCok > 1);
        olc("+-30 dB sicramada en yuksek ornek (giris 0,1; +30 dB tek basina 3,2)", enCok, "");
        BEKLE(enCok < 20);
    }
}

SINAMA("bas-tiz: parametreler ve hiz")
{
    parametrelerEtkili("bas-tiz", ayar, { { "ince-hesap", 1 } }, 3000);
    parametrelerEtkili("bas-tiz", { { "bas", 1 } }, ayar, 3000);
    hizOlc("bas-tiz", ayar);
}
