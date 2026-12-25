#!/bin/sh
set -e

# The settings, the session secret and the service user are left in place, even
# on a purge. The webui key belongs to the server.
if [ -d /run/systemd/system ]; then
  systemctl daemon-reload || true
fi
