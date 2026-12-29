/* Declarations derived from Audacity 4.0.2 (Copyright the Audacity Team, GPL-2.0-or-later). Modified for Resona, 2026-12-29: reduced to a single in-memory track. */
#pragma once

#include <memory>
#include <string>

#include "../../resona_muse.h"

class Effect;
class EffectInstanceEx;
class EffectSettingsAccess;
struct EffectSettings;

namespace au::effects {
using secs_t = muse::secs_t;
using percent_t = muse::number_t<float>;
using ratio_t = muse::ratio_t;
using db_t = muse::db_t;
using rms_t = float;

using EffectId = muse::String;
using Effect = ::Effect;
using EffectInstanceId = int;
using EffectInstance = ::EffectInstanceEx;
using EffectSettings = ::EffectSettings;
using EffectSettingsAccess = ::EffectSettingsAccess;
using EffectSettingsAccessPtr = std::shared_ptr<EffectSettingsAccess>;
using TrackId = long;
}
