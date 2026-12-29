#pragma once

#include "au3-project/Project.h"

struct TransactionScope
{
    TransactionScope(AudacityProject&, const char*) {}
    void Commit() {}
};
