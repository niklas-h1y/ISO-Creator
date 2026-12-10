# ISO Studio Live Linux

This is the first real operating-system target for ISO Studio: an unmodified Linux kernel with a tiny BusyBox userspace, packaged as a BIOS-bootable GRUB ISO.

It is deliberately a small bring-up image, not a finished desktop distribution. On boot it launches a real interactive shell. Commands such as `uname`, `ls`, `cat`, `mount`, and `dmesg` are actual BusyBox applets running on the Linux kernel.

## Build

Run the **Build Linux live ISO** workflow from the repository's Actions tab. The workflow installs a Linux kernel and static BusyBox in a clean Ubuntu runner, creates an initramfs, packages it with GRUB and xorriso, then uploads `iso-studio-live-linux.iso` as a workflow artifact.

## Test

Download and extract the workflow artifact, then choose the ISO in ISO Studio's Preview tab and press **Run ISO**. v86 emulates a PC; the ISO itself contains the Linux kernel and userspace.

## Scope

- Real Linux kernel, not a simulated desktop.
- BusyBox userspace and an interactive root shell.
- GRUB BIOS boot.
- Initramfs root filesystem (ephemeral; changes are lost on reboot).
- No graphical desktop, package manager, persistent disk, networking configuration, or application installer yet.
- UEFI boot is not included in this first image.

The next milestones are a persistent writable disk, a package/application format, networking, and then a lightweight graphical session.
