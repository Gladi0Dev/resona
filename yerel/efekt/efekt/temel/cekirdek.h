#pragma once

#include <cstdint>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <vector>

#include "../efekt.h"

namespace resona::efekt {
struct Baglam
{
    double hiz;
    int kanal;
    int encokKare;
};

class Canli
{
public:
    virtual ~Canli() = default;
    virtual void planla(const std::vector<double>&) {}
    virtual void ayarla(int, double) noexcept {}
    virtual void isle(const float* const* giris, float* const* cikis, int kare) noexcept = 0;
    virtual void sifirla() = 0;
    virtual int gecikme() const noexcept { return 0; }
    virtual std::int64_t kuyruk() const noexcept { return 0; }
};

class Ilerleme
{
public:
    Ilerleme(efekt_ilerleme f, void* kullanici) : mF(f), mKullanici(kullanici) {}
    bool bildir(double oran);
    bool iptal() const { return mIptal; }
private:
    efekt_ilerleme mF;
    void* mKullanici;
    bool mIptal = false;
};

struct Ses
{
    std::vector<std::vector<float>> kanallar;
    std::int64_t kare = 0;
    std::int64_t bas = 0;
    std::int64_t son = 0;
};

struct Aralik
{
    std::int64_t bas;
    std::int64_t son;
    std::string etiket;
};

struct Sonuc
{
    std::vector<std::vector<float>> kanallar;
    std::vector<Aralik> araliklar;
    std::map<std::string, double> olcumler;
    int uyari = 0;
};

class Parca
{
public:
    virtual ~Parca() = default;
    virtual int isle(const Ses& ses, const std::vector<double>& degerler, Ilerleme& ilerleme, Sonuc& sonuc) = 0;
    virtual int ogren(const Ses&, const std::vector<double>&, Ilerleme&) { return EFEKT_HATA_DESTEK_YOK; }
    virtual std::vector<std::uint8_t> profil() const { return {}; }
    virtual int profil(const std::uint8_t*, std::size_t) { return EFEKT_HATA_DESTEK_YOK; }
};

using CanliYapici = std::function<std::unique_ptr<Canli>(const Baglam&)>;
using ParcaYapici = std::function<std::unique_ptr<Parca>(const Baglam&)>;

enum class Gecis { durumlu, dogrusal };

struct Tanim
{
    const char* kimlik;
    const char* ad;
    const char* grup;
    const char* kaynak;
    const char* lisans;
    std::vector<efekt_parametre> parametreler;
    CanliYapici canli;
    ParcaYapici parca;
    std::uint32_t ekYetenek = 0;
    Gecis gecis = Gecis::durumlu;
};

class Kayit
{
public:
    explicit Kayit(Tanim (*yap)()) noexcept;
    Tanim (*const yap)();
    const Kayit* const sonraki;
};

const Tanim* tanimBul(const char* kimlik);
void hataYaz(std::string s);
double sinirla(const efekt_parametre& p, double deger);

inline efekt_parametre sayi(const char* kimlik, const char* ad, const char* birim, double enaz, double encok, double vars)
{
    return { kimlik, ad, birim, enaz, encok, vars, EFEKT_PARAMETRE_SAYI, 0, nullptr };
}

inline efekt_parametre tam(const char* kimlik, const char* ad, const char* birim, double enaz, double encok, double vars)
{
    return { kimlik, ad, birim, enaz, encok, vars, EFEKT_PARAMETRE_TAM, 0, nullptr };
}

inline efekt_parametre acKapa(const char* kimlik, const char* ad, bool vars)
{
    return { kimlik, ad, "", 0, 1, vars ? 1.0 : 0.0, EFEKT_PARAMETRE_ACKAPA, 0, nullptr };
}

template<std::size_t N>
efekt_parametre secim(const char* kimlik, const char* ad, const char* const (&secenekler)[N], int vars)
{
    return { kimlik, ad, "", 0, static_cast<double>(N - 1), static_cast<double>(vars), EFEKT_PARAMETRE_SECIM, 0,
             secenekler };
}

inline efekt_parametre duzeltme(efekt_parametre p)
{
    p.duzeltme = 1;
    return p;
}
}

#define EFEKT_BIRLESTIR_(a, b) a##b
#define EFEKT_BIRLESTIR(a, b) EFEKT_BIRLESTIR_(a, b)
#define EFEKT_KAYDET(yap) \
    static const ::resona::efekt::Kayit EFEKT_BIRLESTIR(sKayit, __LINE__) { yap }
