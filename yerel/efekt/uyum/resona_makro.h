#pragma once

#define _USE_MATH_DEFINES
#include <cmath>
#include <math.h>
#include <malloc.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#ifndef M_SQRT2
#define M_SQRT2 1.41421356237309504880
#endif

#define AUDACITY_VERSION_STRING L"4.0.2"

#define STRINGS_API
#define UTILITY_API
#define MATH_API
#define FFT_API
#define COMPONENTS_API
#define COMMAND_PARAMETERS_API
#define EFFECTS_API
#define BUILTIN_EFFECTS_API
#define AUDIO_GRAPH_API
#define MIXER_API
#define WAVE_TRACK_API
#define WAVE_TRACK_FFT_API
#define TRACK_API
#define LABEL_TRACK_API
#define SAMPLE_TRACK_API
#define BASIC_UI_API
#define EXCEPTIONS_API
#define DYNAMIC_RANGE_PROCESSOR_API
#define PREFERENCES_API
#define XML_API
#define PROJECT_API
#define PROJECT_RATE_API
#define FILES_API
#define MODULE_MANAGER_API
#define TIME_FREQUENCY_SELECTION_API
#define NUMERIC_FORMATS_API
#define REGISTRIES_API
#define TRUE 1
#define FALSE 0
#define AUDACITY_DLL_API

#ifdef _MSC_VER
#include <basetsd.h>
using ssize_t = SSIZE_T;
#endif

#ifndef UNUSED
#define UNUSED(x) (void)(x)
#endif
