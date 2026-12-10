import {useEffect,useRef,useState} from 'react';
import {Disc,MonitorPlay,Pause,Play,RefreshCw,Upload} from 'lucide-react';

declare global {
  interface Window {
    V86Starter?: new (options: Record<string, unknown>) => {
      add_listener?: (name: string, callback: (...args: unknown[]) => void) => void;
      stop?: () => void;
      run?: () => void;
      destroy?: () => void;
    };
    V86?: new (options: Record<string, unknown>) => {
      add_listener?: (name: string, callback: (...args: unknown[]) => void) => void;
      stop?: () => void;
      run?: () => void;
      destroy?: () => void;
    };
  }
}

const V86_SCRIPT='https://copy.sh/v86/build/libv86.js';
const V86_WASM='https://copy.sh/v86/build/v86.wasm';
const BIOS='https://copy.sh/v86/bios/seabios.bin';
const VGA_BIOS='https://copy.sh/v86/bios/vgabios.bin';

function loadV86():Promise<void>{
  if(window.V86Starter||window.V86)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const existing=document.querySelector<HTMLScriptElement>('script[data-v86-loader]');
    if(existing){existing.addEventListener('load',()=>resolve(),{once:true});existing.addEventListener('error',()=>reject(new Error('Could not load the v86 emulator script.')),{once:true});return;}
    const script=document.createElement('script');script.src=V86_SCRIPT;script.async=true;script.dataset.v86Loader='true';
    script.onload=()=>resolve();script.onerror=()=>reject(new Error('Could not load v86. Check your internet connection or content blocker.'));
    document.head.appendChild(script);
  });
}

export default function EmulatorPreview({builtIso,builtName}:{builtIso?:Blob|null;builtName?:string}){
  const screenRef=useRef<HTMLDivElement>(null);
  const emulatorRef=useRef<{stop?:()=>void;destroy?:()=>void;run?:()=>void}|null>(null);
  const [file,setFile]=useState<File|null>(null);
  const [status,setStatus]=useState('Choose an ISO or build one in the Build panel.');
  const [busy,setBusy]=useState(false);
  const [running,setRunning]=useState(false);
  const [sourceName,setSourceName]=useState('');
  const selectedBlob=file??builtIso??null;
  const selectedName=file?.name??builtName??'Built project ISO';

  const stop=()=>{try{emulatorRef.current?.stop?.();emulatorRef.current?.destroy?.();}catch{}emulatorRef.current=null;setRunning(false);};
  const start=async()=>{
    if(!selectedBlob){setStatus('Build an ISO or choose an .iso file first.');return;}
    stop();setBusy(true);setStatus('Loading v86 emulator and BIOS…');
    try{
      await loadV86();
      const Constructor=window.V86Starter??window.V86;
      if(!Constructor)throw new Error('v86 loaded but its constructor was not found.');
      const screen=screenRef.current;
      if(!screen)throw new Error('The emulator display is not ready.');
      screen.replaceChildren();
      const buffer=await selectedBlob.arrayBuffer();
      const emulator=new Constructor({
        wasm_path:V86_WASM,
        bios:{url:BIOS},
        vga_bios:{url:VGA_BIOS},
        cdrom:{buffer},
        memory_size:32*1024*1024,
        vga_memory_size:8*1024*1024,
        screen_container:screen,
        autostart:true
      });
      emulatorRef.current=emulator;
      emulator.add_listener?.('emulator-ready',()=>{setStatus('Virtual PC ready · booting ISO…');setRunning(true);});
      emulator.add_listener?.('emulator-started',()=>{setStatus('Running in v86 · keyboard input is active');setRunning(true);});
      setSourceName(selectedName);
      setStatus('Starting virtual x86 PC…');
    }catch(error){stop();setStatus(error instanceof Error?error.message:'Could not start the emulator.');}
    finally{setBusy(false);}
  };
  useEffect(()=>()=>{try{emulatorRef.current?.stop?.();emulatorRef.current?.destroy?.();}catch{}},[]);
  return <div className="emulator-page">
    <div className="emulator-heading"><div><div className="eyebrow">VIRTUAL HARDWARE / X86 EMULATION</div><h2>Live boot preview <span className="badge">V86</span></h2><p>Boot your generated ISO in an emulated PC, directly in this browser.</p></div><div className="emulator-actions"><label className="secondary-btn upload-iso"><Upload size={14}/> Choose ISO<input type="file" accept=".iso,application/x-iso9660-image" onChange={e=>{stop();setFile(e.target.files?.[0]??null);setStatus(e.target.files?.[0]?.name??'Choose an ISO or build one in the Build panel.');}} hidden/></label><button className="primary-btn" disabled={!selectedBlob||busy} onClick={start}>{busy?<RefreshCw className="spin" size={14}/>:<Play size={14} fill="currentColor"/>}{running?'Restart VM':'Run ISO'}</button><button className="secondary-btn" disabled={!running&&!busy} onClick={()=>{stop();setStatus('Virtual machine stopped.')}}><Pause size={14}/> Stop</button></div></div>
    <div className="emulator-shell"><div className="emulator-toolbar"><span><i className={running?'status-dot running':'status-dot'}/>{running?'VIRTUAL MACHINE RUNNING':'VIRTUAL MACHINE IDLE'}</span><span>{sourceName||selectedName||'NO DISK SELECTED'}</span><span>32 MB RAM · VGA · BIOS</span></div><div className="emulator-screen-wrap"><div className="emulator-screen" ref={screenRef}><div className="emulator-placeholder"><MonitorPlay size={36}/><b>Virtual PC display</b><span>Build or select an ISO, then press Run ISO.</span></div></div></div><div className="emulator-status"><span><Disc size={13}/>{status}</span><span>v86 · x86 PC emulator</span></div></div>
    <div className="emulator-info"><b>What this tests</b><p>This runs the actual ISO in an x86 PC emulator. It can reveal boot-catalog, boot-sector, and firmware problems that a static preview cannot. The emulator and BIOS files load from the v86 project on first use; your ISO stays in this browser and is not uploaded.</p></div>
  </div>;
}
