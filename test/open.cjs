// Citrus in a browser with a made-up Google (world.cjs), a fixed clock and a chosen screen. Used by box-ui.cjs; handy for screenshots.
const http=require('http'),fs=require('fs'),path=require('path');const {chromium,devices}=require('playwright');const world=require('./world.cjs');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
module.exports=async function open({root=path.join(__dirname,'..','docs'),at,rich,width=412,height=900,touch=true,ui,ls={},url='/',signed=true,tail}={}){
 const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');let p=path.join(root,decodeURIComponent(u.pathname));if(u.pathname.endsWith('/'))p+='index.html';if(!fs.existsSync(p)){r.writeHead(404);return r.end()}r.writeHead(200,{'Content-Type':T[path.extname(p)]||'application/octet-stream','Cache-Control':'no-cache'});fs.createReadStream(p).pipe(r)});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${server.address().port}`,now=at?new Date(at):new Date(),w=world({now,rich,tail}),browser=await chromium.launch();
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch&&width<800,deviceScaleFactor:width<800?2:1,timezoneId:'Asia/Riyadh',locale:'en-GB'});
 await ctx.route(/googleapis\.com\/(drive|upload|calendar|oauth2)/,w.google);await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));await ctx.route(/citrusgrove\.dev|accounts\.google\.com/,r=>r.abort());
 await ctx.clock.install({time:now});
 await ctx.addInitScript(([ls,ui,signed])=>{if(signed&&!localStorage.getItem('citrus.token'))localStorage.setItem('citrus.token',JSON.stringify({access_token:'fake',exp:Date.now()+36e5}));if(ui&&!localStorage.getItem('citrus.ui'))localStorage.setItem('citrus.ui',JSON.stringify({ui,size:'normal',motion:true}));for(const[k,v]of Object.entries(ls))if(localStorage.getItem(k)==null)localStorage.setItem(k,v)},[ls,ui,signed]);
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e.stack||e)));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|ERR_FAILED/.test(m.text()))errors.push(m.text())});
 await page.goto(base+url);if(signed)await page.waitForFunction(()=>window.__citrus&&!window.__citrus.rt.syncing&&window.__citrus.rt.lastSync,null,{timeout:8000}).catch(e=>{throw new Error("not started: "+errors.join(" | ").slice(0,600))});await page.waitForTimeout(400);
 const sync=async()=>{await page.evaluate(()=>{document.dispatchEvent(new Event('citrus:sync'))});await page.waitForTimeout(150);await page.waitForFunction(()=>!window.__citrus.rt.syncing,null,{timeout:20000});await page.waitForTimeout(100)};
 return{page,ctx,w,errors,base,sync,close:async()=>{await browser.close();server.close()}};
};
