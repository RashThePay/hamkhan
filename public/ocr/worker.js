const alphabet=[" ", "\u0627", "\u06cc", "\u0631", "\u062f", "\u0646", "\u0647", "\u0645", "\u0648", "\u0628", "\u062a", "\u06a9", "\u0633", "\u0634", "\u0644", "\u0632", "\u200c", ".", "\u06af", "\u0641", "\u062e", "\u0642", "\u0639", "\u060c", "\u062c", "\u0622", "\u062d", "\u067e", "\u0686", "\u0637", "\u0635", ":", "\u063a", "\u00ab", "\u00bb", "\u0630", "\u0636", "\u0638", "\u061f", "\u062b", "\u0626", "\u0650", "e", "\u064b", "*", "-", "!", ")", "(", "a", "\u061b", "i", "n", "o", "\u0698", "\u06f1", "\u0654", "r", "t", "1", "\u064e", "\"", "s", "\u0640", "\u0623", "l", "2", "\u0651", "\u06f2", ",", "0", "\u064f", "c", "\u06f0", "\u06f3", "d", "3", "h", "\u06f9", "u", "\u0624", "9", "\u06f5", "m", "\u06f4", "5", "4", "\u06f8", "\u0652", "g", "6", "\u06f6", "p", "\u06f7", "8", "7", "y", "f", "S", "A", "\u0621", "P", "C", "b", "/", "M", "v", "w", "T", "k", "B", "D", "R", "I", "\u0629", "\u2013", "E", "_", "[", "]", "L", "N", "H", "F", "G", "W", "J", "\u2022", "O", "\u201d", "\u201c", "\u0625", ";", "K", "x", "z", "\u2026", "V", "U", "\u2014", "'", "=", "Y", "&", "+", "\u064c", "%", "j", "\u2019", "\u2190", "q", "Q", "Z", "\u00b7", "X", "#", "\u00e9", "{", "}", "\u064d", "\u2018", "|", "?", "$", "`", ">", "\u00d7", "@", "\u066c", "\u066a", "\u203a", "\u066b", "\u00fc", "\u2039", "\\", "^", "\u043e", "\u00e8", "<", "\u00f6", "\u00e4"], mirror={'(':')',')':'(','[':']',']':'[','«':'»','»':'«','{':'}','}':'{'};
function logical(s){
 if(!/[آ-ی]/.test(s))return s;
 return [...s].reverse().map(c=>mirror[c]||c).join('').replace(/[A-Za-z0-9۰-۹٠-٩]+(?:[.,:/٫٬-][A-Za-z0-9۰-۹٠-٩]+| [A-Za-z]+)*/g,x=>[...x].reverse().join(''))
}
let session,ort;
onmessage=async({data:m})=>{
 try {
 if(m.model){
 ort=await import('/ocr/lib.mjs');ort.env.wasm.wasmPaths={mjs:new URL('/ocr/glue.mjs',location.href).href};ort.env.wasm.numThreads=1;ort.env.wasm.wasmBinary=m.wasm;
 session=await ort.InferenceSession.create(m.model,{executionProviders:['wasm']});postMessage('ready');return
 }
 const {img,w}=m,W=Math.ceil((w+16)/4)*4,pix=new Float32Array(W*48);
 for(let y=0;y<48;y++)for(let x=0;x<w;x++)pix[y*W+x]=1-img[4*(y*w+x)]/255;
 let {logprobs,lengths}=await session.run({image:new ort.Tensor('float32',pix,[1,1,48,W]),widths:new ort.Tensor('int64',BigInt64Array.of(BigInt(w)),[1])});
 let s='',prev=-1,K=logprobs.dims[2],a=logprobs.data;
 for(let i=0;i<Number(lengths.data[0]);i++){
 let k=0;for(let j=1;j<K;j++)if(a[i*K+j]>a[i*K+k])k=j;
 if(k&&k!==prev)s+=alphabet[k-1];prev=k
 }
 postMessage(logical(s.trim()))
 }catch(e){postMessage({err:String(e)})}
}
