#!/bin/sh
# Run as root before the console starts. Works out how to reach the
# cinc-server-ng on this host from the server's own settings, and copies what
# the console needs to /run/cinc-console, which only the console can read.
# Everything is read afresh at each start, so a changed certificate, key or
# address takes effect when the console restarts.
set -eu

etc=/etc/cinc-server-ng
run=/run/cinc-console
env=/run/cinc-console.env
key=$etc/webui/webui_priv.pem
secret=$etc/webui/session_secret

die() { echo "$*" >&2; exit 1; }

# server_setting NAME DEFAULT: a setting from the server's environment file,
# where the last one wins and an empty one counts. Not sourced: systemd's syntax
# isn't the shell's.
server_setting() {
  if grep -q "^[[:space:]]*$1=" "$etc/cinc-server-ng.env" 2>/dev/null; then
    sed -n "s/^[[:space:]]*$1=//p" "$etc/cinc-server-ng.env" | tail -n 1 |
      sed -e 's/[[:space:]]*$//' -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
  else
    printf '%s\n' "$2"
  fi
}

# The --addr the server listens on, and its certificate, if it has one.
addr=:443
want=
for word in $(server_setting CINC_SERVER_NG_OPTS ""); do
  case "$want$word" in
    addr*) addr=${word} want= ;;
    --addr=* | -addr=*) addr=${word#*=} ;;
    --addr | -addr) want=addr ;;
  esac
done
port=${addr##*:}
host=${addr%:*}
case "$host" in "" | 0.0.0.0 | "[::]" | 127.* | "[::1]") host=localhost ;; esac
crt=$(server_setting CINC_SERVER_NG_TLS_CERT "$etc/tls/server.crt")

umask 077
: >"$env"
# Node trusts only the CAs built into it. Add this system's, for the server and
# for LDAP. By path: Debian, then Red Hat.
for bundle in /etc/ssl/certs/ca-certificates.crt /etc/pki/tls/certs/ca-bundle.crt; do
  if [ -r "$bundle" ]; then
    echo "NODE_EXTRA_CA_CERTS=$bundle" >>"$env"
    break
  fi
done
if [ -z "$crt" ]; then
  url=http://$host:$port
else
  # Use a name the certificate has. The server's generated one has localhost.
  if ! openssl x509 -in "$crt" -noout -checkhost "$host" 2>/dev/null | grep -q 'does match'; then
    name=$(openssl x509 -in "$crt" -noout -ext subjectAltName 2>/dev/null |
      tr ',' '\n' | sed -n 's/^[[:space:]]*DNS:\([^*]*\)$/\1/p' | head -n 1)
    host=${name:-$host}
  fi
  url=https://$host:$port
  # A self-signed certificate is its own CA. Others are checked against the
  # CAs this system trusts, which openssl would otherwise use here as well.
  if SSL_CERT_FILE=/dev/null SSL_CERT_DIR=/dev/null openssl verify -CAfile "$crt" "$crt" >/dev/null 2>&1; then
    cat "$crt" >"$run/server.crt"
    echo "CINC_CA_CERT_FILE=$run/server.crt" >>"$env"
  fi
fi
echo "CINC_SERVER_URL=$url" >>"$env"

# The administrator may have named another key or secret in console.env.
if [ -z "${CINC_WEBUI_KEY:-}${CINC_WEBUI_KEY_FILE:-}" ] || [ "${CINC_WEBUI_KEY_FILE:-}" = "$run/webui_priv.pem" ]; then
  [ -s "$key" ] || die "There is no $key, which lets the console act for the users who log in. cinc-server-ng 0.28.0 and later generate one when first installed. For a server installed before that, see https://github.com/cinc-project/cinc-console/blob/main/docs/PACKAGES.md#a-server-that-was-upgraded"
  cat "$key" >"$run/webui_priv.pem"
  echo "CINC_WEBUI_KEY_FILE=$run/webui_priv.pem" >>"$env"
fi
if [ -z "${SESSION_SECRET:-}${SESSION_SECRET_FILE:-}" ] || [ "${SESSION_SECRET_FILE:-}" = "$run/session_secret" ]; then
  # Kept, so that a restart doesn't sign everyone out.
  if [ ! -s "$secret" ]; then
    openssl rand -hex 32 >"$secret.new"
    mv "$secret.new" "$secret"
  fi
  cat "$secret" >"$run/session_secret"
  echo "SESSION_SECRET_FILE=$run/session_secret" >>"$env"
fi
chown -R cinc-console:cinc-console "$run"
echo "using the server at $url"
