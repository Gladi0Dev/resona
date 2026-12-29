#include "audacity_uyar.h"

#include <algorithm>
#include <cmath>
#include <cwchar>
#include <limits>
#include <stdexcept>

#include "arayuz.h"

#include "au3-command-parameters/ShuttleAutomation.h"
#include "au3-components/SettingsVisitor.h"
#include "au3-exceptions/AudacityException.h"
#include "au3-exceptions/UserException.h"
#include "au3-label-track/LabelTrack.h"
#include "au3-project/Project.h"
#include "au3-time-frequency-selection/ViewInfo.h"
#include "effects/builtin_collection/common/generatoreffect.h"

namespace resona::efekt {
namespace {
class DegerYazici final : public SettingsVisitor
{
public:
    DegerYazici(const wchar_t* anahtar, double deger) : mAnahtar(anahtar), mDeger(deger) {}
    bool bulundu = false;

    void Define(bool& v, const wxChar* k, bool, bool, bool, bool) override
    {
        if (esit(k)) {
            v = mDeger >= 0.5;
        }
    }
    void Define(size_t& v, const wxChar* k, int, int enaz, int encok, int) override
    {
        if (esit(k)) {
            v = static_cast<size_t>(std::clamp<double>(std::round(mDeger), std::max(0, enaz), encok));
        }
    }
    void Define(int& v, const wxChar* k, int, int enaz, int encok, int) override
    {
        if (esit(k)) {
            v = static_cast<int>(std::clamp<double>(std::round(mDeger), enaz, encok));
        }
    }
    void Define(float& v, const wxChar* k, float, float enaz, float encok, float) override
    {
        if (esit(k)) {
            v = static_cast<float>(std::clamp<double>(mDeger, enaz, encok));
        }
    }
    void Define(double& v, const wxChar* k, float, float enaz, float encok, float) override
    {
        if (esit(k)) {
            v = std::clamp<double>(mDeger, enaz, encok);
        }
    }
    void Define(double& v, const wxChar* k, double, double enaz, double encok, double) override
    {
        if (esit(k)) {
            v = std::clamp(mDeger, enaz, encok);
        }
    }
    void DefineEnum(int& v, const wxChar* k, int, const EnumValueSymbol[], size_t n) override
    {
        if (esit(k) && n > 0) {
            v = static_cast<int>(std::clamp<double>(std::round(mDeger), 0.0, static_cast<double>(n - 1)));
        }
    }

private:
    bool esit(const wxChar* k)
    {
        const bool e = std::wcscmp(k, mAnahtar) == 0;
        bulundu = bulundu || e;
        return e;
    }
    const wchar_t* mAnahtar;
    double mDeger;
};

class DegerOkuyucu final : public ConstSettingsVisitor
{
public:
    explicit DegerOkuyucu(const wchar_t* anahtar) : mAnahtar(anahtar) {}
    bool bulundu = false;
    double deger = 0;

    void Define(bool v, const wxChar* k, bool, bool, bool, bool) override { al(k, v ? 1.0 : 0.0); }
    void Define(size_t v, const wxChar* k, int, int, int, int) override { al(k, static_cast<double>(v)); }
    void Define(int v, const wxChar* k, int, int, int, int) override { al(k, v); }
    void Define(float v, const wxChar* k, float, float, float, float) override { al(k, v); }
    void Define(double v, const wxChar* k, float, float, float, float) override { al(k, v); }
    void Define(double v, const wxChar* k, double, double, double, double) override { al(k, v); }
    void DefineEnum(int v, const wxChar* k, int, const EnumValueSymbol[], size_t) override { al(k, v); }

private:
    void al(const wxChar* k, double v)
    {
        if (std::wcscmp(k, mAnahtar) == 0) {
            deger = v;
            bulundu = true;
        }
    }
    const wchar_t* mAnahtar;
};

double cevrilmis(const Baglanti& b, double deger)
{
    return b.cevir ? b.cevir(deger) : deger;
}

class CanliUyar final : public Canli
{
public:
    CanliUyar(AudacityEfekti a, Baglam b) : mA(std::move(a)), mB(b)
    {
        mDegerler.resize(mA.baglantilar.size());
        kur();
        mSahte.resize(static_cast<std::size_t>(mB.encokKare));
    }

    ~CanliUyar() override { birak(); }

    void ayarla(int sira, double deger) noexcept override
    {
        if (sira < 0 || static_cast<std::size_t>(sira) >= mDegerler.size()) {
            return;
        }
        mDegerler[static_cast<std::size_t>(sira)] = deger;
        const auto& b = mA.baglantilar[static_cast<std::size_t>(sira)];
        if (!b.anahtar) {
            return;
        }
        for (auto& p : mParcalar) {
            degerYaz(*p.efekt, p.ayar, b.anahtar, cevrilmis(b, deger));
        }
    }

    void isle(const float* const* giris, float* const* cikis, int kare) noexcept override
    {
        try {
            for (auto& p : mParcalar) {
                parcaIsle(p, giris, cikis, kare);
            }
        } catch (...) {
            for (int k = 0; k < mB.kanal; ++k) {
                std::fill(cikis[k], cikis[k] + kare, std::numeric_limits<float>::quiet_NaN());
            }
        }
    }

    void sifirla() override
    {
        birak();
        kur();
        for (std::size_t i = 0; i < mDegerler.size(); ++i) {
            ayarla(static_cast<int>(i), mDegerler[i]);
        }
        for (auto& p : mParcalar) {
            baslat(p);
        }
    }

    int gecikme() const noexcept override
    {
        if (mParcalar.empty() || !mParcalar.front().acik) {
            return 0;
        }
        const auto& p = mParcalar.front();
        return static_cast<int>(std::min<EffectInstance::SampleCount>(p.ornek->GetLatency(p.ayar, mB.hiz), 1u << 30));
    }

    std::int64_t kuyruk() const noexcept override
    {
        return mParcalar.empty() ? 0 : static_cast<std::int64_t>(mParcalar.front().ornek->GetTailSize());
    }

private:
    struct ParcaKanal
    {
        std::shared_ptr<::Effect> efekt;
        std::shared_ptr<EffectInstance> ornek;
        EffectSettings ayar;
        int ilk = 0;
        std::vector<const float*> giris;
        std::vector<float*> cikis;
        std::size_t blok = 1;
        bool gercek = false;
        bool acik = false;
    };

    void kur()
    {
        for (int k = 0; k < mB.kanal;) {
            ParcaKanal p;
            p.efekt = mA.yap();
            p.ayar = p.efekt->MakeSettings();
            p.ornek = p.efekt->MakeInstance();
            p.ilk = k;
            p.gercek = p.efekt->SupportsRealtime();
            const auto gir = p.ornek->GetAudioInCount();
            const auto cik = p.ornek->GetAudioOutCount();
            if (gir < 1 || cik < 1) {
                throw std::runtime_error("Efekt canli kullanima uygun degil");
            }
            p.giris.resize(gir);
            p.cikis.resize(cik);
            k += static_cast<int>(cik);
            mParcalar.push_back(std::move(p));
        }
    }

    void baslat(ParcaKanal& p)
    {
        if (mA.hazirla) {
            mA.hazirla(*p.efekt, p.ayar, mDegerler);
        }
        const auto istenen = static_cast<std::size_t>(mB.encokKare);
        p.ornek->SetBlockSize(istenen);
        const int kalan = std::min<int>(static_cast<int>(p.cikis.size()), mB.kanal - p.ilk);
        bool tamam;
        if (p.gercek) {
            tamam = p.ornek->RealtimeInitialize(p.ayar, mB.hiz, istenen)
                    && p.ornek->RealtimeAddProcessor(p.ayar, nullptr, static_cast<unsigned>(kalan),
                                                     static_cast<float>(mB.hiz))
                    && p.ornek->RealtimeResume();
        } else {
            const ChannelName tek[] { ChannelNameMono, ChannelNameEOL, ChannelNameEOL };
            const ChannelName cift[] { ChannelNameFrontLeft, ChannelNameFrontRight, ChannelNameEOL };
            tamam = p.ornek->ProcessInitialize(p.ayar, mB.hiz, kalan > 1 ? cift : tek);
        }
        if (!tamam) {
            throw std::runtime_error("Efekt baslatilamadi");
        }
        const auto verilen = p.ornek->GetBlockSize();
        p.blok = verilen == 0 ? istenen : std::min(istenen, verilen);
        p.acik = true;
    }

    void birak() noexcept
    {
        for (auto& p : mParcalar) {
            if (p.acik) {
                if (p.gercek) {
                    p.ornek->RealtimeFinalize(p.ayar);
                } else {
                    p.ornek->ProcessFinalize();
                }
            }
        }
        mParcalar.clear();
    }

    void parcaIsle(ParcaKanal& p, const float* const* giris, float* const* cikis, int kare)
    {
        if (p.gercek) {
            EffectInstance::MessagePackage paket { p.ayar, nullptr };
            p.ornek->RealtimeProcessStart(paket);
        }
        for (std::size_t i = 0; i < static_cast<std::size_t>(kare); i += p.blok) {
            const auto n = std::min(p.blok, static_cast<std::size_t>(kare) - i);
            for (std::size_t g = 0; g < p.giris.size(); ++g) {
                const int k = p.ilk + static_cast<int>(g);
                p.giris[g] = k < mB.kanal ? giris[k] + i : giris[p.ilk] + i;
            }
            for (std::size_t c = 0; c < p.cikis.size(); ++c) {
                const int k = p.ilk + static_cast<int>(c);
                p.cikis[c] = k < mB.kanal ? cikis[k] + i : mSahte.data();
            }
            const auto islenen = p.gercek
                                 ? p.ornek->RealtimeProcess(0, p.ayar, p.giris.data(), p.cikis.data(), n)
                                 : p.ornek->ProcessBlock(p.ayar, p.giris.data(), p.cikis.data(), n);
            for (std::size_t c = 0; islenen < n && c < p.cikis.size(); ++c) {
                std::fill(p.cikis[c] + islenen, p.cikis[c] + n, 0.0f);
            }
        }
        if (p.gercek) {
            p.ornek->RealtimeProcessEnd(p.ayar);
        }
    }

    AudacityEfekti mA;
    Baglam mB;
    std::vector<double> mDegerler;
    std::vector<ParcaKanal> mParcalar;
    std::vector<float> mSahte;
};

class ParcaUyar final : public Parca
{
public:
    ParcaUyar(AudacityEfekti a, Baglam b) : mA(std::move(a)), mB(b) {}

    int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) override
    {
        return audacityCalistir(mA, mB, ses, degerler, ilerleme, sonuc);
    }

private:
    AudacityEfekti mA;
    Baglam mB;
};
}

double dbdenOrana(double db)
{
    return std::pow(10.0, db / 20.0);
}

double yuzdedenOrana(double yuzde)
{
    return yuzde / 100.0;
}

bool degerYaz(::Effect& e, EffectSettings& s, const wchar_t* anahtar, double deger)
{
    DegerYazici y(anahtar, deger);
    e.VisitSettings(y, s);
    return y.bulundu;
}

bool degerOku(const ::Effect& e, const EffectSettings& s, const wchar_t* anahtar, double& deger)
{
    DegerOkuyucu o(anahtar);
    e.VisitSettings(o, s);
    if (o.bulundu) {
        deger = o.deger;
    }
    return o.bulundu;
}

std::unique_ptr<Canli> audacityCanli(const AudacityEfekti& a, const Baglam& b)
{
    return std::make_unique<CanliUyar>(a, b);
}

std::unique_ptr<Parca> audacityParca(const AudacityEfekti& a, const Baglam& b)
{
    return std::make_unique<ParcaUyar>(a, b);
}

Izler izlereCevir(const Ses& ses, const Baglam& b, AudacityProject& proje)
{
    Izler c;
    c.liste = TrackList::Create(&proje);
    const auto kanal = ses.kanallar.size();
    const std::size_t grup = kanal == 2 ? 2 : 1;
    for (std::size_t k = 0; k < kanal; k += grup) {
        auto iz = WaveTrack::Create(grup, b.hiz);
        for (std::size_t j = 0; j < grup; ++j) {
            iz->kur(j, std::vector<float>(ses.kanallar[k + j]));
        }
        c.liste->Add(iz);
        c.kanalSayisi.push_back(static_cast<int>(grup));
    }
    return c;
}

void izlerdenAl(TrackList& liste, std::vector<std::vector<float>>& kanallar)
{
    kanallar.clear();
    long long n = 0;
    for (const auto* iz : liste.Any<const WaveTrack>()) {
        n = std::max(n, iz->boy() == 0 ? 0LL : iz->bas() + iz->boy());
    }
    n = std::max(n, 0LL);
    for (const auto* iz : liste.Any<const WaveTrack>()) {
        for (const auto pKanal : iz->Channels()) {
            std::vector<float> v(static_cast<std::size_t>(n));
            if (n > 0) {
                pKanal->GetFloats(v.data(), 0, v.size());
            }
            kanallar.push_back(std::move(v));
        }
    }
}

int audacityCalistir(const AudacityEfekti& a, const Baglam& b, const Ses& ses, const std::vector<double>& degerler,
                     Ilerleme& ilerleme, Sonuc& sonuc)
{
    ArayuzBagi bag(&ilerleme);
    try {
        AudacityProject proje(b.hiz);
        proje.t0 = static_cast<double>(ses.bas) / b.hiz;
        proje.t1 = static_cast<double>(ses.son) / b.hiz;
        WaveTrackFactory fabrika(b.hiz);
        auto izler = izlereCevir(ses, b, proje);
        proje.izler = izler.liste.get();
        auto efekt = a.yap();
        auto ayar = efekt->MakeSettings();
        ayar.extra.SetDuration(proje.t1 - proje.t0);
        for (std::size_t i = 0; i < a.baglantilar.size() && i < degerler.size(); ++i) {
            if (a.baglantilar[i].anahtar) {
                degerYaz(*efekt, ayar, a.baglantilar[i].anahtar, cevrilmis(a.baglantilar[i], degerler[i]));
            }
        }
        if (a.hazirla) {
            a.hazirla(*efekt, ayar, degerler);
        }
        if (auto* uretec = dynamic_cast<au::effects::GeneratorEffect*>(efekt.get())) {
            uretec->init(&ayar);
        }
        NotifyingSelectedRegion secim;
        secim.setTimes(proje.t0, proje.t1);
        const bool tamam = efekt->DoEffect(ayar, EffectBase::DefaultInstanceFinder(*efekt), b.hiz, izler.liste.get(),
                                           &fabrika, secim, 0, nullptr);
        if (ilerleme.iptal()) {
            return EFEKT_IPTAL;
        }
        if (!tamam) {
            auto* durum = dynamic_cast<StatefulEffectBase*>(efekt.get());
            const auto son = durum ? durum->GetLastError() : std::string();
            hataYaz(!son.empty() ? son : !bag.mesaj.empty() ? bag.mesaj : "Efekt sonuc vermedi");
            return EFEKT_HATA_ISLEM;
        }
        izlerdenAl(*izler.liste, sonuc.kanallar);
        for (const auto* iz : izler.liste->Any<const LabelTrack>()) {
            for (int i = 0; i < iz->GetNumLabels(); ++i) {
                const auto* e = iz->GetLabel(i);
                sonuc.araliklar.push_back({ std::llround(e->getT0() * b.hiz), std::llround(e->getT1() * b.hiz),
                                            e->title.ToStdString() });
            }
        }
        if (a.topla) {
            a.topla(*efekt, *izler.liste, sonuc);
        }
        return EFEKT_TAMAM;
    } catch (const MessageBoxException& e) {
        hataYaz(e.ErrorMessage().translated().toStdString());
        return EFEKT_HATA_ISLEM;
    } catch (const UserException&) {
        return EFEKT_IPTAL;
    }
}
}
