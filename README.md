# Custom Bootable ISO Studio

**Open the web app:** https://niklas-h1y.github.io/ISO-Creator/

A visual, node-based boot image and ISO authoring workbench. Design boot flows, edit BIOS/UEFI screens, validate a typed graph, inspect generated assembly/C, and export a reproducible project bundle.

## Current status

The app is a browser-based studio with:
- BIOS / Setup / Start / BSOD screen editors
- A draggable node graph with typed ports, connections, validation, and control-flow-aware IR
- NASM real-mode and UEFI-oriented C source previews
- Project JSON import/export and starter templates
- A client-side BIOS ISO builder (ISO 9660 + El Torito) with structural verification before download
- A v86-powered x86 PC preview that boots either the generated ISO or a user-selected local ISO in the browser
- A native Linux packaging stage that installs a real Linux kernel and desktop into a Debian live root filesystem, compresses it with SquashFS, and creates a hybrid BIOS/UEFI ISO with GRUB and xorriso
- Asset inclusion: imported files are packed into the ISO alongside `PROJECT.JSON` and a README
- A GitHub Pages deployment workflow

**Current ISO builder scope:** the in-browser builder creates a BIOS El Torito bootable ISO. Its first-stage boot sector displays the configured Start-screen headline and subtitle; the ISO also contains the editable project JSON and imported assets. The Preview tab runs the actual ISO using the v86 x86 emulator, including BIOS boot, and the builder verifies the primary volume descriptor, El Torito catalog checksum, boot entry, and 0x55AA boot signature before offering a download. The browser-generated demo image still halts after displaying its text; it is not a full operating system, and graph nodes are stored as project data. Separately, the repository now has a native GitHub Actions workflow that builds a real Linux-kernel + BusyBox live ISO with GRUB. That Linux image currently boots to a command shell, not a desktop. The browser-only ISO builder and UEFI image creation are still limited.

## Package a real Linux desktop ISO\n\nThe compiler can export a packaging manifest from the current project. The native packager in `packaging/` consumes that manifest and creates a Debian live ISO with a Linux kernel, selected desktop environment, package set, SquashFS root filesystem, and GRUB BIOS/UEFI boot support. See [`packaging/README.md`](packaging/README.md) for local build instructions. The **Package Linux ISO** workflow runs the same native packager on an Ubuntu runner and publishes the ISO plus SHA-256 checksum as an artifact. This is a real live Linux desktop image; it is not built inside the GitHub Pages browser session.\n\n## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Build the web app

```bash
npm run build
npm run preview
```

## Project format

Projects are JSON documents (schema version 1) containing screen configuration, graph nodes, edges, assets, and build settings. Use **Project → Export JSON** to save and **Import JSON** to restore.

## Boot image toolchain

For a native build pipeline, install:
- NASM (BIOS stage / real-mode assembly)
- Clang + LLD (freestanding UEFI C)
- GNU-EFI or an equivalent UEFI SDK
- xorriso (ISO 9660 + El Torito image creation)
- OVMF (UEFI firmware for testing)
- QEMU (BIOS and UEFI preview)

Open the Build panel and choose **Build bootable BIOS ISO**. Then open **Preview** and choose **Run ISO** to boot the generated image in v86. You can also select an existing `.iso` file to inspect it. The emulator loads its BIOS and WebAssembly runtime from the v86 project on first use; the ISO itself remains in the browser. See `docs/BUILD_PIPELINE.md` for scope and native build notes.

## Architecture

- `src/model`: serializable project and node types
- `src/compiler`: validation, control-flow IR, NASM and UEFI source emitters
- `src/components`: editor UI
- `src/styles.css`: dark workstation UI

The graph compiler explicitly models branches and loops; it does not pretend a control-flow graph is a simple topological DAG.
