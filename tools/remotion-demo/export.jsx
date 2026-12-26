import {renderStillOnWeb} from '@remotion/web-renderer';
import {Sample} from './sample';
window.exportScales = async () => {
 const results=[];
 for (const scale of [0.5,1,2]) {
  const still=await renderStillOnWeb({composition:{id:'Sample',component:Sample,width:640,height:360,fps:30,durationInFrames:1},frame:0,scale});
  const canvas=await still.canvas();
  const blob=await still.blob({format:'png'});
  const data=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});
  results.push({scale,width:canvas.width,height:canvas.height,data});
 }
 return results;
};
