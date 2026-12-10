# Custom Bootable ISO Studio

**Open the web app:** https://niklas-h1y.github.io/ISO-Creator/

A visual, node-based boot image and ISO authoring workbench. Design boot flows, edit BIOS/UEFI screens, validate a typed graph, inspect generated assembly/C, and export a reproducible project bundle.

## Current status

The app is a browser-based studio with:
- BIOS / Setup / Start / BSOD screen editors
- A draggable node graph with typed ports, connections, validation, and control-flow-aware IR
- NASM real-mode and UEFI-oriented C source previews
- Project JSON import/export and starter templates
- A client-side BIOS ISO builder (ISO 9660 + El Torito) that produces a downloadable `.iso` without uploading project data
- Asset inclusion: imported files are packed into the ISO alongside `PROJECT.JSON` and a README
- A GitHub Pages deployment workflow

**Current ISO builder scope:** the in-browser builder creates a BIOS El Torito bootable ISO. Its first-stage boot sector displays the configured Start-screen headline and subtitle; the ISO also contains the editable project JSON and imported assets. It does not yet compile the visual node graph into a complete operating-system kernel. UEFI image creation and QEMU-in-browser preview are not implemented yet.

## Run locally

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

Open the Build panel and choose **Build bootable BIOS ISO**. Download the resulting `.iso` and test it in QEMU or another virtual machine before using physical hardware. See `docs/BUILD_PIPELINE.md` for scope and native build notes.

## Architecture

- `src/model`: serializable project and node types
- `src/compiler`: validation, control-flow IR, NASM and UEFI source emitters
- `src/components`: editor UI
- `src/styles.css`: dark workstation UI

The graph compiler explicitly models branches and loops; it does not pretend a control-flow graph is a simple topological DAG.
