# Browser ISO builder and native build pipeline

## Build an ISO on the site (BIOS)

1. Open the **Node Graph** or one of the screen tabs and configure the project.
2. In the Inspector, import files under **Assets**. Imported files are embedded in the project and copied into the ISO root directory.
3. Set the target to **BIOS**.
4. Open **Build** and choose **Build bootable BIOS ISO**.
5. Download the generated `.iso` and test it in QEMU or another virtual machine.

The browser-side writer creates an ISO 9660 image with an El Torito no-emulation boot catalog and a 512-byte BIOS boot image. The boot sector prints the configured Start-screen headline and subtitle using BIOS teletype output. The ISO also includes `PROJECT.JSON`, `README.TXT`, `BOOT.BIN`, and uploaded assets. Image construction happens locally in the browser; project contents are not uploaded to a build server.

**Current limitations:** the BIOS first stage is a small display-and-halt boot demo. The visual node graph is serialized into the project JSON but is not yet lowered into executable boot code. UEFI ISO generation, a kernel payload, a second-stage loader, and QEMU browser preview are not implemented. The in-browser builder currently rejects the UEFI target rather than generating a misleading image.

## Native build pipeline roadmap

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

Use QEMU with SeaBIOS for BIOS testing and OVMF for UEFI testing. Test in an isolated VM first.

## Compiler correctness

A graph with branches or loops is a control-flow graph, not a DAG. The compiler IR preserves successor edges and branch port identity. A production lowerer must assign labels, emit conditional jumps, and validate loop exits before generating machine code.
