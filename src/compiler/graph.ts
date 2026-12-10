import type{GraphNode,GraphEdge,Project}from'../model/types';
export interface Diagnostic{level:'error'|'warning'|'info';message:string;nodeId?:string}
export interface IRBlock{label:string;op:string;args:Record<string,unknown>;successors:string[]}
export interface GraphIR{entry:string;blocks:IRBlock[];diagnostics:Diagnostic[]}
export function compileGraph(nodes:GraphNode[],edges:GraphEdge[]):GraphIR{
 const diagnostics:Diagnostic[]=[];const ids=new Set(nodes.map(n=>n.id));
 for(const e of edges)if(!ids.has(e.from)||!ids.has(e.to))diagnostics.push({level:'error',message:'An edge references a missing node.'});
 for(const n of nodes){const out=edges.filter(e=>e.from===n.id);if(n.kind==='branch'&&!out.some(e=>e.fromPort==='true'))diagnostics.push({level:'error',message:'Branch is missing its TRUE path.',nodeId:n.id});if(n.kind==='branch'&&!out.some(e=>e.fromPort==='false'))diagnostics.push({level:'error',message:'Branch is missing its FALSE path.',nodeId:n.id});if(n.kind!=='halt'&&n.kind!=='branch'&&n.kind!=='loop'&&n.kind!=='entry'&&out.length===0)diagnostics.push({level:'warning',message:'Node has no outgoing flow connection.',nodeId:n.id});}
 const entries=nodes.filter(n=>n.kind==='entry');if(entries.length!==1)diagnostics.push({level:'error',message:'Expected exactly one Entry node; found '+entries.length+'.'});
 return{entry:entries[0]?'node_'+entries[0].id:'',blocks:nodes.map(n=>({label:'node_'+n.id,op:n.kind,args:{title:n.title,...n.data},successors:edges.filter(e=>e.from===n.id).map(e=>'node_'+e.to)})),diagnostics};
}
export function validateProject(p:Project){const r=compileGraph(p.nodes,p.edges);if(p.schemaVersion!==1)r.diagnostics.push({level:'error',message:'Unsupported project schema version.'});if(p.settings.memoryKb<64)r.diagnostics.push({level:'error',message:'Memory allocation must be at least 64 KB.'});return r}