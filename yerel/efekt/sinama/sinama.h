#pragma once

#include <cmath>
#include <cstdint>
#include <cstdio>
#include <functional>
#include <string>
#include <vector>

#include "efekt/efekt.h"

namespace sinama {
struct Kayit
{
    Kayit(const char* ad, void (*is)()) noexcept;
    const char* ad;
    void (*is)();
    Kayit* sonraki;
};

void sonuc(bool gecti, const char* ifade, const char* dosya, int satir);
void olc(const char* ad, double deger, const char* birim);

long long tahsisSayisi() noexcept;

using Kanallar = std::vector<std::vector<float>>;

class Korumali
{
public:
    explicit Korumali(const Kanallar& k);
    Korumali(int kanal, int kare, float deger);
    ~Korumali();
    Korumali(const Korumali&) = delete;
    Korumali& operator=(const Korumali&) = delete;
    const float* const* oku() const { return mSabit.data(); }
    float* const* yaz() const { return mUc.data(); }
    Kanallar al() const;
    void yalnizOkunur();
private:
    void kur(int kanal, int kare);
    std::vector<float*> mUc;
    std::vector<const float*> mSabit;
    std::vector<void*> mTaban;
    std::vector<std::size_t> mBoy;
    int mKare = 0;
};

Kanallar gurultu(int kanal, int kare, float seviye, unsigned tohum = 1);
Kanallar sinus(int kanal, int kare, double hiz, double frekans, float seviye);
double etkinDeger(const std::vector<float>& v, std::size_t bas, std::size_t son);
double db(double oran);
bool birebir(const Kanallar& a, const Kanallar& b);
double enBuyukFark(const Kanallar& a, const Kanallar& b);

struct Ornek
{
    Ornek(const char* kimlik, double hiz, int kanal, int encok);
    ~Ornek() { efekt_sil(o); }
    Ornek(const Ornek&) = delete;
    Ornek& operator=(const Ornek&) = delete;
    operator efekt_ornek*() const { return o; }
    efekt_ornek* o;
    int32_t hata = 0;
};

Kanallar canliKos(efekt_ornek* o, const Kanallar& giris, int blok, int* uyari = nullptr);

struct ParcaSonucu
{
    int kod = 0;
    Kanallar ses;
    std::vector<efekt_aralik> araliklar;
};

ParcaSonucu parcaKos(efekt_ornek* o, const Kanallar& giris, std::int64_t bas = 0, std::int64_t son = 0,
                     efekt_ilerleme f = nullptr, void* kullanici = nullptr);
}

#define SINAMA_BIRLESTIR_(a, b) a##b
#define SINAMA_BIRLESTIR(a, b) SINAMA_BIRLESTIR_(a, b)
#define SINAMA(ad) \
    static void SINAMA_BIRLESTIR(sinama_, __LINE__)(); \
    static ::sinama::Kayit SINAMA_BIRLESTIR(kayit_, __LINE__) { ad, SINAMA_BIRLESTIR(sinama_, __LINE__) }; \
    static void SINAMA_BIRLESTIR(sinama_, __LINE__)()
#define BEKLE(ifade) ::sinama::sonuc(static_cast<bool>(ifade), #ifade, __FILE__, __LINE__)
