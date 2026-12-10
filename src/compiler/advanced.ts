import type{Project,GraphNode,GraphEdge}from'../model/types';
import{NODE_CATALOG,definitionFor}from'./nodeCatalog';
export interface CompilerDiagnostic{severity:'error'|'warning'|'info';code:string;message:string;nodeId?:string}
export interface CompiledNode{ id:string; instruction:string; category:string; config:Record<string,unknown>; inputs:string[]; outputs:string[]; next:string[];routes:{port:string;target:string;input:string}[] }
export interface CompiledOsPlan{format:'iso-studio-build-plan';compilerVersion:string;target:string;name:string;architecture:'x86_64';desktop:Record<string,unknown>;packages:string[];services:string[];policies:Record<string,unknown>;boot:Record<string,unknown>;nodes:CompiledNode[];diagnostics:CompilerDiagnostic[];sourceHash:string;commands:string[]}
const stable=(v:unknown)=>JSON.stringify(v,Object.keys((v&&typeof v==='object'&&!Array.isArray(v))?v as object:{}).sort());
function hash(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(16).padStart(8,'0')}
export function compileOsProject(project:Project):{plan:CompiledOsPlan;diagnostics:CompilerDiagnostic[];ok:boolean;source:string}{
 const diagnostics:CompilerDiagnostic[]=[];const nodes=project.nodes;const edges=project.edges;const ids=new Set(nodes.map(n=>n.id));
 const byId=new Map(nodes.map(n=>[n.id,n]));
 if(!nodes.some(n=>n.data.nodeType==='entry'||n.kind==='entry'))diagnostics.push({severity:'error',code:'E_ENTRY',message:'Graph needs one entry node.'});
 const entry=nodes.filter(n=>n.data.nodeType==='entry'||n.kind==='entry');if(entry.length!==1)diagnostics.push({severity:'error',code:'E_ENTRY_COUNT',message:'Expected exactly one entry node; found '+entry.length+'.'});
 for(const n of nodes){const type=String(n.data.nodeType||n.data.role||'');const def=definitionFor(type);if(def){for(const key of Object.keys(def.defaults)){if(!(key in n.data))diagnostics.push({severity:'warning',code:'W_DEFAULT',message:'Missing '+key+'; compiler will use its default.',nodeId:n.id})}}}
 for(const e of edges){if(!ids.has(e.from)||!ids.has(e.to)){diagnostics.push({severity:'error',code:'E_DANGLING',message:'Connection points to a missing node.'});continue}
 const from=byId.get(e.from)!;const def=definitionFor(String(from.data.nodeType||''));if(def&&!def.outputs.includes(e.fromPort))diagnostics.push({severity:'error',code:'E_PORT_OUT',message:'Invalid output port '+e.fromPort+' on '+from.title,nodeId:from.id});
 const to=byId.get(e.to)!;const td=definitionFor(String(to.data.nodeType||''));if(td&&!td.inputs.includes(e.toPort))diagnostics.push({severity:'error',code:'E_PORT_IN',message:'Invalid input port '+e.toPort+' on '+to.title,nodeId:to.id});
 }
 for(const n of nodes){const d=definitionFor(String(n.data.nodeType||''));if(d&&['logic.and','logic.or','logic.xor','logic.compare'].includes(d.type)){const connected=edges.filter(e=>e.to===n.id).map(e=>e.toPort);for(const port of d.inputs)if(!connected.includes(port))diagnostics.push({severity:'error',code:'E_LOGIC_INPUT',message:'Logic node requires an incoming connection on port '+port+'.',nodeId:n.id})}if(d&&d.category==='Limits'){const values=Object.values(n.data).filter(v=>typeof v==='number');if(values.some(v=>(v as number)<=0))diagnostics.push({severity:'error',code:'E_LIMIT_VALUE',message:'Limit values must be greater than zero.',nodeId:n.id})}}
 const adjacency=new Map<string,string[]>();nodes.forEach(n=>adjacency.set(n.id,[]));edges.forEach(e=>{if(adjacency.has(e.from)&&ids.has(e.to))adjacency.get(e.from)!.push(e.to)});
 const indegree=new Map(nodes.map(n=>[n.id,0]));edges.forEach(e=>{if(indegree.has(e.to)&&ids.has(e.from))indegree.set(e.to,indegree.get(e.to)!+1)});
 const queue=nodes.filter(n=>indegree.get(n.id)===0).map(n=>n.id);const ordered:string[]=[];while(queue.length){const id=queue.shift()!;ordered.push(id);for(const next of adjacency.get(id)||[]){indegree.set(next,indegree.get(next)!-1);if(indegree.get(next)===0)queue.push(next)}}
 if(ordered.length!==nodes.length)diagnostics.push({severity:'warning',code:'W_CYCLE',message:'Graph contains a cycle. Cycles must be implemented with explicit loop/retry nodes.'});
 const compiled=nodes.map(n=>{const type=String(n.data.nodeType||n.data.role||n.kind);const def=definitionFor(type);return{id:n.id,instruction:type,category:def?.category||'Core',config:{...(def?.defaults||{}),...n.data,title:n.title},inputs:def?.inputs||['in'],outputs:def?.outputs||['next'],next:(adjacency.get(n.id)||[]),routes:edges.filter(e=>e.from===n.id).map(e=>({port:e.fromPort,target:e.to,input:e.toPort}))}})
 const policies:Record<string,unknown>={};const packages=new Set<string>();const services=new Set<string>();const desktop:Record<string,unknown>={};const boot:Record<string,unknown>={};
 for(const n of nodes){const type=String(n.data.nodeType||'');const def=definitionFor(type);if(!def)continue;
 if(def.category==='Limits'||def.category==='Security'||def.category==='Network')policies[type]={...def.defaults,...n.data};
 if(type==='package.install'||type==='apps.allowlist'){const list=n.data.packages||n.data.apps;if(Array.isArray(list))list.forEach(v=>packages.add(String(v)))}
 if(type==='service.enable'&&n.data.name)services.add(String(n.data.name));
 if(def.category==='Desktop'||def.category==='Appearance')desktop[type]={...def.defaults,...n.data};
 if(def.category==='Boot')boot[type]={...def.defaults,...n.data};
 }
 const distribution=String((project as Project & {distribution?:string}).distribution||'Debian stable');const commands:string[]=[];if(packages.size){commands.push(distribution.toLowerCase().includes('fedora')?'dnf install -y '+[...packages].join(' '):distribution.toLowerCase().includes('arch')?'pacman -S --noconfirm '+[...packages].join(' '):'apt-get update && apt-get install -y '+[...packages].join(' '))}for(const service of services)commands.push('systemctl enable '+service);const source=JSON.stringify({name:project.name,target:project.target,nodes:compiled,edges,settings:project.settings,commands});
 const plan:CompiledOsPlan={format:'iso-studio-build-plan',compilerVersion:'0.4.0',target:project.target,name:project.name,architecture:'x86_64',desktop,packages:[...packages],services:[...services],policies,boot,nodes:compiled,diagnostics,sourceHash:hash(source),commands} as CompiledOsPlan;
 const ok=!diagnostics.some(d=>d.severity==='error');const shell=['#!/bin/sh','# ISO Studio generated provisioning plan','# Review package names and commands for your target distribution.','set -eu','',...plan.packages.map(p=>'# package: '+p),...plan.services.map(s=>'# enable service: '+s),'echo "Provisioning plan '+plan.sourceHash+' generated; this is not a standalone Linux ISO."'].join('\n');
 return{plan,diagnostics,ok,source:shell};
}
export function compilerNodeCount(){return NODE_CATALOG.length}
export function connectNodes(nodes:GraphNode[],edges:GraphEdge[],from:string,to:string,port='next'):GraphEdge[]{const src=nodes.find(n=>n.id===from);const def=definitionFor(String(src?.data.nodeType||''));const output=def?.outputs.includes(port)?port:'next';return[...edges,{id:'edge-'+Math.random().toString(36).slice(2,9),from,to,fromPort:output,toPort:'in'}]}
