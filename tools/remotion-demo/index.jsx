import React from 'react';
import {AbsoluteFill,Composition,Img,interpolate,registerRoot,staticFile,useCurrentFrame} from 'remotion';
const outputs=[{scale:0.5,width:320,height:180},{scale:1,width:640,height:360},{scale:2,width:1280,height:720}];
const ScaleDemo=()=>{
 const frame=useCurrentFrame();
 const step=Math.min(2,Math.floor(frame/75));
 const output=outputs[step];
 return <AbsoluteFill style={{backgroundColor:'#151719',color:'#f7f5ef',fontFamily:'Arial',padding:48}}>
  <div style={{fontSize:18,color:'#a8a9ac',letterSpacing:2}}>CLIENT-SIDE EXPORT</div>
  <div style={{fontSize:42,marginTop:12}}>One composition. Three resolutions.</div>
  <div style={{position:'absolute',left:48,right:48,top:144,bottom:82,display:'flex',alignItems:'center',justifyContent:'center'}}>
   <Img src={staticFile(`scale-${output.scale}.png`)} style={{width:output.width*0.68,height:output.height*0.68,opacity:interpolate(frame%75,[0,8],[0,1],{extrapolateRight:'clamp'})}}/>
  </div>
  <div style={{position:'absolute',bottom:40,left:48,right:48,display:'flex',justifyContent:'space-between',fontSize:24,fontFamily:'monospace'}}><span>scale: {output.scale}</span><span>{output.width} × {output.height} px</span></div>
 </AbsoluteFill>;
};
registerRoot(()=> <Composition id="ScaleDemo" component={ScaleDemo} width={1080} height={720} fps={30} durationInFrames={225}/>);
