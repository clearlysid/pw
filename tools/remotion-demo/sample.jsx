import React from 'react';
import {AbsoluteFill} from 'remotion';
export const Sample = () => <AbsoluteFill style={{backgroundColor:'#cad9ff',fontFamily:'Arial',overflow:'hidden'}}>
  <div style={{position:'absolute',width:320,height:320,borderRadius:160,backgroundColor:'#4473f5',left:350,top:100}} />
  <div style={{position:'absolute',width:200,height:200,borderRadius:100,backgroundColor:'#eaf17a',left:430,top:160}} />
  <div style={{position:'absolute',left:38,top:32,fontSize:14,letterSpacing:3}}>REMOTION / WEB RENDERER</div>
  <div style={{position:'absolute',left:38,top:105,fontSize:66,fontWeight:700,lineHeight:1,letterSpacing:-3}}>Same scene.<br/>Any size.</div>
  <div style={{position:'absolute',left:38,bottom:30,fontSize:15}}>640 × 360 composition</div>
</AbsoluteFill>;
