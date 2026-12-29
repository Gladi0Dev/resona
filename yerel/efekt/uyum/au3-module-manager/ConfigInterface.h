#pragma once

#include "au3-components/EffectInterface.h"

namespace PluginSettings {
enum ConfigurationType : unsigned {
    Shared, Private
};
}

template<typename T, typename U>
bool GetConfig(const EffectDefinitionInterface&, PluginSettings::ConfigurationType,
               const RegistryPath&, const RegistryPath&, T& d, const U& yoksa)
{
    d = static_cast<T>(yoksa);
    return true;
}

template<typename T>
bool GetConfig(const EffectDefinitionInterface&, PluginSettings::ConfigurationType,
               const RegistryPath&, const RegistryPath&, T&)
{
    return false;
}

template<typename T>
bool SetConfig(const EffectDefinitionInterface&, PluginSettings::ConfigurationType,
               const RegistryPath&, const RegistryPath&, const T&)
{
    return false;
}
