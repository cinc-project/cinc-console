#!/usr/bin/env bash
# Installs a .deb or .rpm beside cinc-server-ng's in a container running systemd
# and checks that they work together: logging in, following the server's
# settings, nginx in front, restarts, reinstallation and removal.
#
#   packaging/test.sh <package> <image>
#   packaging/test.sh dist/cinc-console_v1.2.3_linux_amd64.deb debian:13
#
# The image can also be the URL of a cloud image (.qcow2), which is booted as a
# virtual machine. Containers don't have SELinux, so that is how to test with
# it. Needs Linux with KVM, qemu-system-x86, qemu-utils and cloud-image-utils.
#
# The package's architecture must be one Docker can run. Needs a privileged
# container, for systemd. The server's package is downloaded unless
# CINC_SERVER_NG_PKG names one.
set -euo pipefail

pkg=${1:?usage: test.sh <package> <image>}
image=${2:?usage: test.sh <package> <image>}
here=$(cd "$(dirname "$0")" && pwd)
file=$(basename "$pkg")
server_version=v0.28.0
# From that release's SHA256SUMS.
server_sums="\
0a7270364a728bea1cbd1869b47a74e8a3695b45bf7f90c637a00ae3f8f3faea linux_amd64.deb
fa29527f2b32a250af4d7971a423877ebe8fed0013f0d454dc202718505f1e6c linux_arm64.deb
c1b55e563337151b61a71fbadaef1558324c04f776f259fff7ef902404fda693 linux_amd64.rpm
5b2c70a8abe2dd7931251df37953683d866a20dfdbfa20d31356001a596b0e38 linux_arm64.rpm"

server=${CINC_SERVER_NG_PKG:-}
if [ -z "$server" ]; then
  server="$here/../.cache/packages/cinc-server-ng_${server_version}_${file#*_*_}"
  if [ ! -e "$server" ]; then
    mkdir -p "$(dirname "$server")"
    curl -fsSL --retry 3 -o "$server.part" \
      "https://github.com/cinc-project/cinc-server-ng/releases/download/$server_version/$(basename "$server")"
    want=$(awk -v s="${file#*_*_}" '$2 == s { print $1 }' <<<"$server_sums")
    got=$(openssl dgst -sha256 -r "$server.part" | cut -d' ' -f1)
    if [ "$got" != "$want" ]; then
      echo "checksum mismatch for $(basename "$server")" >&2
      rm -f "$server.part"
      exit 1
    fi
    mv "$server.part" "$server"
  fi
fi

case "$file" in
  *.deb) setup='apt-get update -q && DEBIAN_FRONTEND=noninteractive apt-get install -yq systemd systemd-sysv curl openssl procps nginx' ;;
  *.rpm) setup='dnf install -yq --allowerasing systemd curl openssl procps-ng nginx' ;;
  *) echo "not a .deb or .rpm: $pkg" >&2; exit 2 ;;
esac

if [[ $image == https://* ]]; then
  dir=$(mktemp -d)
  trap 'if [ -s "$dir/pid" ]; then kill "$(cat "$dir/pid")"; fi; rm -rf "$dir"' EXIT
  curl -fsSL --retry 3 -o "$dir/disk.qcow2" "$image"
  ssh-keygen -q -t ed25519 -N '' -f "$dir/key"
  cat >"$dir/user-data" <<EOF
#cloud-config
users:
  - name: tester
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys: ["$(cat "$dir/key.pub")"]
EOF
  echo 'instance-id: cinc-console-test' >"$dir/meta-data"
  cloud-localds "$dir/seed.iso" "$dir/user-data" "$dir/meta-data"
  qemu-system-x86_64 -enable-kvm -cpu host -smp 2 -m 4096 -display none -daemonize \
    -pidfile "$dir/pid" -serial "file:$dir/console.log" \
    -drive "file=$dir/disk.qcow2,if=virtio" -drive "file=$dir/seed.iso,if=virtio,format=raw" \
    -netdev user,id=net,hostfwd=tcp:127.0.0.1:2222-:22 -device virtio-net-pci,netdev=net
  # The machine is new, so there is no host key to check it against.
  opts=(-i "$dir/key" -o BatchMode=yes -o ConnectTimeout=5 -o LogLevel=ERROR
    -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null)
  vm() { ssh -p 2222 "${opts[@]}" tester@127.0.0.1 "$@"; }
  for _ in $(seq 60); do
    if vm true 2>/dev/null; then up=1; break; fi
    sleep 3
  done
  if [ -z "${up:-}" ]; then
    tail -n 50 "$dir/console.log" >&2
    echo "the virtual machine did not start" >&2
    exit 1
  fi
  # It exits 2 for a warning.
  vm 'cloud-init status --wait >/dev/null || [ $? = 2 ]'
  if [[ $file == *.rpm ]] && [ "$(vm getenforce)" != Enforcing ]; then
    echo "SELinux is not enforcing on $image" >&2
    exit 1
  fi
  vm "sudo sh -c '$setup'" >"$dir/setup.log" 2>&1 || { tail -n 30 "$dir/setup.log" >&2; exit 1; }
  scp -q -P 2222 "${opts[@]}" "$pkg" "$server" "$here/test-in-container.sh" tester@127.0.0.1:
  if ! vm "sudo bash test-in-container.sh \"\$PWD/$file\" \"\$PWD/$(basename "$server")\""; then
    vm 'sudo journalctl --no-pager -n 30 _TRANSPORT=audit' >&2 || true
    exit 1
  fi
  echo "PASS: $file on $image"
  exit
fi

# The packages must bring their own dependencies, so only the test's tools and
# nginx are installed here.
tag="cinc-console-pkgtest:$(echo "$image" | tr -c 'a-zA-Z0-9\n' '-')"
docker build -q -t "$tag" - <<DOCKERFILE
FROM $image
RUN $setup
CMD ["/sbin/init"]
DOCKERFILE

cid=$(docker run -d --privileged --cgroupns=private --tmpfs /run --tmpfs /tmp "$tag" /sbin/init)
trap 'docker rm -f "$cid" >/dev/null' EXIT

docker cp -q "$pkg" "$cid:/root/$file"
docker cp -q "$server" "$cid:/root/$(basename "$server")"
docker cp -q "$here/test-in-container.sh" "$cid:/root/test.sh"
docker exec "$cid" bash /root/test.sh "/root/$file" "/root/$(basename "$server")"
echo "PASS: $file on $image"
