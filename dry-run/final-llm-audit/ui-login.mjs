// Local-only test launcher. Credentials exist only in memory and are passed through the real
// application login endpoint. No production account, authentication code or route is changed.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {localEnv} from '../scan-v3-verification/local-env.mjs';
import {createClient} from '@supabase/supabase-js';
const cfg=localEnv();
const state=JSON.parse(readFileSync('dry-run/scan-v3-verification/live-state.json','utf8'));
const admin=createClient(cfg.API_URL,cfg.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const accounts=new Map();
for(const b of state.brands){
 const password=randomBytes(32).toString('hex');
 const {error}=await admin.auth.admin.updateUserById(b.userId,{password});if(error)throw new Error('Local test account setup failed');
 accounts.set(b.market,{email:b.email,password});
}
const nonce=randomBytes(24).toString('hex');
createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.headers.host!=='localhost:3012'||!['none','same-origin',undefined].includes(req.headers['sec-fetch-site'])){res.writeHead(403).end();return;}
 if(req.method==='GET'&&req.url==='/'){
  res.setHeader('Content-Type','text/html');res.end(`<h1>Local scan verification</h1><p>Sign in to a disposable local test account using the app's login endpoint.</p><form method="post" action="/${nonce}/IN"><button>Open Dot &amp; Key — India</button></form><form method="post" action="/${nonce}/US"><button>Open CeraVe — US</button></form>`);return;
 }
 const market=req.url?.split('/')[2];
 if(req.method!=='POST'||req.url!==`/${nonce}/${market}`||!accounts.has(market)){res.writeHead(404).end();return;}
 const login=await fetch('http://127.0.0.1:3011/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(accounts.get(market))});
 if(!login.ok){res.writeHead(502).end(`Application login failed (${login.status})`);return;}
 res.setHeader('Set-Cookie',login.headers.getSetCookie());res.writeHead(303,{Location:'http://localhost:3011/app'}).end();
}).listen(3012,'127.0.0.1',()=>console.log('Local test login launcher ready on localhost:3012; credentials are not logged.'));
