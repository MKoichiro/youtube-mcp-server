/** Python child exit code when Secret Service reports a locked object. */
export const lockedExitCode = 3

/** Shared Python code that rechecks the located item and handles its secret on the same D-Bus connection. */
export const wslAuthStoreSecretSession = `
import json
import sys

import dbus

collection, item, encoded_attributes = sys.argv[1:4]
attributes = json.loads(encoded_attributes)
bus = dbus.SessionBus()
owner = bus.get_name_owner("org.freedesktop.secrets")
root = "/org/freedesktop/secrets"
prefix = "org.freedesktop.Secret."

def call(path, interface, method, signature, *args):
    return bus.call_blocking(owner, path, interface, method, signature, args, byte_arrays=True)

def locked(path, kind):
    return call(path, dbus.PROPERTIES_IFACE, "Get", "ss", prefix + kind, "Locked")

def with_session(operation):
    try:
        if call(root, prefix + "Service", "ReadAlias", "s", "default") != collection:
            sys.exit(1)
        matches = call(collection, prefix + "Collection", "SearchItems", "a{ss}", attributes)
        if locked(collection, "Collection"):
            sys.exit(${lockedExitCode})
        # TypeScript sends "/" for an absent item. Confirm that the collection still has no match.
        if matches != ([] if item == "/" else [item]):
            sys.exit(1)
        if item != "/" and locked(item, "Item"):
            sys.exit(${lockedExitCode})

        output, session = call(root, prefix + "Service", "OpenSession", "sv", "plain", "")
        if output != "" or session == "/":
            sys.exit(1)
        operation(session)
    except dbus.DBusException as error:
        if error.get_dbus_name() == prefix + "Error.IsLocked" or locked(collection, "Collection"):
            sys.exit(${lockedExitCode})
        sys.exit(1)
`
