#include "arayuz.h"

#include <mutex>

#include "cekirdek.h"

#include "au3-basic-ui/BasicUI.h"
#include "au3-exceptions/AudacityException.h"
#include "au3-exceptions/UserException.h"

namespace resona::efekt {
namespace {
thread_local ArayuzBagi* tBag = nullptr;

class Gosterge final : public BasicUI::ProgressDialog
{
public:
    BasicUI::ProgressResult Poll(unsigned long long pay, unsigned long long payda, const TranslatableString&) override
    {
        const double oran = payda == 0 ? 0.0 : static_cast<double>(pay) / static_cast<double>(payda);
        const bool devam = !tBag || !tBag->ilerleme || tBag->ilerleme->bildir(oran);
        return devam ? BasicUI::ProgressResult::Success : BasicUI::ProgressResult::Cancelled;
    }
    bool Cancelled() const override { return tBag && tBag->ilerleme && tBag->ilerleme->iptal(); }
    void SetMessage(const TranslatableString&) override {}
    void SetDialogTitle(const TranslatableString&) override {}
    void Reinit() override {}
};

class SessizArayuz final : public BasicUI::Services
{
public:
    void DoCallAfter(const BasicUI::Action&) override {}
    void DoYield() override {}
    void DoShowErrorDialog(const BasicUI::WindowPlacement&, const TranslatableString&, const TranslatableString& m,
                           const ManualPageID&, const BasicUI::ErrorDialogOptions&) override
    {
        yaz(m);
    }
    BasicUI::MessageBoxResult DoMessageBox(const TranslatableString& m, BasicUI::MessageBoxOptions) override
    {
        yaz(m);
        return BasicUI::MessageBoxResult::Ok;
    }
    std::unique_ptr<BasicUI::ProgressDialog> DoMakeProgress(const TranslatableString&, const TranslatableString&,
                                                            unsigned, const TranslatableString&) override
    {
        return std::make_unique<Gosterge>();
    }
    std::unique_ptr<BasicUI::GenericProgressDialog> DoMakeGenericProgress(const BasicUI::WindowPlacement&,
                                                                          const TranslatableString&,
                                                                          const TranslatableString&, int) override
    {
        return nullptr;
    }
    int DoMultiDialog(const TranslatableString& m, const TranslatableString&, const TranslatableStrings&,
                      const ManualPageID&, const TranslatableString&, bool) override
    {
        yaz(m);
        return -1;
    }
    bool DoOpenInDefaultBrowser(const wxString&) override { return false; }
    std::unique_ptr<BasicUI::WindowPlacement> DoFindFocus() override { return nullptr; }
    void DoSetFocus(const BasicUI::WindowPlacement&) override {}
    bool IsUsingRtlLayout() const override { return false; }
    bool IsUiThread() const override { return true; }

private:
    static void yaz(const TranslatableString& m)
    {
        if (tBag) {
            tBag->mesaj = m.translated().toStdString();
        }
    }
};
}

ArayuzBagi::ArayuzBagi(Ilerleme* i) : ilerleme(i), mOnceki(tBag)
{
    static SessizArayuz arayuz;
    static std::once_flag bir;
    std::call_once(bir, [] { BasicUI::Install(&arayuz); });
    tBag = this;
}

ArayuzBagi::~ArayuzBagi()
{
    tBag = mOnceki;
}

std::string suanHataMetni()
{
    try {
        throw;
    } catch (const MessageBoxException& e) {
        return e.ErrorMessage().translated().toStdString();
    } catch (...) {
        return {};
    }
}
}
