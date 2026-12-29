#pragma once

#include "au3-components/ComponentInterfaceSymbol.h"

namespace NumericConverterFormats {
inline NumericFormatSymbol HoursMinsSecondsFormat() { return { wxString(L"hh:mm:ss") }; }
inline NumericFormatSymbol TimeAndSampleFormat() { return { wxString(L"hh:mm:ss + samples") }; }
inline NumericFormatSymbol DefaultSelectionFormat() { return { wxString(L"hh:mm:ss + milliseconds") }; }
}
