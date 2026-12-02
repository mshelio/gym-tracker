// Rebuilds js/anatomy-paths.js from the muscle-graph artwork. The inputs are read as text and never executed.
//
// 1. Download these files from https://github.com/lilbuda/muscle-graph at commit
//    7d8e246de2bff33b3e4fff050d3d7692427d18c6 into an empty folder, naming each one by its path with
//    "/" replaced by "__": src/anatomy/bodyFront.ts, src/anatomy/bodyBack.ts, src/anatomy/outlines.ts
// 2. node tools/build-anatomy.cjs <thatFolder> js/anatomy-paths.js 7d8e246de2bff33b3e4fff050d3d7692427d18c6
// 3. node tests/version-sw.cjs
//
// The clip shapes and index tables below are ported from muscle-graph's src/advanced-geometry.ts (male model).
const fs=require('node:fs'),path=require('node:path');
const [dir,out,sha]=process.argv.slice(2);
const read=name=>fs.readFileSync(path.join(dir,name),'utf8');

function parts(text){
 const list=[];
 for(const chunk of text.split(/\bslug:\s*/).slice(1)){
  const slug=chunk.match(/^"([^"]+)"/)[1],item={slug,left:[],right:[],common:[]};
  for(const side of ['left','right','common']){
   const m=chunk.match(new RegExp('\\b'+side+':\\s*\\[([\\s\\S]*?)\\]'));
   if(m)item[side]=[...m[1].matchAll(/"([^"]+)"/g)].map(x=>x[1]);
  }
  list.push(item);
 }
 return list;
}
const outline=name=>{const m=read('src__anatomy__outlines.ts').match(new RegExp('export const '+name+':\\s*string\\s*=\\s*\'([^\']+)\''));if(!m)throw Error('outline '+name);return m[1];};

// Clip shapes, ported from muscle-graph's advanced-geometry.ts (male model only).
const r=n=>Math.round(n*100)/100;
function horizontalBands([x,y,w,h],cuts){
 const left=x-4,right=x+w+4,levels=[-0.05,...cuts,1.05];
 return levels.slice(1).map((bottom,i)=>{
  const top=levels[i];
  const curve=(level,reverse)=>{const edge=y+h*level,bend=h*0.06;return reverse?`C ${r(x+w*0.7)} ${r(edge+bend)} ${r(x+w*0.3)} ${r(edge-bend)} ${r(left)} ${r(edge)}`:`C ${r(x+w*0.3)} ${r(edge-bend)} ${r(x+w*0.7)} ${r(edge+bend)} ${r(right)} ${r(edge)}`;};
  return `M ${r(left)} ${r(y+h*top)} ${curve(top,false)} L ${r(right)} ${r(y+h*bottom)} ${curve(bottom,true)} Z`;
 });
}
function longitudinalHalves([x,y,w,h],side,f=[0.65,0.35]){
 const top=y-4,bottom=y+h+4,outer=side==='left'?x-4:x+w+4,inner=side==='left'?x+w+4:x-4;
 const start=x+w*(side==='left'?f[0]:1-f[0]),end=x+w*(side==='left'?f[1]:1-f[1]),c1=y+h*0.36,c2=y+h*0.7;
 return [`M ${r(outer)} ${r(top)} L ${r(start)} ${r(top)} C ${r(start)} ${r(c1)} ${r(end)} ${r(c2)} ${r(end)} ${r(bottom)} L ${r(outer)} ${r(bottom)} Z`,
  `M ${r(start)} ${r(top)} L ${r(inner)} ${r(top)} L ${r(inner)} ${r(bottom)} L ${r(end)} ${r(bottom)} C ${r(end)} ${r(c2)} ${r(start)} ${r(c1)} ${r(start)} ${r(top)} Z`];
}
const landmarks={chest:{left:[255,317,103,118],right:[369,317,104,118]},biceps:{left:[182,406,41,87],right:[505,406,41,87]},deltoids:{left:[195,303,84,93],right:[450,303,84,93]},rearDeltoids:{left:[914,311,67,87],right:[1186,311,67,87]},trapezius:{left:[1003,297,77,176],right:[1087,297,77,176]}};
const rightIndex={front:{abs:[2,0,1,3]},back:{'upper-back':[0,2,1],forearm:[1,0,2,3],hamstring:[2,1,3,0],calves:[0,2,1,3]}};
const NAMES={
 'chest-upper':'Upper chest','chest-lower':'Mid and lower chest','traps-upper':'Upper trapezius','traps-mid':'Middle trapezius','traps-lower':'Lower trapezius',
 lats:'Lats and upper back','lower-back':'Lower back','deltoid-front':'Front deltoid','deltoid-side':'Side deltoid','deltoid-rear':'Rear deltoid',
 'biceps-long':'Biceps long head','biceps-short':'Biceps short head','triceps-long':'Triceps long head','triceps-lateral':'Triceps lateral head','triceps-medial':'Triceps medial head',
 'forearm-flexors':'Forearm flexors','forearm-extensors':'Forearm extensors','abs-upper':'Upper abs','abs-lower':'Lower abs',obliques:'Obliques',
 'quads-rectus':'Rectus femoris','quads-outer':'Outer quad','quads-inner':'Inner quad','hamstrings-lateral':'Outer hamstring','hamstrings-medial':'Inner hamstring',
 'gluteus-maximus':'Gluteus maximus','gluteus-medius':'Gluteus medius','calves-gastroc-lateral':'Calf outer head','calves-gastroc-medial':'Calf inner head','calves-soleus':'Soleus',
 neck:'Neck',head:'Head',hair:'Hair',hands:'Hand',feet:'Foot',knees:'Knee',ankles:'Ankle',tibialis:'Shin',adductors:'Inner thigh'
};
function build(view,list){
 const front=view==='front',regions=[],seen=new Map();
 const add=(head,side,d,clip)=>{
  const base=head+(side?'-'+side:''),n=(seen.get(base)||0)+1;seen.set(base,n);
  regions.push({id:n===1?base:base+'-'+n,head,name:NAMES[head]+(side?', '+side:''),path:d,...(clip?{clip}:{})});
 };
 for(const part of list){
  for(const d of part.common)add(part.slug==='obliques'?'obliques':NAMES[part.slug]?part.slug:'head','',d);
  for(const side of ['left','right'])part[side].forEach((d,sourceIndex)=>{
   const index=side==='right'?(rightIndex[view][part.slug]?.[sourceIndex]??sourceIndex):sourceIndex;
   switch(part.slug){
    case 'chest':{const b=horizontalBands(landmarks.chest[side],[0.32]);add('chest-upper',side,d,b[0]);add('chest-lower',side,d,b[1]);break;}
    case 'biceps':{const [long,short]=longitudinalHalves(landmarks.biceps[side],side);add('biceps-long',side,d,long);add('biceps-short',side,d,short);break;}
    case 'trapezius':if(front)add('traps-upper',side,d);else{const b=horizontalBands(landmarks.trapezius[side],[0.23,0.52]);add('traps-upper',side,d,b[0]);add('traps-mid',side,d,b[1]);add('traps-lower',side,d,b[2]);}break;
    case 'deltoids':if(front){const [lat,ant]=longitudinalHalves(landmarks.deltoids[side],side);add('deltoid-side',side,d,lat);add('deltoid-front',side,d,ant);}else{const [lat,post]=longitudinalHalves(landmarks.rearDeltoids[side],side,[0.25,0.25]);add('deltoid-side',side,d,lat);add('deltoid-rear',side,d,post);}break;
    case 'abs':add(index===3?'abs-lower':'abs-upper',side,d);break;
    case 'triceps':add(front?'triceps-long':['triceps-lateral','triceps-long','triceps-medial'][index]??'triceps-long',side,d);break;
    case 'forearm':add((front?index===0:index!==3)?'forearm-extensors':'forearm-flexors',side,d);break;
    case 'quadriceps':add(['quads-rectus','quads-outer','quads-inner'][index]??'quads-rectus',side,d);break;
    case 'gluteal':add(index===0?'gluteus-medius':'gluteus-maximus',side,d);break;
    case 'hamstring':add(index%2===0?'hamstrings-lateral':'hamstrings-medial',side,d);break;
    case 'calves':if(front)add(index===1?'calves-gastroc-medial':'calves-soleus',side,d);else add(['calves-gastroc-lateral','calves-soleus','calves-gastroc-medial','calves-soleus'][index]??'calves-soleus',side,d);break;
    case 'upper-back':add('lats',side,d);break;
    default:add(NAMES[part.slug]?part.slug:'head',side,d);
   }
  });
 }
 return regions;
}
const data={front:build('front',parts(read('src__anatomy__bodyFront.ts'))),back:build('back',parts(read('src__anatomy__bodyBack.ts')))};
const header=`// Body artwork adapted from lilbuda/muscle-graph (MIT), commit ${sha},
// itself adapted from soroojshehryar/react-muscle-highlighter (MIT). Path coordinates are unchanged.
// Each region is one muscle head; a "clip" is the curved divider muscle-graph uses to split one drawn
// muscle into two heads. Licence and notices: assets/vendor/muscle-graph/
// Generated file: do not edit by hand.
`;
fs.writeFileSync(out,header+'export const ANATOMY_VIEWBOX='+JSON.stringify({front:'0 0 724 1448',back:'724 0 724 1448'})+';\nexport const ANATOMY_OUTLINE='+JSON.stringify({front:outline('maleFrontOutline'),back:outline('maleBackOutline')})+';\nexport const ANATOMY_PATHS='+JSON.stringify(data)+';\n');
for(const v of ['front','back']){console.log(v,data[v].length,'regions;',data[v].filter(x=>x.clip).length,'clipped');console.log(' '+data[v].map(x=>x.id).join(', '));}
console.log('bytes',fs.statSync(out).size);
