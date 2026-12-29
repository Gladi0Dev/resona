#pragma once

#include "XMLWriter.h"

class XMLFileReader
{
public:
    bool Parse(XMLTagHandler*, const wxString&) { return false; }
    TranslatableString GetErrorStr() const { return {}; }
};
