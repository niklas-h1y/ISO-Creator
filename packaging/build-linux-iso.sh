#!/usr/bin/env bash
set -Eeuo pipefail

# ISO Studio native packager: Debian live system -> SquashFS -> hybrid BIOS/UEFI ISO.
# Run on Debian/Ubuntu as root: sudo ./packaging/build-linux-iso.sh [manifest.json] [output.iso]

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="${1:-$ROOT_DIR/packaging/manifest.example.json}"
OUTPUT="${2:-$ROOT_DIR/dist/iso-studio-linux.iso}"
WORK="${WORK_DIR:-$ROOT_DIR/.packaging-work}"
SUITE="${DEBIAN_SUITE:-stable}"
ARCH="amd64"

if [[ $EUID -ne 0 ]]; then echo "Run this packager as root (sudo)." >&2; exit 1; fi
for tool in debootstrap chroot mksquashfs grub-mkrescue xorriso jq mcopy; do
  command -v "$tool" >/dev/null || { echo "Missing required tool: $tool" >&2; exit 1; }
done
[[ -f "$MANIFEST" ]] || { echo "Manifest not found: $MANIFEST" >&2; exit 1; }
mkdir -p "$(dirname "$OUTPUT")"
rm -rf "$WORK"
mkdir -p "$WORK/rootfs" "$WORK/iso/live" "$WORK/iso/boot/grub"

NAME="$(jq -r '.name // "ISO Studio Linux"' "$MANIFEST")"
DESKTOP="$(jq -r '.desktop // "XFCE"' "$MANIFEST" | tr '[:upper:]' '[:lower:]')"
mapfile -t EXTRA_PACKAGES < <(jq -r '.packages[]? // empty' "$MANIFEST" | grep -E '^[a-z0-9][a-z0-9+.-]*$' || true)
mapfile -t EXTRA_SERVICES < <(jq -r '.services[]? // empty' "$MANIFEST" | grep -E '^[a-zA-Z0-9_.@-]+$' || true)

case "$DESKTOP" in
  xfce|xfce4) DESKTOP_PACKAGES=(xfce4 xfce4-goodies lightdm) ;;
  gnome) DESKTOP_PACKAGES=(gnome-core gdm3) ;;
  kde|plasma|kde-plasma) DESKTOP_PACKAGES=(kde-plasma-desktop sddm) ;;
  *) echo "Unsupported desktop '$DESKTOP'. Choose XFCE, GNOME, or KDE." >&2; exit 1 ;;
esac

BASE_PACKAGES=(linux-image-amd64 live-boot live-config systemd-sysv dbus network-manager sudo   firefox-esr xorriso grub-pc-bin grub-efi-amd64-bin grub-common mtools dosfstools   locales ca-certificates firmware-linux-free)
ALL_PACKAGES=("${BASE_PACKAGES[@]}" "${DESKTOP_PACKAGES[@]}" "${EXTRA_PACKAGES[@]}")
printf 'Packaging %s (%s, Debian %s)\n' "$NAME" "$DESKTOP" "$SUITE"
debootstrap --arch="$ARCH" --variant=minbase "$SUITE" "$WORK/rootfs" http://deb.debian.org/debian

cat > "$WORK/rootfs/etc/hostname" <<EOF
iso-studio
EOF
cat > "$WORK/rootfs/etc/hosts" <<EOF
127.0.0.1 localhost
127.0.1.1 iso-studio
EOF
printf 'en_US.UTF-8 UTF-8\n' > "$WORK/rootfs/etc/locale.gen"
printf 'LANG=en_US.UTF-8\n' > "$WORK/rootfs/etc/default/locale"
printf 'iso-studio-live\n' > "$WORK/rootfs/etc/issue"

mount --bind /dev "$WORK/rootfs/dev"
mount --bind /dev/pts "$WORK/rootfs/dev/pts"
mount -t proc proc "$WORK/rootfs/proc"
mount -t sysfs sysfs "$WORK/rootfs/sys"
cleanup() {
  for m in dev/pts dev proc sys; do mountpoint -q "$WORK/rootfs/$m" && umount -lf "$WORK/rootfs/$m" || true; done
}
trap cleanup EXIT

cp /etc/resolv.conf "$WORK/rootfs/etc/resolv.conf"
chroot "$WORK/rootfs" apt-get update
chroot "$WORK/rootfs" env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "${ALL_PACKAGES[@]}"
chroot "$WORK/rootfs" locale-gen
chroot "$WORK/rootfs" useradd -m -s /bin/bash -G sudo,audio,video,plugdev live || true
echo 'live:live' | chroot "$WORK/rootfs" chpasswd
echo 'live ALL=(ALL) NOPASSWD:ALL' > "$WORK/rootfs/etc/sudoers.d/live"
chmod 0440 "$WORK/rootfs/etc/sudoers.d/live"

# Enable the selected display manager and any explicitly requested services.
chroot "$WORK/rootfs" systemctl enable NetworkManager
for service in "${EXTRA_SERVICES[@]}"; do chroot "$WORK/rootfs" systemctl enable "$service"; done
if [[ "$DESKTOP" == xfce || "$DESKTOP" == xfce4 ]]; then
  mkdir -p "$WORK/rootfs/etc/lightdm/lightdm.conf.d"
  cat > "$WORK/rootfs/etc/lightdm/lightdm.conf.d/10-live-autologin.conf" <<'EOF'
[Seat:*]
autologin-user=live
autologin-user-timeout=0
EOF
fi

# Kernel and initramfs stay outside the compressed live root filesystem.
KERNEL="$(find "$WORK/rootfs/boot" -maxdepth 1 -type f -name 'vmlinuz-*' | sort -V | tail -n 1)"
INITRD="$(find "$WORK/rootfs/boot" -maxdepth 1 -type f -name 'initrd.img-*' | sort -V | tail -n 1)"
[[ -n "$KERNEL" && -n "$INITRD" ]] || { echo "Kernel/initramfs not found after package install." >&2; exit 1; }
cp "$KERNEL" "$WORK/iso/boot/vmlinuz"
cp "$INITRD" "$WORK/iso/boot/initrd.img"

chroot "$WORK/rootfs" apt-get clean
rm -rf "$WORK/rootfs/var/lib/apt/lists/"*
cleanup
trap - EXIT
mksquashfs "$WORK/rootfs" "$WORK/iso/live/filesystem.squashfs" -noappend -comp xz -b 1M
cat > "$WORK/iso/boot/grub/grub.cfg" <<EOF
set timeout=5
set default=0
menuentry "$NAME (Live)" {
  linux /boot/vmlinuz boot=live components username=live hostname=iso-studio quiet ---
  initrd /boot/initrd.img
}
EOF
# grub-mkrescue creates a hybrid image with El Torito BIOS and EFI boot entries.
grub-mkrescue -o "$OUTPUT" "$WORK/iso" -- -volid ISO_STUDIO
xorriso -indev "$OUTPUT" -report_el_torito as_mkisofs
file "$OUTPUT"
sha256sum "$OUTPUT" | tee "$OUTPUT.sha256"
echo "Packaged ISO: $OUTPUT"
