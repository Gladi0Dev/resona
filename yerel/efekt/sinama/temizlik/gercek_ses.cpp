#include "yardimci.h"

#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <fstream>

#include "au3-fft/FFT.h"

using namespace sinama;
using namespace temizlikSinama;

namespace {
struct Dosya
{
    std::vector<float> ses;
    double hiz = 0;
};

Dosya oku(const std::filesystem::path& p, double enUzunSn)
{
    std::ifstream f(p, std::ios::binary);
    char b[12] {};
    Dosya d;
    if (!f.read(b, 12) || std::memcmp(b, "RIFF", 4) != 0 || std::memcmp(b + 8, "WAVE", 4) != 0) {
        return d;
    }
    std::uint16_t tur = 0, kanal = 0, bit = 0;
    std::uint32_t hiz = 0;
    char im[4];
    std::uint32_t boy = 0;
    while (f.read(im, 4) && f.read(reinterpret_cast<char*>(&boy), 4)) {
        if (std::memcmp(im, "fmt ", 4) == 0 && boy >= 16) {
            std::vector<char> v(boy + (boy & 1));
            f.read(v.data(), static_cast<std::streamsize>(v.size()));
            std::memcpy(&tur, v.data(), 2);
            std::memcpy(&kanal, v.data() + 2, 2);
            std::memcpy(&hiz, v.data() + 4, 4);
            std::memcpy(&bit, v.data() + 14, 2);
        } else if (std::memcmp(im, "data", 4) == 0) {
            const bool gercel = tur == 3 && bit == 32;
            if ((!gercel && (tur != 1 || (bit != 16 && bit != 24))) || kanal == 0 || hiz < 8000 || hiz > 192000) {
                return d;
            }
            const std::size_t bayt = bit / 8;
            const std::size_t cerceve = bayt * kanal;
            const auto n = std::min<std::size_t>(boy / cerceve, static_cast<std::size_t>(hiz * enUzunSn));
            std::vector<unsigned char> v(n * cerceve);
            f.read(reinterpret_cast<char*>(v.data()), static_cast<std::streamsize>(v.size()));
            if (f) {
                d.hiz = hiz;
                for (std::size_t i = 0; i < n; ++i) {
                    float x = 0;
                    if (gercel) {
                        std::memcpy(&x, v.data() + i * cerceve, 4);
                    } else {
                        std::uint32_t t = 0;
                        for (std::size_t j = 0; j < bayt; ++j) {
                            t |= static_cast<std::uint32_t>(v[i * cerceve + j]) << (8 * (4 - bayt + j));
                        }
                        x = static_cast<float>(static_cast<double>(static_cast<std::int32_t>(t)) / 2147483648.0);
                    }
                    d.ses.push_back(std::isfinite(x) ? x : 0.0f);
                }
            }
            return d;
        } else {
            f.seekg(boy + (boy & 1), std::ios::cur);
        }
    }
    return d;
}

double ortanca(std::vector<double> v)
{
    std::sort(v.begin(), v.end());
    return v.empty() ? 0 : v[v.size() / 2];
}
}

SINAMA("gercek konusma: tiz kaybi ve kalan gurultu (RESONA_SES_KLASORU verilirse)")
{
    const char* klasor = std::getenv("RESONA_SES_KLASORU");
    if (!klasor) {
        std::printf("    ATLANDI: RESONA_SES_KLASORU yok\n");
        return;
    }
    constexpr int bant = 4;
    constexpr double sinir[bant + 1] { 100, 1000, 4000, 8000, 14000 };
    struct Tarz { const char* ad; int azaltma; int yumusatma; bool koru; };
    const Tarz tarzlar[] { { "6 dB, yumusatma 6, kapali", 6, 6, false }, { "6 dB, yumusatma 6, acik", 6, 6, true },
                           { "12 dB, yumusatma 6, kapali", 12, 6, false }, { "12 dB, yumusatma 6, acik", 12, 6, true },
                           { "12 dB, yumusatma 0", 12, 0, false } };
    std::vector<double> kayip[std::size(tarzlar)][bant];
    std::vector<double> kalan[std::size(tarzlar)];
    std::vector<double> seviye;

    int sayi = 0;
    for (const auto& e : std::filesystem::directory_iterator(klasor)) {
        if (e.path().extension() != ".wav" || sayi >= 31) {
            continue;
        }
        const auto d = oku(e.path(), 20);
        const auto cer = static_cast<std::size_t>(d.hiz / 20);
        if (cer == 0 || d.ses.size() < cer * 80) {
            continue;
        }
        std::vector<double> guc;
        for (std::size_t i = 0; i + cer <= d.ses.size(); i += cer) {
            guc.push_back(etkinDeger(d.ses, i, i + cer));
        }
        constexpr std::size_t uz = 12;
        std::vector<std::pair<double, std::size_t>> sessiz;
        for (std::size_t i = 0; i + uz <= guc.size(); ++i) {
            sessiz.emplace_back(*std::max_element(guc.begin() + i, guc.begin() + i + uz), i);
        }
        std::sort(sessiz.begin(), sessiz.end());
        const auto p = sessiz[0].second;
        const auto q = std::find_if(sessiz.begin(), sessiz.end(), [&](const auto& s) {
            return s.second + uz <= p || s.second >= p + uz;
        });
        if (sessiz[0].first < 1e-6 || q == sessiz.end() || q->first > sessiz[0].first * 2) {
            continue;
        }
        ++sayi;
        const Kanallar ses { d.ses };
        std::vector<float> w(2048), po(1025);
        const auto olcBant = [&](const std::vector<float>& v, std::size_t i, double (&b)[bant]) {
            for (std::size_t j = 0; j < 2048; ++j) {
                w[j] = v[i + j] * static_cast<float>(0.5 - 0.5 * std::cos(6.283185307 * static_cast<double>(j) / 2048));
            }
            PowerSpectrum(2048, w.data(), po.data());
            for (int k = 0; k < bant; ++k) {
                b[k] = 0;
                for (std::size_t j = 1; j < 1024; ++j) {
                    const double f = static_cast<double>(j) * d.hiz / 2048;
                    b[k] += f >= sinir[k] && f < sinir[k + 1] ? po[j] : 0;
                }
            }
        };
        double gb[bant] {};
        int gs = 0;
        for (std::size_t i = p * cer; i + 2048 <= (p + uz) * cer; i += 1024, ++gs) {
            double b[bant];
            olcBant(d.ses, i, b);
            for (int k = 0; k < bant; ++k) {
                gb[k] += b[k];
            }
        }
        seviye.push_back(db(etkinDeger(d.ses, q->second * cer, (q->second + uz) * cer)
                            / etkinDeger(d.ses, p * cer, (p + uz) * cer)));
        Ornek o("gurultu-azalt", d.hiz, 1, 512);
        BEKLE(ogret(o, ses, static_cast<std::int64_t>(p * cer), static_cast<std::int64_t>((p + uz) * cer)) == EFEKT_TAMAM);
        for (std::size_t t = 0; t < std::size(tarzlar); ++t) {
            ayarla(o, { tarzlar[t].azaltma, 6, tarzlar[t].yumusatma, 0 }, tarzlar[t].koru);
            const auto c = parcaKos(o, ses);
            BEKLE(c.kod == EFEKT_TAMAM);
            std::vector<double> f[bant];
            for (std::size_t i = 0; i + 2048 <= d.ses.size(); i += 2048) {
                double g[bant], s[bant];
                olcBant(d.ses, i, g);
                olcBant(c.ses[0], i, s);
                for (int k = 0; k < bant; ++k) {
                    if (g[k] > gb[k] / gs * 10) {
                        f[k].push_back(10 * std::log10(s[k] / g[k]));
                    }
                }
            }
            for (int k = 0; k < bant; ++k) {
                if (f[k].size() >= 10) {
                    kayip[t][k].push_back(ortanca(f[k]));
                }
            }
            const auto a = q->second * cer, z = (q->second + uz) * cer;
            kalan[t].push_back(db(etkinDeger(c.ses[0], a, z) / etkinDeger(d.ses, a, z)));
        }
    }
    std::printf("    %d kayit; sayilar kayitlarin ortancasi (en kotu); baska sessiz yer profil yerinden %+.1f dB\n", sayi,
                ortanca(seviye));
    for (std::size_t t = 0; t < std::size(tarzlar); ++t) {
        std::printf("    %-28s", tarzlar[t].ad);
        for (int k = 0; k < bant; ++k) {
            const auto& v = kayip[t][k];
            std::printf(" %5.0f-%5.0f Hz %+.2f (%+.2f) n=%zu;", sinir[k], sinir[k + 1], ortanca(v),
                        v.empty() ? 0.0 : *std::min_element(v.begin(), v.end()), v.size());
        }
        std::printf(" baska sessiz yer %+.2f dB\n", ortanca(kalan[t]));
    }
}

SINAMA("gercek konusma: bilinen gurultu eklenince temiz sese yakinlik (RESONA_SES_KLASORU verilirse)")
{
    const char* klasor = std::getenv("RESONA_SES_KLASORU");
    if (!klasor) {
        std::printf("    ATLANDI: RESONA_SES_KLASORU yok\n");
        return;
    }
    struct Tarz { const char* ad; int azaltma; int yumusatma; bool koru; };
    const Tarz tarzlar[] { { "12 dB, yumusatma 6, kapali", 12, 6, false }, { "12 dB, yumusatma 6, acik", 12, 6, true },
                           { "12 dB, yumusatma 0", 12, 0, false } };
    for (const double oran : { 40.0, 25.0 }) {
        std::vector<double> tiz[std::size(tarzlar)], iyilesme[std::size(tarzlar)];
        int sayi = 0;
        for (const auto& e : std::filesystem::directory_iterator(klasor)) {
            if (e.path().extension() != ".wav" || sayi >= 12) {
                continue;
            }
            const auto d = oku(e.path(), 10);
            if (d.hiz != 48000 || d.ses.size() < 48000 * 5) {
                continue;
            }
            const double g = etkinDeger(d.ses, 0, d.ses.size()) * std::pow(10.0, -oran / 20);
            if (g < 1e-6) {
                continue;
            }
            ++sayi;
            const Kanallar temiz { d.ses };
            const auto giris = topla(temiz, gauss(1, d.ses.size(), g, 91));
            Ornek o("gurultu-azalt", d.hiz, 1, 512);
            BEKLE(ogret(o, gauss(1, 96000, g, 92)) == EFEKT_TAMAM);
            std::vector<float> w(2048), po(1025);
            const auto bant = [&](const std::vector<float>& v, std::size_t i) {
                for (std::size_t j = 0; j < 2048; ++j) {
                    w[j] = v[i + j] * static_cast<float>(0.5 - 0.5 * std::cos(6.283185307 * static_cast<double>(j) / 2048));
                }
                PowerSpectrum(2048, w.data(), po.data());
                double b = 0;
                for (std::size_t j = 171; j < 342; ++j) {
                    b += po[j];
                }
                return b;
            };
            const double gb = 171 * 2048 * 0.375 * g * g;
            const auto hata = [&](const Kanallar& c) {
                return etkinDeger(topla(c, temiz, -1)[0], 0, d.ses.size());
            };
            for (std::size_t t = 0; t < std::size(tarzlar); ++t) {
                ayarla(o, { tarzlar[t].azaltma, 6, tarzlar[t].yumusatma, 0 }, tarzlar[t].koru);
                const auto c = parcaKos(o, giris);
                std::vector<double> f;
                for (std::size_t i = 0; i + 2048 <= d.ses.size(); i += 2048) {
                    const double b = bant(temiz[0], i);
                    if (b > gb && b < gb * 30) {
                        f.push_back(10 * std::log10(bant(c.ses[0], i) / b));
                    }
                }
                if (f.size() >= 8) {
                    tiz[t].push_back(ortanca(f));
                }
                iyilesme[t].push_back(db(hata(giris) / hata(c.ses)));
            }
        }
        std::printf("    konusma/gurultu %.0f dB, %d kayit\n", oran, sayi);
        for (std::size_t t = 0; t < std::size(tarzlar); ++t) {
            std::printf("      %-28s 4-8 kHz seviyesi temiz sese gore %+.2f dB (n=%zu); SNR kazanci %+.2f dB\n",
                        tarzlar[t].ad, ortanca(tiz[t]), tiz[t].size(), ortanca(iyilesme[t]));
        }
    }
}
