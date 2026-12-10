# Native build pipeline contract

The web editor emits source and a portable project manifest. It does not pretend a browser can invoke NASM, Clang, xorriso, or QEMU.

## BIOS path
1. Validate the graph and settings.
2. Lower control-flow blocks to explicit labels and conditional/unconditional jumps.
3. Assemble a 512-byte first stage with NASM (signature 0xAA55).
4. Place additional stages and payloads in an ISO staging directory.
5. Use xorriso with an El Torito boot image to create the ISO 9660 image.

## UEFI path
1. Lower graph operations to a UEFI application entry point.
2. Compile a PE/COFF EFI executable using Clang and an installed UEFI SDK.
3. Stage it at EFI/BOOT/BOOTX64.EFI (architecture-dependent).
4. Build an ISO with an appropriate EFI boot image / El Torito platform entry.

## Preview
Use QEMU with SeaBIOS for BIOS testing and OVMF for UEFI testing. Test in an isolated VM first.

## Compiler correctness
A graph with branches or loops is a control-flow graph, not a DAG. The compiler IR preserves successor edges and branch port identity. A production lowerer must assign labels, emit conditional jumps, and validate loop exits before generating machine code.
