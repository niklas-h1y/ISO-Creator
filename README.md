# Custom Bootable ISO Studio

A visual, node-based boot image and ISO authoring workbench. Design boot flows, edit BIOS/UEFI screens, validate a typed graph, inspect generated assembly/C, and export a reproducible project bundle.

## Current status

The first implementation is a browser-based studio with:
- BIOS / Setup / Start / BSOD screen editors
- A draggable node graph with typed ports, connections, validation, and control-flow-aware IR
- NASM real-mode and UEFI-oriented C source previews
- Project JSON import/export and starter templates
- A build panel that explains and prepares the external toolchain workflow

**Important:** browser builds do not execute arbitrary native toolchains. To produce a bootable ISO, install NASM, Clang/LLD, OVMF, xorriso, and QEMU and use the generated project with the documented native build steps. The UI never claims an ISO was built when no native compiler ran.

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

See `docs/BUILD_PIPELINE.md` for the intended build contract and safety notes.

## Architecture

- `src/model`: serializable project and node types
- `src/compiler`: validation, control-flow IR, NASM and UEFI source emitters
- `src/components`: editor UI
- `src/styles.css`: dark workstation UI

The graph compiler explicitly models branches and loops; it does not pretend a control-flow graph is a simple topological DAG.
