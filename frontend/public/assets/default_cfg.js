/* 默认示例分镜（4 镜：旧貌标注 / 揭幕 / 数据卡 / 前后对比）
   2026-10-28 工程化：从 index.html 抽出，首页「新建项目」与编辑器共用同一份。 */
window.DEFAULT_CFG = function DEFAULT_CFG(){return {project:{width:720,height:1280,fps:30},global:{accent:"#e8a33d",fontFamily:"sans",personThresholdSec:3,transition:{type:"fade",dur:0.4},audio:null,
 subtitle:{size:34,bold:true,color:"#ffffff",bg:true,bgColor:"#000000",bgOpacity:.55,bottomNorm:.06,in:"slideUp",inDur:.35,out:"fade",outDur:.3}},
 shots:[
  {id:"s1",label:"旧貌",kind:"still_kenburns",dur:4,img:"before.jpg",zoom0:1,zoom1:1.09,panX:.5,panY:.5,narration:"老小区通病：外墙老化、管线外露",person:null,cards:[],
   annotations:[
     {shape:"ellipse",x:.42,y:.52,rx:.19,ry:.075,color:"#ff5a4e",width:6,fill:"#ff5a4e",fillOpacity:.1,label:"外机锈蚀滴水",labelX:.42,labelY:.425,at:.3,in:"fade",inDur:.4,out:"fade",outDur:.3},
     {shape:"arrow",fromX:.78,fromY:.66,toX:.63,toY:.59,color:"#ffd24e",width:6,head:28,label:"管线乱拉",labelX:.63,labelY:.565,at:.9,in:"slideRight",inDur:.4,out:"fade",outDur:.3}]},
  {id:"s2",label:"改造揭幕",kind:"reveal",dur:5,before:"before.jpg",after:"after.jpg",at:1,transDur:2.5,dir:"ltr",narration:"真石漆焕新 + 统一窗线，颜值直接翻倍",
   person:{x:.855,y:.844,r:92,shape:"circle",img:"person.jpg",ringColor:"#e8a33d",ringWidth:5,in:"scale",inDur:.5,out:"fade",outDur:.4},
   cards:[{type:"sell",x:.444,y:.629,width:560,height:210,radius:14,bg:"#0c1014",bgOpacity:.84,accentOverride:"#e8a33d",
     title:"外立面焕新",titleSize:30,titleColor:"#e8a33d",titleBold:true,value:"真石漆焕新",valueSize:50,valueColor:"#ffffff",valueBold:true,
     sub:"质保 15 年 · 统一窗线",subSize:24,subColor:"#c9d1d9",subBold:false,at:1.2,in:"slideLeft",inDur:.55,out:"fade",outDur:.4}]},
  {id:"s3",label:"价值数据",kind:"datacard",dur:3,narration:"业主满意度提升 22 个百分点",person:null,
   cards:[{type:"data",x:.5,y:.429,width:470,height:330,radius:22,bg:"#0c1014",bgOpacity:.9,accentOverride:"#e8a33d",
     title:"业主满意度",titleSize:28,titleColor:"#c9d1d9",titleBold:false,value:"+22%",valueSize:110,valueColor:"#e8a33d",valueBold:true,
     sub:"改造后抽样回访",subSize:24,subColor:"#c9d1d9",subBold:false,at:.3,in:"scale",inDur:.6,out:"fade",outDur:.4}]},
  {id:"s4",label:"前后对比",kind:"compare",dur:5.5,before:"before.jpg",after:"after.jpg",at:.8,transDur:3.5,pos0:.12,pos1:.88,
   labelBefore:"改造前",labelAfter:"改造后",narration:"拖动这条线，改造前后一目了然",person:null,cards:[],annotations:[]}
 ]};};
