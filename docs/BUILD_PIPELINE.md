# Browser ISO builder and native build pipeline

## Build an ISO on the site (BIOS)

1. Open the **Node Graph** or one of the screen tabs and configure the project.
2. In the Inspector, import files under **Assets**. Imported files are embedded in the project and copied into the ISO root directory.
3. Set the target to **BIOS**.
4. Open **Build** and choose **Build bootable BIOS ISO**.
5. Open **Preview** and press **Run ISO** to boot the generated image in v86. You can also choose an existing ISO file in the Preview tab.

The browser-side writer creates an ISO 9660 image with an El Torito no-emulation boot catalog and a 512-byte BIOS boot image. The boot sector prints the configured Start-screen headline and subtitle using BIOS teletype output. The ISO also includes `PROJECT.JSON`, `README.TXT`, `BOOT.BIN`, and uploaded assets. Before download, the builder verifies the PVD, El Torito boot record, catalog validation checksum, bootable entry, and 0x55AA boot signature. Image construction happens locally in the browser; project contents are not uploaded to a build server.

**Current limitations:** the BIOS first stage is a small display-and-halt boot demo. The visual node graph is serialized into the project JSON but is not yet lowered into executable boot code. The v86 preview boots the actual ISO in an emulated x86 PC; v86's BIOS and WebAssembly runtime are fetched from the upstream v86 host on first use. UEFI ISO generation, a kernel payload, and a second-stage loader are not implemented. The in-browser builder currently rejects the UEFI target rather than generating a misleading image.

## Build the real Linux live ISO\n\n1. Open **Build → Build real Linux live ISO** in the web studio, or open the repository's Actions tab and select **Build Linux live ISO**.\n2. Run the workflow manually. It installs a distribution kernel, static BusyBox, GRUB, and xorriso in a clean Ubuntu runner.\n3. Download the `iso-studio-live-linux` artifact from the completed workflow run.\n4. Extract the ISO, choose it in **Preview**, and press **Run ISO**. The emulator has been configured with 128 MB RAM for this workload.\n\nThe image boots a real Linux kernel and starts a BusyBox userspace shell from an initramfs. It is an initial bring-up target: no desktop, persistent storage, package manager, or network setup yet. Changes made in the shell disappear at reboot. The browser-only ISO builder remains a separate demo image and does not compile Linux.\n\n## Native build pipeline roadmap

### BIOS path
1. Validate graph and project settings.
2. Lower control-flow blocks to explicit labels and conditional/unconditional jumps.
3. Assemble a 512-byte first stage with NASM (signature 0xAA55).
4. Place additional stages and payload files in an ISO staging directory.
5. Use xorriso with an El Torito boot image to create the ISO 9660 image.

### UEFI path
1. Lower graph operations to a UEFI application entry point.
2. Compile a PE/COFF EFI executable using Clang and an installed UEFI SDK.
3. Stage it at `EFI/BOOT/BOOTX64.EFI` (architecture-dependent).
4. Build an ISO with an appropriate EFI boot image / El Torito platform entry.

## Preview and safety

Use the in-browser v86 preview or QEMU with SeaBIOS for BIOS testing and OVMF for UEFI testing. Test in an isolated VM first.

## Compiler correctness

A graph with branches or loops is a control-flow graph, not a DAG. The compiler IR preserves successor edges and branch port identity. A production lowerer must assign labels, emit conditional jumps, and validate loop exits before generating machine code.
