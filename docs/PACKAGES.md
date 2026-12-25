# Installing cinc-console from a package

The `.deb` and `.rpm` add the console to a machine that runs
[cinc-server-ng](https://github.com/cinc-project/cinc-server-ng) from its own
package, version 0.28.0 or later. The console finds the server's address,
certificate and webui key by itself, so there is nothing to configure. To run it
on another machine, or for another server, use [Docker
Compose](../deploy/compose/README.md) or [Kubernetes](../README.md#deploy-to-kubernetes).

The packages include Node.js. They are tested on Debian 12 and 13, Ubuntu 22.04
and 24.04, and Rocky Linux 8, 9 and 10.

## 1. Install and start

[Set the server up](https://github.com/cinc-project/cinc-server-ng/blob/main/docs/INSTALL.md)
first, up to and including `cinc-server-ng setup`, which creates the user you log
in as.

Pick a version from the [releases
page](https://github.com/cinc-project/cinc-console/releases). On an ARM machine,
use `arm64` in place of `amd64`.

**Debian and Ubuntu**

```sh
VERSION=v<version>
BASE=https://github.com/cinc-project/cinc-console/releases/download/$VERSION
curl -fLO "$BASE/cinc-console_${VERSION}_linux_amd64.deb"
curl -fLO "$BASE/SHA256SUMS"
sha256sum -c --ignore-missing SHA256SUMS
sudo apt install "./cinc-console_${VERSION}_linux_amd64.deb"
sudo systemctl enable --now cinc-console
```

**Red Hat Enterprise Linux, Rocky, Alma, Fedora**

```sh
VERSION=v<version>
BASE=https://github.com/cinc-project/cinc-console/releases/download/$VERSION
curl -fLO "$BASE/cinc-console_${VERSION}_linux_amd64.rpm"
curl -fLO "$BASE/SHA256SUMS"
sha256sum -c --ignore-missing SHA256SUMS
sudo dnf install "./cinc-console_${VERSION}_linux_amd64.rpm"
sudo systemctl enable --now cinc-console
```

The packages are not GPG-signed; the checksum is what verifies the download.

The console listens on `http://127.0.0.1:3000`, which only this machine can
reach. To try it from your workstation, open a tunnel, then log in at
<http://localhost:3000>:

```sh
ssh -L 3000:127.0.0.1:3000 chef.example.com
```

## 2. Add HTTPS

For everyone else to use it, put a proxy in front. Browsers refuse the login
cookie over plain HTTP from another machine, so it has to be HTTPS. The package
has an example for nginx, which serves the console on port 8443 with the
server's certificate:

```sh
sudo apt install nginx     # or: sudo dnf install nginx
sudo cp /usr/share/cinc-console/nginx.conf /etc/nginx/conf.d/cinc-console.conf
sudo systemctl enable nginx
sudo systemctl restart nginx
```

The console is then at `https://chef.example.com:8443`. Open that port in the
firewall if there is one: `sudo ufw allow 8443/tcp`, or
`sudo firewall-cmd --permanent --add-port=8443/tcp && sudo firewall-cmd --reload`.
Where SELinux is enforcing, also let nginx connect to the console:
`sudo setsebool -P httpd_can_network_connect on`.

While the server has its generated certificate, browsers warn about it.
[Replace it](https://github.com/cinc-project/cinc-server-ng/blob/main/docs/INSTALL.md#using-your-own-certificate)
with one they trust, then restart `cinc-console` and nginx.

For another proxy, pass the browser's host name and port through in `Host`.

## Settings

Settings are in `/etc/cinc-server-ng/console.env`, beside the server's, and are
kept on upgrade. The [README](../README.md#configuration) lists them all. After a
change, run `sudo systemctl restart cinc-console`.

The console reads the server's settings each time it starts, and restarts when
the server does. Restart it yourself after replacing the server's certificate or
webui key.

If the server's certificate is from a private CA, add the CA to the ones this
system trusts, or name it in `CINC_CA_CERT_FILE`.

| Path | What it is |
|---|---|
| `/etc/cinc-server-ng/console.env` | Settings. |
| `/etc/cinc-server-ng/webui/webui_priv.pem` | The key the console signs with. The server generates it. |
| `/etc/cinc-server-ng/webui/session_secret` | Encrypts the login cookie. Generated at the first start. Delete it and restart the console to sign everyone out. |

The key and the secret are readable by root only. The service runs as the
unprivileged user `cinc-console`, with copies in `/run/cinc-console` that go
away when it stops.

## A server that was upgraded

A server first installed before 0.28.0 has no webui key of its own, and one whose
key you moved to another machine no longer has the private half. The console then
stops at startup and says so in its log. Generate a pair and have the server
trust it:

```sh
sudo -i
cd /etc/cinc-server-ng/webui
umask 077
openssl genrsa -out webui_priv.pem 2048
openssl rsa -in webui_priv.pem -pubout -out webui_pub.pem
echo 'CINC_SERVER_NG_WEBUI_OPTS="--webui-key /etc/cinc-server-ng/webui/webui_pub.pem"' >webui.env
chmod 0644 webui_pub.pem webui.env
systemctl restart cinc-server-ng
systemctl restart cinc-console
```

The server trusts one webui key, so a console elsewhere needs the new private
half too. If `/etc/cinc-server-ng/cinc-server-ng.env` sets `--webui-key`, that
one wins: remove it there.

## Upgrading and removing

Install the newer package the same way as the first. A running console is
restarted, and nobody is signed out.

`sudo apt remove cinc-console` or `sudo dnf remove cinc-console` stops the
console and leaves the server as it is. The settings and the session secret stay
in `/etc/cinc-server-ng`.

## If it does not work

`journalctl -u cinc-console -n 50` has the reason. The console checks its
settings, the server and the key when it starts, and says how to fix what it
finds: see [Troubleshooting](../TROUBLESHOOTING.md#checks-at-startup).
