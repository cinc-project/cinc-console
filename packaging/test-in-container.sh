#!/usr/bin/env bash
# The checks packaging/test.sh runs inside its container or virtual machine.
set -euo pipefail

pkg=$1
server_pkg=$2
svc=cinc-console
etc=/etc/cinc-server-ng
conf=$etc/console.env
server_conf=$etc/cinc-server-ng.env
url=http://localhost:3000
password='correct-horse-battery'

step() { echo "--- $*"; }
fail() {
  echo "FAIL: $*" >&2
  systemctl status "$svc" --no-pager >&2 || true
  journalctl -u "$svc" -u cinc-server-ng --no-pager -n 60 >&2 || true
  exit 1
}
eq() { [ "$2" = "$3" ] || fail "$1: got '$2', want '$3'"; }

# is-enabled and is-active print the state but exit non-zero for most of them.
enabled() { systemctl is-enabled "$1" 2>/dev/null || true; }
active() { systemctl is-active "$1" 2>/dev/null || true; }
# systemd refuses a sixth start within a minute; the test makes more.
restart() { systemctl reset-failed; systemctl restart "$@"; }

code() { curl -ks -o /dev/null -w '%{http_code}' "$@" || true; }
wait_up() {
  for _ in $(seq 40); do
    if [ "$(code $url/api/healthz)" = 200 ]; then return; fi
    sleep 1
  done
  fail "$1: the console does not answer"
}
# wait_server NAME: the console reached the server since it last started.
wait_server() {
  local id
  for _ in $(seq 40); do
    id=$(systemctl show -p InvocationID "$svc" | cut -d= -f2)
    if grep -q startup.server_ok <<<"$(journalctl --no-pager "_SYSTEMD_INVOCATION_ID=$id")"; then return; fi
    sleep 1
  done
  fail "$1: the console did not reach the server"
}
# login BASE FILE: logs in as a browser does, with an Origin. Prints the status
# and keeps the session cookie in FILE. Not with curl's own cookie handling:
# before 7.79 it ignores a Secure cookie from http://localhost, which browsers
# accept.
login() {
  curl -ks -D /tmp/headers -o /dev/null -w '%{http_code}' -H "Origin: $1" -H 'Content-Type: application/json' \
    -d @/root/login.json "$1/api/auth/login" || true
  sed -n 's/^set-cookie: \(cinc_console=[^;]*\).*/\1/Ip' /tmp/headers >"$2"
}
# sees_org BASE FILE: the page listing the user's organizations, read with the
# webui key.
sees_org() { grep -q acme <<<"$(curl -ks -H "Cookie: $(cat "$2")" "$1/orgs")"; }
works() {
  wait_up "$1"
  wait_server "$1"
  eq "$1: login" "$(login $url /tmp/session)" 200
  sees_org $url /tmp/session || fail "$1: the organization is not listed"
}

# Not in /tmp, which systemd may still clear while it boots.
printf '{"username":"alice","password":"%s"}' "$password" >/root/login.json

for _ in $(seq 30); do
  case "$(systemctl is-system-running 2>/dev/null || true)" in running | degraded) break ;; esac
  sleep 1
done
systemctl disable --now nginx >/dev/null 2>&1 || true

step "install"
case "$pkg" in
  *.deb)
    if apt-get install -yq "$pkg" >/dev/null 2>&1; then fail "installed without the server"; fi
    out=$(DEBIAN_FRONTEND=noninteractive apt-get install -yq "$server_pkg" "$pkg" 2>&1) || fail "install: $out" ;;
  *.rpm)
    if dnf install -yq "$pkg" >/dev/null 2>&1; then fail "installed without the server"; fi
    out=$(dnf install -y "$server_pkg" "$pkg" 2>&1) || fail "install: $out" ;;
esac
grep -q 'docs/PACKAGES.md' <<<"$out" || fail "no next steps after install: $out"
eq "enabled after install" "$(enabled $svc)" disabled
eq "active after install" "$(active $svc)" inactive
eq "config mode and owner" "$(stat -c '%a %U' $conf)" "600 root"

step "starting the console starts the server, and needs no settings"
systemctl enable --now $svc
eq "server" "$(active cinc-server-ng)" active
wait_up "first start"
wait_server "first start"
out=$(printf %s "$password" | cinc-server-ng setup --org acme --user alice --email alice@example.com \
  --password-file - --key-dir /root 2>&1) || fail "cinc-server-ng setup: $out"
works "first start"
eq "wrong password" "$(code -H 'Content-Type: application/json' -d '{"username":"alice","password":"nope"}' $url/api/auth/login)" 401

step "exposure"
pid=$(systemctl show -p MainPID $svc | cut -d= -f2)
eq "user" "$(ps -o user:20= -p "$pid" | tr -d ' ')" cinc-console
# 127.0.0.1:3000 and nothing else; state 0A is listening.
eq "listeners" "$(awk '$2 ~ /:0BB8$/ && $4 == "0A" { print $2 }' /proc/net/tcp /proc/net/tcp6)" "0100007F:0BB8"
eq "webui key" "$(stat -c '%a %U' $etc/webui/webui_priv.pem)" "600 root"
eq "session secret" "$(stat -c '%a %U' $etc/webui/session_secret)" "600 root"
eq "the console's copies" "$(stat -c '%a %U' /run/cinc-console)" "700 cinc-console"
eq "environment for root" "$(stat -c '%a %U' /run/cinc-console.env)" "600 root"

step "a restart keeps sessions"
cp /tmp/session /tmp/old
restart $svc
wait_up restart
sees_org $url /tmp/old || fail "the session did not survive a restart"

step "nginx, as in the example"
# As docs/PACKAGES.md says to.
if [ "$(getenforce 2>/dev/null)" = Enforcing ]; then setsebool -P httpd_can_network_connect on; fi
cp /usr/share/cinc-console/nginx.conf /etc/nginx/conf.d/cinc-console.conf
systemctl start nginx || { journalctl -u nginx --no-pager | tail >&2; fail "nginx did not start"; }
eq "login through nginx" "$(login https://localhost:8443 /tmp/nginx-session)" 200
sees_org https://localhost:8443 /tmp/nginx-session || fail "nginx: the organization is not listed"
eq "another site's login" "$(code -H 'Origin: https://evil.example' -H 'Content-Type: application/json' -d '{}' https://localhost:8443/api/auth/login)" 403
where=$(curl -ks -o /dev/null -w '%{redirect_url}' https://localhost:8443/orgs)
case "$where" in https://localhost:8443/login*) ;; *) fail "nginx: a logged-out user is sent to '$where'" ;; esac
systemctl stop nginx

step "the console follows the server's address"
cp $server_conf /tmp/server.env
echo 'CINC_SERVER_NG_OPTS="--addr :9443"' >>$server_conf
restart cinc-server-ng
works "another port"
cat >>$server_conf <<'CONF'
CINC_SERVER_NG_OPTS="--addr 127.0.0.1:8889"
CINC_SERVER_NG_TLS_CERT=
CINC_SERVER_NG_TLS_KEY=
CONF
restart cinc-server-ng
works "plain HTTP"
cp /tmp/server.env $server_conf

step "a certificate from a private CA, for another name"
cp -a $etc/tls /tmp/tls
echo '127.0.0.1 chef.example.com' >>/etc/hosts
(
  cd /tmp
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=test-ca -keyout ca.key -out ca.crt
  openssl req -newkey rsa:2048 -nodes -subj /CN=chef.example.com -keyout s.key -out s.csr
  printf 'subjectAltName=DNS:chef.example.com\n' >ext
  openssl x509 -req -in s.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 2 -extfile ext -out s.crt
) 2>/dev/null
cat /tmp/s.crt >$etc/tls/server.crt
cat /tmp/s.key >$etc/tls/server.key
if [ -d /usr/local/share/ca-certificates ]; then
  cp /tmp/ca.crt /usr/local/share/ca-certificates/test-ca.crt
  update-ca-certificates >/dev/null 2>&1
else
  cp /tmp/ca.crt /etc/pki/ca-trust/source/anchors/test-ca.crt
  update-ca-trust
fi
restart cinc-server-ng
works "a CA this system trusts"
cat /tmp/tls/server.crt >$etc/tls/server.crt
cat /tmp/tls/server.key >$etc/tls/server.key
restart cinc-server-ng

step "a missing webui key is explained"
rm $etc/webui/webui_priv.pem $etc/webui/webui_pub.pem $etc/webui/webui.env
systemctl reset-failed
if systemctl restart $svc 2>/dev/null; then fail "started without a webui key"; fi
grep -q 'docs/PACKAGES.md#a-server' <<<"$(journalctl -u $svc --no-pager)" || fail "the log does not say what to do"
# As docs/PACKAGES.md says to.
(
  cd $etc/webui
  umask 077
  openssl genrsa -out webui_priv.pem 2048
  openssl rsa -in webui_priv.pem -pubout -out webui_pub.pem
  echo 'CINC_SERVER_NG_WEBUI_OPTS="--webui-key /etc/cinc-server-ng/webui/webui_pub.pem"' >webui.env
  chmod 0644 webui_pub.pem webui.env
) 2>/dev/null
restart cinc-server-ng
restart $svc
works "a new webui key"

step "stopping and starting the server"
systemctl stop cinc-server-ng
eq "console with the server stopped" "$(active $svc)" inactive
systemctl reset-failed
systemctl start cinc-server-ng
works "server started again"

step "reinstall"
echo 'SESSION_TTL_SECONDS=600' >>$conf
cp /tmp/session /tmp/old
systemctl reset-failed
case "$pkg" in
  *.deb) DEBIAN_FRONTEND=noninteractive apt-get install -yq --reinstall "$pkg" >/dev/null 2>&1 ;;
  *.rpm) rpm -U --replacepkgs "$pkg" >/dev/null ;;
esac
wait_up reinstall
grep -q SESSION_TTL_SECONDS=600 $conf || fail "reinstall lost the settings"
sees_org $url /tmp/old || fail "reinstall ended the sessions"

step "remove"
case "$pkg" in
  *.deb) apt-get remove -yq $svc >/dev/null 2>&1 ;;
  *.rpm) rpm -e $svc 2>/dev/null ;;
esac
eq "console after removal" "$(active $svc)" inactive
eq "server after removal" "$(active cinc-server-ng)" active
[ ! -e /usr/libexec/cinc-console/node ] || fail "files left in /usr/libexec/cinc-console"
[ -s $etc/webui/webui_priv.pem ] || fail "removal took the server's webui key"
