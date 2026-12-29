#include "../sinama.h"

#include <atomic>
#include <thread>

using namespace sinama;

SINAMA("olcer: C arayuzunden okunur")
{
    for (const char* ad : { "kompresor", "limiter", "gurultu-kapisi", "otomatik-kisma" }) {
        Ornek o(ad, 48000, 2, 480);
        canliKos(o, Kanallar(2, std::vector<float>(96000, std::string(ad) == "gurultu-kapisi" ? 0.001f : 0.9f)), 480);
        efekt_olcer m {};
        BEKLE(efekt_olcer_oku(o, &m) == EFEKT_TAMAM);
        olc(ad, m.azaltma_db, "dB");
        BEKLE(m.azaltma_db < -1 && m.giris_db > -61);
    }
    efekt_olcer m {};
    BEKLE(efekt_olcer_oku(nullptr, &m) == EFEKT_HATA_ARGUMAN);
    Ornek e("kapi-esigi-oner", 48000, 1, 480);
    BEKLE(efekt_olcer_oku(e, &m) == EFEKT_HATA_DESTEK_YOK);
}

SINAMA("olcer: ses islenirken baska is parcacigindan okuma ve ayarlama")
{
    Ornek o("kompresor", 48000, 2, 480);
    std::atomic<bool> dur { false };
    std::atomic<int> okuma { 0 };
    std::thread t([&] {
        while (!dur) {
            efekt_olcer m {};
            efekt_olcer_oku(o, &m);
            efekt_ayarla(o, "on-bakis", okuma % 100);
            ++okuma;
        }
    });
    const auto g = gurultu(2, 480, 0.9f);
    std::vector<float> a(480), b(480);
    const float* gu[] { g[0].data(), g[1].data() };
    float* cu[] { a.data(), b.data() };
    bool saglam = true;
    for (int i = 0; i < 20000; ++i) {
        saglam = saglam && efekt_isle(o, gu, cu, 480) == EFEKT_TAMAM;
    }
    dur = true;
    t.join();
    BEKLE(saglam && okuma > 0);
}
