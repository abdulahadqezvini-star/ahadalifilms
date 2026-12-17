// MP4Box.js 2.6.0 (BSD-3-Clause, see ./mp4box/LICENSE).
// Remux original H.264/AAC samples in memory. No transcoding, file copy or server relay.
import {createFile} from './mp4box/mp4box.all.mjs';

const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const ahead = (ranges,t) => {
 for(let i=0;i<ranges.length;i++){
  if(ranges.start(i)<=t+.08 && ranges.end(i)>t)return ranges.end(i)-t;
 }
 return 0;
};
export async function streamOriginal(video,src,signal,position,play){
 const Source=window.ManagedMediaSource||window.MediaSource;
 const source=new Source();
 const objectURL=URL.createObjectURL(source);
 let cursor=0, pending=null, wake=false, ended=false;
 const check=()=>signal.throwIfAborted();
 const buffers=new Map();
 const queue=[];
 const file=createFile(true);
 let info;
 file.onReady=data=>{info=data;};
 file.onError=()=>{throw Error('MP4 index');};
 file.onSegment=(id,sb,data,number)=>{
  queue.push({sb,data});
  file.releaseUsedSamples(id,number);
 };
 signal.addEventListener('abort',()=>{
  file.stop();
  pending?.abort();
  queue.length=0;
  URL.revokeObjectURL(objectURL);
 },{once:true});
 async function read(start,length){
  const controller=new AbortController();
  pending=controller;
  const timeout=setTimeout(()=>controller.abort(),30000);
  try{
   const response=await fetch(src,{signal:controller.signal,referrerPolicy:'no-referrer',
     credentials:'omit',headers:{Range:'bytes='+start+'-'+(start+length-1)}});
   if(response.status!==206||Number(response.headers.get('content-length'))>length){
    controller.abort();throw Error('Range unavailable');
   }
   const bytes=await response.arrayBuffer();
   check();
   if(bytes.byteLength===0||bytes.byteLength>length)throw Error('Invalid range');
   bytes.fileStart=start;
   return bytes;
  }finally{clearTimeout(timeout);pending=null;}
 }
 async function idle(sb){
  while(sb.updating){check();await wait(10);}
  check();
  if(video.error)throw Error('Decoder');
 }
 async function drain(){
  while(queue.length){
   const {sb,data}=queue.shift();
   await idle(sb);
   const cutoff=video.currentTime-1.5;
   if(sb.buffered.length&&cutoff>sb.buffered.start(0)+.5){
    sb.remove(0,cutoff);await idle(sb);
   }
   sb.appendBuffer(data);
  }
 }
 const open=new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('MediaSource unavailable')),12000);
  source.addEventListener('sourceopen',()=>{clearTimeout(timer);resolve();},{once:true});
  signal.addEventListener('abort',()=>{clearTimeout(timer);reject(signal.reason);},{once:true});
 });
 video.disableRemotePlayback=true;
 video.removeAttribute('crossorigin');
 video.src=objectURL;
 play();
 await open;
 check();
 // The first chunk identifies mdat. For non-faststart MP4 the parser
 // requests the index at the end, skipping the entire media payload.
 for(let i=0;i<8&&!info;i++){
  const bytes=await read(cursor,128*1024);
  cursor=file.appendBuffer(bytes);
  if(!Number.isSafeInteger(cursor)||cursor<=bytes.fileStart)throw Error('Index');
 }
 if(!info||info.isFragmented||!info.videoTracks.length)throw Error('Unsupported MP4');
 for(const track of [...info.videoTracks,...info.audioTracks]){
  const mime=track.type+'/mp4; codecs="'+track.codec+'"';
  if(!Source.isTypeSupported(mime))throw Error('Unsupported track');
  const sb=source.addSourceBuffer(mime);
  buffers.set(track.id,sb);
  file.setSegmentOptions(track.id,sb,{nbSamples:12,rapAlignement:false});
 }
 source.duration=info.duration/info.timescale;
 for(const init of file.initializeSegmentation('per-track'))buffers.get(init.id).appendBuffer(init.buffer);
 await Promise.all([...buffers.values()].map(idle));
 file.start();
 cursor=file.seek(0,true).offset;
 const end=Math.max(...[...buffers.keys()].map(id=>{
  const last=file.getTrackById(id).samples.at(-1);
  return last.offset+last.size;
 }));
 video.addEventListener('seeking',()=>{
  if(!ahead(video.buffered,video.currentTime)){wake=true;pending?.abort();}
 },{signal});
 if(position>0&&position<source.duration){video.currentTime=position;wake=true;}
 const rate=8*end/source.duration;
 const target=Math.max(1,Math.min(8,8*40000000/rate));
 while(!signal.aborted){
  if(video.error)throw Error('Media error');
  if(wake){
   wake=false;ended=false;
   queue.length=0;
   await Promise.all([...buffers.values()].map(idle));
   // Start audio and video at the same keyframe.
   const t=file.seek(video.currentTime,true).time;
   cursor=file.seek(t,true).offset;
  }
  if(ended||ahead(video.buffered,video.currentTime)>target||
     (video.paused&&ahead(video.buffered,video.currentTime)>.5)){
   await wait(160);continue;
  }
  if(cursor>=end){
   file.flush();await drain();
   await Promise.all([...buffers.values()].map(idle));
   if(!wake&&source.readyState==='open'){source.endOfStream();ended=true;}
   continue;
  }
  let bytes;
  try{bytes=await read(cursor,Math.min(end-cursor,4*1024*1024));}
  catch(e){if(wake)continue;throw e;}
  if(wake)continue;
  cursor+=bytes.byteLength;
  file.appendBuffer(bytes);
  await drain();
 }
}
