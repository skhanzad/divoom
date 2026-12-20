"""Python 3 standard library client for the Pixel Studio loopback event receiver."""

import ctypes as ct
import http.client
import json
import os
from ctypes import wintypes as wt


def event_key():
    if os.environ.get("PIXEL_STUDIO_KEY"):
        return os.environ["PIXEL_STUDIO_KEY"]

    class Credential(ct.Structure):
        _fields_ = [
            ("flags", wt.DWORD),
            ("type", wt.DWORD),
            ("name", wt.LPWSTR),
            ("comment", wt.LPWSTR),
            ("written", wt.FILETIME),
            ("size", wt.DWORD),
            ("blob", ct.c_void_p),
            ("persist", wt.DWORD),
            ("count", wt.DWORD),
            ("attributes", ct.c_void_p),
            ("alias", wt.LPWSTR),
            ("user", wt.LPWSTR),
        ]

    api = ct.WinDLL("advapi32")
    ptr = ct.POINTER(Credential)()
    api.CredReadW.argtypes = [
        wt.LPCWSTR,
        wt.DWORD,
        wt.DWORD,
        ct.POINTER(ct.POINTER(Credential)),
    ]
    api.CredFree.argtypes = [ct.c_void_p]
    api.CredFree.restype = None
    if not api.CredReadW("PixelStudio/events", 1, 0, ct.byref(ptr)):
        raise RuntimeError("Enable Script events in Pixel Studio first.")
    try:
        return ct.string_at(ptr.contents.blob, ptr.contents.size).decode("utf-16le")
    finally:
        api.CredFree(ptr)


def publish(source, values, ttl=300):
    body = json.dumps(dict(source=source, values=values, ttl=ttl), allow_nan=False)
    conn = http.client.HTTPConnection("127.0.0.1", 47831, timeout=1)
    try:
        conn.request(
            "POST",
            "/events",
            body,
            {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + event_key(),
            },
        )
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError(f"Pixel Studio rejected event (HTTP {response.status})")
        response.read()
    finally:
        conn.close()


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("fields", nargs="+", metavar="key=value")
    parser.add_argument("--ttl", type=int, default=300)
    args = parser.parse_args()
    fields = {}
    for pair in args.fields:
        name, sep, raw = pair.partition("=")
        if not sep:
            parser.error("Use key=value")
        try:
            fields[name] = json.loads(raw)
        except ValueError:
            fields[name] = raw
    publish(args.source, fields, args.ttl)
