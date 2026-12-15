// Original editable starter designs, using bundled fonts only.
const base={format:'opensign3d',version:1,target:'printer',font:'lib:Anton-Regular.ttf',height:100,depth:35,wall:2.4,baseT:3,faceT:2,tolerance:.3,spacing:5,ledIntensity:.7,targetWidth:null,colors:{shell:'#252b36',base:'#252b36',face:'#faf5e8'},ledColor:'#ffdfad',sheet:{w:600,h:400,gap:6},letterEdits:[]};
export const TEMPLATES=[
 {id:'channel',title:'Illuminated channel',category:'3D printing',description:'Bold storefront letters with a warm diffuser.',text:'OPEN',font:'lib:Anton-Regular.ttf',colors:{shell:'#242b36',base:'#242b36',face:'#fff0ce'},height:120,depth:45,visual:'glow'},
 {id:'studio',title:'Modern studio',category:'3D printing',description:'Geometric, clean lettering for a home or workspace.',text:'STUDIO',font:'lib:Poppins-Bold.ttf',colors:{shell:'#21364e',base:'#21364e',face:'#d9f5fc'},height:80,depth:25,visual:'modern'},
 {id:'retro',title:'Retro display',category:'3D printing',description:'Playful two-line layout with a warm palette.',text:'GOOD\nVIBES',font:'lib:Bungee-Regular.ttf',colors:{shell:'#944331',base:'#64332b',face:'#ffce83'},height:65,depth:22,textLayout:{align:'center',lineHeight:130},visual:'retro'},
 {id:'luxury',title:'Elegant boutique',category:'3D printing',description:'High-contrast serif lettering; inspect narrow strokes.',text:'ATELIER',font:'lib:DMSerifDisplay-Regular.ttf',colors:{shell:'#3b3029',base:'#3b3029',face:'#d7b66d'},height:80,depth:20,visual:'luxury'},
 {id:'maker',title:'Workshop sign',category:'Hybrid',description:'Printed channels and flat cut-face outlines.',text:'MAKER',font:'lib:BlackOpsOne-Regular.ttf',colors:{shell:'#30383e',base:'#30383e',face:'#f2a93b'},height:95,depth:30,target:'hybrid',visual:'maker'},
 {id:'cut',title:'Flat cut lettering',category:'Laser / CNC',description:'Simple bold outlines for sheet cutting.',text:'WELCOME',font:'lib:BebasNeue-Regular.ttf',colors:{shell:'#35403d',base:'#35403d',face:'#a6cbb3'},height:75,depth:15,target:'laser',visual:'cut'}
];
export function templateProject(id){
 const t=TEMPLATES.find(x=>x.id===id);if(!t)throw Error('Unknown starter template.');
 const {title,category,description,visual,id:ignored,...settings}=t;
 return JSON.parse(JSON.stringify({...base,...settings}));
}
