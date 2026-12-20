"""Current Windows user, local computer persistence. Fail closed."""

import pywintypes
import win32cred


def read(key: str) -> str:
    try:
        value = win32cred.CredRead("PixelStudio/" + key, win32cred.CRED_TYPE_GENERIC)
        return value["CredentialBlob"].decode("utf-16le")
    except pywintypes.error as exc:
        if exc.winerror == 1168:
            return ""
        raise RuntimeError("Cannot read Windows Credential Manager") from None


def write(key: str, secret: str):
    name = "PixelStudio/" + key
    try:
        if secret:
            win32cred.CredWrite(
                dict(
                    Type=win32cred.CRED_TYPE_GENERIC,
                    TargetName=name,
                    UserName="Pixel Studio",
                    CredentialBlob=secret,
                    Persist=win32cred.CRED_PERSIST_LOCAL_MACHINE,
                )
            )
        elif read(key):
            win32cred.CredDelete(name, win32cred.CRED_TYPE_GENERIC)
    except (pywintypes.error, TypeError, ValueError):
        raise RuntimeError("Cannot update Windows Credential Manager") from None
