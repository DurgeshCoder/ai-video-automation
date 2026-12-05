// Local contract simulation derived from Google OAuth and resumable-upload docs.
// Never configured as a production provider. No real keys or media leave Docker.
const http = require("http");
const sessions = new Map();
let starts = 0, chunks = 0, serial = 0;
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://simulation");
  const bytes = await new Promise((resolve,reject)=>{ const chunks=[]; req.on("data",chunk=>chunks.push(Buffer.from(chunk)));req.on("end",()=>resolve(Buffer.concat(chunks)));req.on("error",reject); });
  const reply = (status, body, headers={}) => { res.writeHead(status, {"Content-Type":"application/json",...headers});res.end(body===undefined?"":JSON.stringify(body)); };
  if(url.pathname==="/__stats") return reply(200,{starts,chunks});
  if(url.pathname==="/token" && req.method==="POST") {
    const raw=bytes.toString();
    const form=new URLSearchParams(raw);
    if(form.get("refresh_token")==="revoked") return reply(400,{error:"invalid_grant"});
    if(!["refresh_token","authorization_code"].includes(form.get("grant_type"))) return reply(400,{error:"invalid_request"});
    return reply(200,{access_token:"sim-access",refresh_token:"sim-refresh",scope:"https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly"});
  }
  if(req.headers.authorization!=="Bearer sim-access")return reply(401,{error:"unauthorized"});
  if(url.pathname==="/youtube/v3/channels")return reply(200,{items:[{id:"UCaaaaaaaaaaaaaaaaaaaaaa",snippet:{title:"Simulation channel"}}]});
  if(url.pathname==="/upload/youtube/v3/videos" && req.method==="POST") {
    let metadata;try{metadata=JSON.parse(bytes);}catch{return reply(400,{error:"invalid_json"});}
    if(!metadata.snippet?.title || !metadata.status?.privacyStatus || !req.headers["x-upload-content-length"])return reply(400,{error:"invalid_metadata"});
    starts++;const id=String(++serial);
    sessions.set(id,{total:Number(req.headers["x-upload-content-length"]),offset:0,fail:metadata.snippet.title.includes("Fail transfer"),privacy:metadata.status.privacyStatus});
    return reply(200,undefined,{Location:"https://www.googleapis.com/upload/youtube/v3/videos?upload_id="+id});
  }
  if(url.pathname==="/upload/youtube/v3/videos" && req.method==="PUT") {
    const session=sessions.get(url.searchParams.get("upload_id"));
    if(!session)return reply(404,{error:"expired_session"});
    const range=req.headers["content-range"] || "";
    if(bytes.length) {
      chunks++;
      if(session.fail){session.fail=false;return reply(503,{error:"backendError"});}
      const match=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(range);
      if(!match||Number(match[1])!==session.offset||Number(match[2])+1!==session.offset+bytes.length||Number(match[3])!==session.total)return reply(400,{error:"invalid_range"});
      session.offset+=bytes.length;
    }
    if(session.offset===session.total)return reply(200,{id:"simVideo001",status:{privacyStatus:session.privacy}});
    return reply(308,undefined,session.offset?{Range:"bytes=0-"+(session.offset-1)}:{});
  }
  return reply(501,{error:"not_modeled"});
}).listen(process.env.PORT || 4500);
