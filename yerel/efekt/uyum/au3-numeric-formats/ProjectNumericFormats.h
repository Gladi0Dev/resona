#pragma once

#include "NumericConverterFormats.h"
#include "au3-project/Project.h"

class ProjectNumericFormats
{
public:
    static ProjectNumericFormats Get(const AudacityProject&) { return {}; }
    NumericFormatID GetSelectionFormat() const { return NumericConverterFormats::HoursMinsSecondsFormat().Internal(); }
};
