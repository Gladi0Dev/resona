#pragma once

#include <stddef.h>
#include <stdint.h>

#if defined(_WIN32) && defined(EFEKT_KUR)
#define EFEKT_API __declspec(dllexport)
#elif defined(_WIN32) && defined(EFEKT_KULLAN)
#define EFEKT_API __declspec(dllimport)
#else
#define EFEKT_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

#define EFEKT_SURUM 2
#define EFEKT_ENCOK_KANAL 32
#define EFEKT_ENCOK_BLOK 65536
#define EFEKT_ENCOK_DUGUM 64
#define EFEKT_ENAZ_HIZ 1000.0
#define EFEKT_ENCOK_HIZ 768000.0

enum {
    EFEKT_TAMAM = 0,
    EFEKT_UYARI_BOZUK_GIRIS = 1,
    EFEKT_UYARI_BOZUK_CIKIS = 2,
    EFEKT_UYARI_GECIKME = 4,
    EFEKT_HATA_ARGUMAN = -1,
    EFEKT_HATA_BULUNAMADI = -2,
    EFEKT_HATA_BELLEK = -3,
    EFEKT_HATA_DESTEK_YOK = -4,
    EFEKT_HATA_AYNI_ARABELLEK = -5,
    EFEKT_HATA_ISLEM = -6,
    EFEKT_IPTAL = -7,
    EFEKT_HATA_PROFIL_YOK = -8
};

enum {
    EFEKT_YETENEK_CANLI = 1,
    EFEKT_YETENEK_PARCA = 2,
    EFEKT_YETENEK_OGRENIR = 4,
    EFEKT_YETENEK_COZUMLER = 8,
    EFEKT_YETENEK_BOY_DEGISTIRIR = 16,
    EFEKT_YETENEK_DENETIM_KANALI = 32
};

enum {
    EFEKT_PARAMETRE_SAYI = 0,
    EFEKT_PARAMETRE_TAM = 1,
    EFEKT_PARAMETRE_ACKAPA = 2,
    EFEKT_PARAMETRE_SECIM = 3
};

typedef struct efekt_parametre {
    const char* kimlik;
    const char* ad;
    const char* birim;
    double enaz;
    double encok;
    double varsayilan;
    int32_t tur;
    int32_t duzeltme;
    const char* const* secenekler;
} efekt_parametre;

typedef struct efekt_tanim {
    const char* kimlik;
    const char* ad;
    const char* grup;
    const char* kaynak;
    const char* lisans;
    uint32_t yetenek;
    int32_t parametre_sayisi;
    const efekt_parametre* parametreler;
} efekt_tanim;

typedef struct efekt_ornek efekt_ornek;
typedef struct efekt_sonuc efekt_sonuc;

typedef struct efekt_parca {
    const float* const* kanallar;
    int64_t kare;
    int64_t secim_bas;
    int64_t secim_son;
} efekt_parca;

typedef struct efekt_aralik {
    int64_t bas;
    int64_t son;
    const char* etiket;
} efekt_aralik;

typedef struct efekt_olcer {
    float azaltma_db;
    float hedef_db;
    float giris_db;
    float cikis_db;
} efekt_olcer;

typedef struct efekt_dugum {
    const char* kimlik;
    const double* degerler;
    int32_t deger_sayisi;
    int32_t etkin;
    double karisim;
} efekt_dugum;

typedef struct efekt_zincir efekt_zincir;

typedef int32_t (*efekt_ilerleme)(void* kullanici, double oran);

EFEKT_API int32_t efekt_surum(void);
EFEKT_API int32_t efekt_sayisi(void);
EFEKT_API const efekt_tanim* efekt_tanimi(int32_t sira);
EFEKT_API const efekt_tanim* efekt_bul(const char* kimlik);
EFEKT_API int32_t efekt_kayit_hatasi(void);

EFEKT_API efekt_ornek* efekt_olustur(const char* kimlik, double hiz, int32_t kanal, int32_t encok_kare, int32_t* hata);
EFEKT_API void efekt_sil(efekt_ornek* o);
EFEKT_API int32_t efekt_parametre_sirasi(const efekt_ornek* o, const char* kimlik);
EFEKT_API int32_t efekt_ayarla(efekt_ornek* o, const char* kimlik, double deger);
EFEKT_API int32_t efekt_ayarla_sira(efekt_ornek* o, int32_t sira, double deger);
EFEKT_API int32_t efekt_ayarla_toplu(efekt_ornek* o, const double* degerler, int32_t sayi);
EFEKT_API double efekt_deger(const efekt_ornek* o, int32_t sira);

EFEKT_API int32_t efekt_isle(efekt_ornek* o, const float* const* giris, float* const* cikis, int32_t kare);
EFEKT_API int32_t efekt_gecikme(const efekt_ornek* o);
EFEKT_API int64_t efekt_kuyruk(const efekt_ornek* o);
EFEKT_API int32_t efekt_bosalt(efekt_ornek* o, float* const* cikis, int32_t kare);
EFEKT_API int32_t efekt_sifirla(efekt_ornek* o);
EFEKT_API int32_t efekt_olcer_oku(efekt_ornek* o, efekt_olcer* olcer);

EFEKT_API efekt_zincir* efekt_zincir_olustur(const efekt_dugum* dugumler, int32_t sayi, double hiz, int32_t kanal,
                                             int32_t encok_kare, int32_t* hata);
EFEKT_API void efekt_zincir_sil(efekt_zincir* z);
EFEKT_API int32_t efekt_zincir_ayarla(efekt_zincir* z, int32_t dugum, int32_t sira, double deger);
EFEKT_API int32_t efekt_zincir_ayarla_toplu(efekt_zincir* z, int32_t dugum, const double* degerler, int32_t sayi);
EFEKT_API int32_t efekt_zincir_etkin(efekt_zincir* z, int32_t dugum, int32_t etkin);
EFEKT_API int32_t efekt_zincir_karisim(efekt_zincir* z, int32_t dugum, double karisim);
EFEKT_API int32_t efekt_zincir_bakim(efekt_zincir* z);
EFEKT_API int32_t efekt_zincir_isle(efekt_zincir* z, const float* const* giris, const float* denetim,
                                    float* const* cikis, int32_t kare);
EFEKT_API int32_t efekt_zincir_gecikme(const efekt_zincir* z);
EFEKT_API int64_t efekt_zincir_kuyruk(const efekt_zincir* z);
EFEKT_API int32_t efekt_zincir_sifirla(efekt_zincir* z);
EFEKT_API int32_t efekt_zincir_olcer_oku(efekt_zincir* z, int32_t dugum, efekt_olcer* olcer);

EFEKT_API int32_t efekt_ogren(efekt_ornek* o, const efekt_parca* p, efekt_ilerleme ilerleme, void* kullanici);
EFEKT_API int64_t efekt_profil_al(const efekt_ornek* o, uint8_t* alan, int64_t boy);
EFEKT_API int32_t efekt_profil_ver(efekt_ornek* o, const uint8_t* alan, int64_t boy);
EFEKT_API int32_t efekt_parca_isle(efekt_ornek* o, const efekt_parca* p, efekt_ilerleme ilerleme, void* kullanici,
                                   efekt_sonuc** sonuc);

EFEKT_API int64_t efekt_sonuc_kare(const efekt_sonuc* s);
EFEKT_API int32_t efekt_sonuc_kanal(const efekt_sonuc* s);
EFEKT_API const float* efekt_sonuc_veri(const efekt_sonuc* s, int32_t kanal);
EFEKT_API int32_t efekt_sonuc_aralik_sayisi(const efekt_sonuc* s);
EFEKT_API int32_t efekt_sonuc_aralik(const efekt_sonuc* s, int32_t sira, efekt_aralik* aralik);
EFEKT_API int32_t efekt_sonuc_olcum(const efekt_sonuc* s, const char* kimlik, double* deger);
EFEKT_API int32_t efekt_sonuc_olcum_sayisi(const efekt_sonuc* s);
EFEKT_API const char* efekt_sonuc_olcum_adi(const efekt_sonuc* s, int32_t sira);
EFEKT_API int32_t efekt_sonuc_uyari(const efekt_sonuc* s);
EFEKT_API void efekt_sonuc_sil(efekt_sonuc* s);

EFEKT_API const char* efekt_son_hata(void);

#ifdef __cplusplus
}
#endif
