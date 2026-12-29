#pragma once

#include "XMLTagHandler.h"
#include "au3-exceptions/AudacityException.h"
#include "au3-preferences/Prefs.h"
#include "au3-strings/TranslatableString.h"

class XMLFileWriter final : public XMLWriter
{
public:
    XMLFileWriter(const wxString&, const TranslatableString&, bool = false) {}
    void Commit() {}
};
