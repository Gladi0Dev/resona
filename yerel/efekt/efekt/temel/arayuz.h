#pragma once

#include <string>

namespace resona::efekt {
class Ilerleme;

class ArayuzBagi
{
public:
    explicit ArayuzBagi(Ilerleme* i);
    ~ArayuzBagi();
    ArayuzBagi(const ArayuzBagi&) = delete;
    ArayuzBagi& operator=(const ArayuzBagi&) = delete;

    Ilerleme* ilerleme;
    std::string mesaj;
private:
    ArayuzBagi* mOnceki;
};

std::string suanHataMetni();
}
