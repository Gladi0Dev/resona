#pragma once

#include <exception>
#include <new>
#include <stdexcept>
#include <string>

#include "arayuz.h"
#include "cekirdek.h"

namespace resona::efekt {
template<typename F>
int koru(const F& f)
{
    try {
        return f();
    } catch (const std::bad_alloc&) {
        hataYaz("Bellek yetmedi");
        return EFEKT_HATA_BELLEK;
    } catch (const std::length_error&) {
        hataYaz("Bellek yetmedi");
        return EFEKT_HATA_BELLEK;
    } catch (const std::exception& e) {
        hataYaz(e.what());
        return EFEKT_HATA_ISLEM;
    } catch (...) {
        const auto m = suanHataMetni();
        hataYaz(m.empty() ? "Bilinmeyen hata" : m);
        return EFEKT_HATA_ISLEM;
    }
}}
