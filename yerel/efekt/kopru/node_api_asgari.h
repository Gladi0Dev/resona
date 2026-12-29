#pragma once

#include <cstddef>
#include <cstdint>

extern "C" {
typedef struct napi_env__* napi_env;
typedef struct napi_value__* napi_value;
typedef struct napi_callback_info__* napi_callback_info;
typedef struct napi_deferred__* napi_deferred;
typedef struct napi_async_work__* napi_async_work;
typedef napi_value (__cdecl* napi_callback)(napi_env, napi_callback_info);
typedef void (__cdecl* napi_finalize)(napi_env, void*, void*);
typedef void (__cdecl* napi_async_execute_callback)(napi_env, void*);
typedef void (__cdecl* napi_async_complete_callback)(napi_env, int, void*);
}

enum : int { napi_ok = 0 };
enum : int { napi_uint8_array = 1, napi_float32_array = 7, napi_float64_array = 8 };

#define NODE_API_LISTESI(X) \
    X(napi_create_function, (napi_env, const char*, std::size_t, napi_callback, void*, napi_value*)) \
    X(napi_set_named_property, (napi_env, napi_value, const char*, napi_value)) \
    X(napi_get_cb_info, (napi_env, napi_callback_info, std::size_t*, napi_value*, napi_value*, void**)) \
    X(napi_throw_error, (napi_env, const char*, const char*)) \
    X(napi_create_double, (napi_env, double, napi_value*)) \
    X(napi_create_string_utf8, (napi_env, const char*, std::size_t, napi_value*)) \
    X(napi_create_object, (napi_env, napi_value*)) \
    X(napi_create_array_with_length, (napi_env, std::size_t, napi_value*)) \
    X(napi_set_element, (napi_env, napi_value, std::uint32_t, napi_value)) \
    X(napi_get_element, (napi_env, napi_value, std::uint32_t, napi_value*)) \
    X(napi_is_array, (napi_env, napi_value, bool*)) \
    X(napi_get_array_length, (napi_env, napi_value, std::uint32_t*)) \
    X(napi_get_value_double, (napi_env, napi_value, double*)) \
    X(napi_get_value_string_utf8, (napi_env, napi_value, char*, std::size_t, std::size_t*)) \
    X(napi_is_typedarray, (napi_env, napi_value, bool*)) \
    X(napi_get_typedarray_info, (napi_env, napi_value, int*, std::size_t*, void**, napi_value*, std::size_t*)) \
    X(napi_create_arraybuffer, (napi_env, std::size_t, void**, napi_value*)) \
    X(napi_create_typedarray, (napi_env, int, std::size_t, napi_value, std::size_t, napi_value*)) \
    X(napi_get_undefined, (napi_env, napi_value*)) \
    X(napi_set_instance_data, (napi_env, void*, napi_finalize, void*)) \
    X(napi_create_promise, (napi_env, napi_deferred*, napi_value*)) \
    X(napi_resolve_deferred, (napi_env, napi_deferred, napi_value)) \
    X(napi_reject_deferred, (napi_env, napi_deferred, napi_value)) \
    X(napi_create_error, (napi_env, napi_value, napi_value, napi_value*)) \
    X(napi_create_async_work, (napi_env, napi_value, napi_value, napi_async_execute_callback, napi_async_complete_callback, \
                               void*, napi_async_work*)) \
    X(napi_queue_async_work, (napi_env, napi_async_work)) \
    X(napi_delete_async_work, (napi_env, napi_async_work))
