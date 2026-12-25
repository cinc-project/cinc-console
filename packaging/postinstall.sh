#!/bin/sh
set -e

if ! getent group cinc-console >/dev/null; then
  groupadd --system cinc-console
fi
if ! getent passwd cinc-console >/dev/null; then
  useradd --system --gid cinc-console --no-create-home \
    --home-dir /var/cache/cinc-console --shell /usr/sbin/nologin \
    --comment "cinc-console service" cinc-console
fi

# Skipped where systemd is not running, such as a container image build. The
# service is left disabled on a first install; on an upgrade, try-restart moves
# a running one to the new version.
if [ -d /run/systemd/system ]; then
  systemctl daemon-reload
  systemctl try-restart cinc-console.service || true
fi

# dpkg passes "configure" and the previously configured version, if any; rpm
# passes how many versions are now installed.
if { [ "$1" = configure ] && [ -z "$2" ]; } || [ "$1" = 1 ]; then
  cat <<'MESSAGE'

cinc-console is installed. To start it, now and at every boot:

  sudo systemctl enable --now cinc-console

It uses the cinc-server-ng on this host, and listens on http://127.0.0.1:3000.
To try it from your workstation:

  ssh -L 3000:127.0.0.1:3000 <this host>

Then open http://localhost:3000 and log in as the user that
"cinc-server-ng setup" created. For everyday use, put a proxy with HTTPS in
front of it: the guide shows how.

Settings:  /etc/cinc-server-ng/console.env
Logs:      journalctl -u cinc-console
Guide:     https://github.com/cinc-project/cinc-console/blob/main/docs/PACKAGES.md

MESSAGE
fi
