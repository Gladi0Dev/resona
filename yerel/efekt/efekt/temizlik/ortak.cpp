#include "ortak.h"

#include <cstring>

namespace resona::efekt::temizlik {
void hatayiTurkceYaz()
{
    static constexpr const char* sozluk[][2] {
        { "Selected noise profile is too short.", "Gürültü örneği çok kısa: en az 2048 örnek seçin" },
        { "The sample rate of the noise profile must match that of the sound to be processed.",
          "Gürültü profili başka bir örnekleme hızında alınmış; profili yeniden alın" },
        { "Selection must be larger than 4096 samples.", "Seçim 4096 örnekten uzun olmalı" },
        { "The Repair effect needs some data to go on.",
          "Onarım için bozuk yerin en az bir yanında sağlam ses olmalı" },
        { "The Repair effect is intended to be used on very short sections",
          "Onarım en çok 128 örneklik yerler içindir; daha dar bir yer seçin" },
    };
    const std::string h = efekt_son_hata();
    for (const auto& s : sozluk) {
        if (h.rfind(s[0], 0) == 0) {
            hataYaz(s[1]);
            return;
        }
    }
}
}
