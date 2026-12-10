import type { Project } from '../model/types';

const SECTOR = 2048;
const encoder = new TextEncoder();
const pad = (s: string, n: number) => encoder.encode(s.replace(/[^\x20-\x7e]/g, '_').slice(0, n).padEnd(n, ' '));
const put16 = (v: DataView, o: number, n: number) => { v.setUint16(o, n, true); v.setUint16(o + 2, n, false); };
const put32 = (v: DataView, o: number, n: number) => { v.setUint32(o, n, true); v.setUint32(o + 4, n, false); };
const putLE32 = (v: DataView, o: number, n: number) => v.setUint32(o, n, true);
const sectors = (n: number) => Math.ceil(n / SECTOR);
const copyAt = (target: Uint8Array, offset: number, source: Uint8Array) => target.set(source, offset);

function bootSector(project: Project): Uint8Array {
  const title = project.screens.start.title.replace(/[^\x20-\x7e]/g, '').slice(0, 100) || project.name.slice(0, 100);
  const subtitle = project.screens.start.subtitle.replace(/[^\x20-\x7e]/g, '').slice(0, 140);
  const message = encoder.encode(title + '\r\n' + subtitle + '\r\nBoot image created by ISO Studio.\r\n');
  const code = new Uint8Array([0xfa,0x31,0xc0,0x8e,0xd8,0x8e,0xc0,0x8e,0xd0,0xbc,0x00,0x7c,0xfb,0xbe,0x00,0x00,0xac,0x84,0xc0,0x74,0x06,0xb4,0x0e,0xcd,0x10,0xeb,0xf5,0xeb,0xfe]);
  const msgOffset = code.length;
  code[14] = (0x7c00 + msgOffset) & 255;
  code[15] = ((0x7c00 + msgOffset) >>> 8) & 255;
  if (msgOffset + message.length > 510) throw new Error('The Start screen text is too long for the first-stage boot sector. Shorten the headline or subtitle.');
  const sector = new Uint8Array(512);
  sector.fill(0);
  sector.set(code, 0);
  sector.set(message, msgOffset);
  sector[510] = 0x55;
  sector[511] = 0xaa;
  return sector;
}

function isoDate() {
  const d = new Date();
  return new Uint8Array([d.getUTCFullYear()-1900,d.getUTCMonth()+1,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds(),0]);
}
function directoryRecord(name: Uint8Array, extent: number, size: number, directory = false): Uint8Array {
  const length = 33 + name.length + (name.length % 2 === 0 ? 1 : 0);
  const out = new Uint8Array(length);
  const v = new DataView(out.buffer);
  out[0] = length; out[1] = 0;
  put32(v, 2, extent); put32(v, 10, size);
  out.set(isoDate(), 18);
  out[25] = directory ? 2 : 0;
  out[26] = 0; out[27] = 0; put16(v, 28, 1);
  out[32] = name.length; out.set(name, 33);
  return out;
}
function pathTable(bigEndian: boolean, rootExtent: number) {
  const b = new Uint8Array(10); b[0] = 1; b[1] = 0;
  const v = new DataView(b.buffer);
  if (bigEndian) { v.setUint32(2, rootExtent, false); v.setUint16(6, 1, false); }
  else { v.setUint32(2, rootExtent, true); v.setUint16(6, 1, true); }
  b[8] = 0; b[9] = 0; return b;
}
function decodeAsset(dataUrl?: string): Uint8Array {
  if (!dataUrl) return new Uint8Array();
  const comma = dataUrl.indexOf(',');
  const meta = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (meta.includes(';base64')) {
    const raw = atob(body); const bytes = new Uint8Array(raw.length);
    for (let i=0;i<raw.length;i++) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }
  return encoder.encode(decodeURIComponent(body));
}
function safeIsoName(name: string, used: Set<string>) {
  const base = name.normalize('NFKD').replace(/[^a-zA-Z0-9_.-]/g, '_').replace(/^\.+/, '').toUpperCase().slice(0, 24) || 'ASSET';
  let candidate = base + ';1'; let i = 1;
  while (used.has(candidate)) candidate = base.slice(0, 20) + '_' + i++ + ';1';
  used.add(candidate); return encoder.encode(candidate);
}
function catalog(bootLba: number) {
  const b = new Uint8Array(SECTOR);
  b[0] = 1; b[1] = 0; b.set(pad('ISO STUDIO EL TORITO', 24), 4);
  b[30] = 0x55; b[31] = 0xaa;
  b[32] = 0x88; b[33] = 0; b[34] = 0; b[35] = 0; b[36] = 0;
  new DataView(b.buffer).setUint16(40, 1, true);
  new DataView(b.buffer).setUint32(42, bootLba, true);
  let sum = 0; for (let i=0;i<32;i+=2) sum = (sum + b[i] + (b[i+1] << 8)) & 0xffff;
  new DataView(b.buffer).setUint16(28, (-sum) & 0xffff, true);
  return b;
}

function verifyIsoImage(image: Uint8Array, catalogLba: number, bootLba: number) {
  const view = new DataView(image.buffer, image.byteOffset, image.byteLength);
  const sector = (lba: number) => image.subarray(lba * SECTOR, (lba + 1) * SECTOR);
  if (image.length % SECTOR !== 0) throw new Error('ISO verification failed: image size is not sector-aligned.');
  const pvd = sector(16);
  if (pvd[0] !== 1 || new TextDecoder().decode(pvd.subarray(1, 6)) !== 'CD001' || pvd[6] !== 1) {
    throw new Error('ISO verification failed: primary volume descriptor is missing or malformed.');
  }
  const bootRecord = sector(17);
  if (bootRecord[0] !== 0 || new TextDecoder().decode(bootRecord.subarray(1, 6)) !== 'CD001' ||
      new TextDecoder().decode(bootRecord.subarray(7, 39)).trim() !== 'EL TORITO SPECIFICATION') {
    throw new Error('ISO verification failed: El Torito boot record is missing.');
  }
  if (view.getUint32(17 * SECTOR + 71, true) !== catalogLba) {
    throw new Error('ISO verification failed: boot catalog pointer is invalid.');
  }
  const catalogSector = sector(catalogLba);
  let checksum = 0;
  for (let i = 0; i < 32; i += 2) checksum = (checksum + catalogSector[i] + (catalogSector[i + 1] << 8)) & 0xffff;
  if (catalogSector[0] !== 1 || catalogSector[30] !== 0x55 || catalogSector[31] !== 0xaa || checksum !== 0) {
    throw new Error('ISO verification failed: El Torito validation entry checksum is invalid.');
  }
  if (catalogSector[32] !== 0x88 || new DataView(catalogSector.buffer, catalogSector.byteOffset).getUint32(42, true) !== bootLba) {
    throw new Error('ISO verification failed: bootable catalog entry does not point to the boot image.');
  }
  const boot = image.subarray(bootLba * SECTOR, bootLba * SECTOR + 512);
  if (boot.length !== 512 || boot[510] !== 0x55 || boot[511] !== 0xaa) {
    throw new Error('ISO verification failed: boot image signature 0x55AA is missing.');
  }
  if (sector(18)[0] !== 255) throw new Error('ISO verification failed: volume descriptor terminator is missing.');
}

export interface IsoBuildResult { blob: Blob; fileName: string; bytes: number; includedFiles: number; }
export function buildBiosIso(project: Project): IsoBuildResult {
  if (project.target !== 'bios') throw new Error('The browser ISO builder currently supports BIOS/El Torito. Switch the project target to BIOS to build this image.');
  const boot = bootSector(project);
  const used = new Set<string>();
  const files: { name: Uint8Array; data: Uint8Array }[] = [
    { name: encoder.encode('PROJECT.JSON;1'), data: encoder.encode(JSON.stringify(project, null, 2)) },
    { name: encoder.encode('README.TXT;1'), data: encoder.encode('This is a BIOS El Torito bootable ISO created in ISO Studio.\r\nThe boot sector displays the Start screen headline and subtitle.\r\nPROJECT.JSON contains the editable project.\r\n') },
    { name: encoder.encode('BOOT.BIN;1'), data: boot }
  ];
  used.add('PROJECT.JSON;1'); used.add('README.TXT;1'); used.add('BOOT.BIN;1');
  for (const asset of project.assets) {
    if (!asset.dataUrl) continue;
    const name = safeIsoName(asset.name, used);
    files.push({ name, data: decodeAsset(asset.dataUrl) });
  }

  // ISO system area (0-15), descriptors (16-18), catalog (19), boot image (20).
  const catalogLba = 19, bootLba = 20, littlePathLba = 21, bigPathLba = 22, rootLba = 23;
  const rootRecordsLength = 34 + 34 + files.reduce((sum, f) => sum + directoryRecord(f.name, 0, f.data.length).length, 0);
  const rootBytes = new Uint8Array(sectors(rootRecordsLength) * SECTOR);
  let nextFileLba = rootLba + sectors(rootRecordsLength);
  const fileRecords: Uint8Array[] = [];
  const filePlacements: { lba: number; data: Uint8Array }[] = [];
  for (const f of files) {
    fileRecords.push(directoryRecord(f.name, nextFileLba, f.data.length));
    filePlacements.push({ lba: nextFileLba, data: f.data });
    nextFileLba += Math.max(1, sectors(f.data.length));
  }
  const dot = directoryRecord(new Uint8Array([0]), rootLba, rootBytes.length, true);
  const dotdot = directoryRecord(new Uint8Array([1]), rootLba, rootBytes.length, true);
  let rp = 0; copyAt(rootBytes, rp, dot); rp += dot.length; copyAt(rootBytes, rp, dotdot); rp += dotdot.length;
  for (const rec of fileRecords) { copyAt(rootBytes, rp, rec); rp += rec.length; }

  const totalSectors = nextFileLba;
  const image = new Uint8Array(totalSectors * SECTOR);
  // Primary volume descriptor.
  const pvd = image.subarray(16*SECTOR,17*SECTOR); const pv = new DataView(pvd.buffer,pvd.byteOffset,pvd.byteLength);
  pvd[0]=1; pvd.set(pad('CD001',5),1); pvd[6]=1;
  pvd.set(pad('ISO STUDIO',32),8); pvd.set(pad(project.name.toUpperCase(),32),40);
  put32(pv,80,totalSectors); put16(pv,120,1); put16(pv,124,1); put16(pv,128,SECTOR);
  put32(pv,132,10); putLE32(pv,140,littlePathLba); putLE32(pv,144,0); pv.setUint32(148,bigPathLba,false); pv.setUint32(152,0,false);
  pvd.set(directoryRecord(new Uint8Array([0]),rootLba,rootBytes.length,true),156);
  pvd.set(pad('ISO STUDIO',128),574); pvd.set(pad('ISO Studio in-browser builder',128),702);
  const stamp = '0000000000000000\0';
  pvd.set(encoder.encode(stamp),813); pvd.set(encoder.encode(stamp),830); pvd.set(encoder.encode(stamp),847); pvd.set(encoder.encode(stamp),864); pvd[881]=1;
  // El Torito boot record descriptor.
  const br = image.subarray(17*SECTOR,18*SECTOR); br[0]=0; br.set(pad('CD001',5),1); br[6]=1;
  br.set(pad('EL TORITO SPECIFICATION',32),7); br.set(pad('ISO STUDIO',32),39); new DataView(br.buffer,br.byteOffset,br.byteLength).setUint32(71,catalogLba,true);
  const term=image.subarray(18*SECTOR,19*SECTOR);term[0]=255;term.set(pad('CD001',5),1);term[6]=1;
  copyAt(image,catalogLba*SECTOR,catalog(bootLba));
  copyAt(image,bootLba*SECTOR,boot);
  copyAt(image,littlePathLba*SECTOR,pathTable(false,rootLba));
  copyAt(image,bigPathLba*SECTOR,pathTable(true,rootLba));
  copyAt(image,rootLba*SECTOR,rootBytes);
  for (const item of filePlacements) copyAt(image,item.lba*SECTOR,item.data);

  verifyIsoImage(image, catalogLba, bootLba);\n\n  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48) || 'iso-studio';
  return { blob: new Blob([image], { type: 'application/x-iso9660-image' }), fileName: safeName + '.iso', bytes: image.length, includedFiles: files.length };
}
