# Native Linux ISO packaging

This is the **real packaging stage** for ISO Studio. It assembles a Debian live root filesystem, installs a Linux kernel and desktop environment, compresses the root filesystem with SquashFS, then creates a hybrid BIOS/UEFI bootable ISO with GRUB and xorriso.

## Build locally

On Debian or Ubuntu:

```bash
sudo apt-get update
sudo apt-get install -y debootstrap squashfs-tools xorriso grub-pc-bin grub-efi-amd64-bin grub-common mtools dosfstools jq
sudo bash packaging/build-linux-iso.sh packaging/manifest.example.json dist/iso-studio-linux.iso
```

The generated ISO is at `dist/iso-studio-linux.iso`; a SHA-256 checksum is written beside it. Boot it in a VM first. The live desktop logs in as `live` (password: `live`); the account has passwordless sudo and should be changed before redistributing the image.

## Manifest

The JSON manifest accepts:
- `name`: ISO menu label
- `base`: descriptive base label (the current native packager targets Debian stable)
- `desktop`: `XFCE` (default), `GNOME`, or `KDE`
- `packages`: extra Debian package names
- `services`: extra systemd services to enable

The package stage currently targets Debian stable on amd64. Package names are validated for safe characters; apt still validates that packages exist. The script runs as root because debootstrap, chroot mounts, and ISO assembly require native Linux privileges.

## GitHub-hosted packaging

The repository's **Package Linux ISO** workflow runs the same script on an Ubuntu runner and publishes the ISO plus checksum as a short-lived workflow artifact. This is a native build environment, not code running inside GitHub Pages. A static Pages site cannot execute debootstrap, chroot, GRUB, or xorriso in the visitor's browser.
