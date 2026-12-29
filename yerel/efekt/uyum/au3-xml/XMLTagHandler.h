#pragma once

#include <charconv>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "../resona_wx.h"

class XMLAttributeValueView
{
public:
    XMLAttributeValueView() = default;
    explicit XMLAttributeValueView(std::string_view v) : m(v) {}
    template<typename T>
    bool TryGet(T& d) const
    {
        T x {};
        const auto r = std::from_chars(m.data(), m.data() + m.size(), x);
        if (m.empty() || r.ec != std::errc() || r.ptr != m.data() + m.size()) {
            return false;
        }
        d = x;
        return true;
    }
    template<typename T>
    T Get(T yoksa = {}) const { TryGet(yoksa); return yoksa; }
    wxString ToWString() const { return wxString(std::string(m)); }
private:
    std::string_view m;
};

using AttributesList = std::vector<std::pair<std::string_view, XMLAttributeValueView>>;

class XMLWriter
{
public:
    virtual ~XMLWriter() = default;
    void StartTag(const wxString&) {}
    void EndTag(const wxString&) {}
    template<typename T>
    void WriteAttr(const wxString&, const T&, int = -1) {}
};

class XMLTagHandler
{
public:
    virtual ~XMLTagHandler() = default;
    virtual bool HandleXMLTag(const std::string_view&, const AttributesList&) = 0;
    virtual void HandleXMLEndTag(const std::string_view&) {}
    virtual void HandleXMLContent(const std::string_view&) {}
    virtual XMLTagHandler* HandleXMLChild(const std::string_view&) = 0;
};
