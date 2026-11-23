"""Exercise the reader and writer with only a test-owned Secret Service and dummy data."""

import io
import os
from pathlib import Path
import sys
import types


scenario, program = sys.argv[1:3]
if scenario == "store":
    record_path, lock_path = map(Path, sys.argv[-2:])
    del sys.argv[-2:]
sys.argv = ["-c", *sys.argv[3:]]
collection = "/test/collection"
item = "/test/item"
attributes = {"application": "youtube-mcp-server", "record": "auth-state"}
record = '{"label":"動画"}'.encode()


def dictionary(value, signature):
    assert signature == "ss"
    return dict(value)


class ServiceError(Exception):
    def get_dbus_name(self):
        return "org.freedesktop.Secret.Error.IsLocked"


class TestBus:
    def __init__(self):
        self.session = None

    def get_name_owner(self, name):
        assert name == "org.freedesktop.secrets"
        return ":1.42"

    def call_blocking(self, owner, path, interface, method, signature, args, *, byte_arrays):
        assert owner == ":1.42" and byte_arrays
        if method == "ReadAlias":
            assert args == ("default",)
            return collection
        if method == "SearchItems":
            assert path == collection and interface == "org.freedesktop.Secret.Collection"
            assert args == (attributes,)
            print(method, file=sys.stderr)
            if scenario == "store":
                return [item] if record_path.exists() else []
            if scenario in ("empty", "prompt"):
                return []
            if scenario == "replaced":
                return ["/test/other"]
            if scenario == "duplicate":
                return [item, "/test/other"]
            return [item]
        if method == "Get":
            assert args[1] == "Locked"
            return False
        if method == "OpenSession":
            assert args == ("plain", "")
            self.session = "/test/session"
            return "", self.session
        if method == "GetSecret":
            print(method, file=sys.stderr)
            assert path == item and interface == "org.freedesktop.Secret.Item"
            assert self.session is not None and args == (self.session,)
            if scenario == "relocked":
                raise ServiceError()
            if scenario == "store":
                return self.session, b"", record_path.read_bytes(), "application/json"
            return self.session, b"", "動画".encode(), "text/plain"
        if method == "CreateItem":
            print(method, file=sys.stderr)
            assert path == collection and interface == "org.freedesktop.Secret.Collection"
            assert signature == "a{sv}(oayays)b"
            properties, secret, replace = args
            assert properties == {
                "org.freedesktop.Secret.Item.Label": "YouTube MCP Server",
                "org.freedesktop.Secret.Item.Attributes": attributes,
            }
            assert replace is False
            self.check_secret(secret)
            return ("/", "/test/prompt") if scenario == "prompt" else (item, "/")
        if method == "SetSecret":
            print(method, file=sys.stderr)
            assert path == item and interface == "org.freedesktop.Secret.Item"
            assert signature == "(oayays)"
            self.check_secret(args[0])
            if scenario == "relocked":
                raise ServiceError()
            return
        raise AssertionError(method)

    def check_secret(self, secret):
        assert self.session is not None
        if scenario == "store":
            # FD 3 in the real writer must reference this test account's lock directory.
            assert os.path.samefile(3, lock_path)
            session, parameters, value, content_type = secret
            assert (session, parameters, content_type) == (self.session, b"", "application/json")
            record_path.write_bytes(value)
            return
        assert secret == (self.session, b"", record, "application/json")


# The embedded program imports this in-memory module inside the isolated interpreter.
sys.modules["dbus"] = types.SimpleNamespace(
    SessionBus=TestBus,
    PROPERTIES_IFACE="org.freedesktop.DBus.Properties",
    DBusException=ServiceError,
    ByteArray=bytes,
    Dictionary=dictionary,
)
if scenario == "truncated":
    sys.stdin = types.SimpleNamespace(buffer=io.BytesIO(sys.stdin.buffer.read()[:-1]))
exec(program, {})
