import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
// Credentials remain in process memory. Never print status output or persist it to reports.
export function localEnv({vendors=false}={}) {
  const status=parseEnv(execFileSync('supabase',['status','--workdir','/tmp/scan-v3-supabase','-o','env'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
  if (!status.API_URL?.startsWith('http://127.0.0.1:')) throw new Error('Local-only database required');
  const vendor=vendors?parseEnv(readFileSync('.env.local','utf8')):{};
  const selected=Object.fromEntries(['OPENAI_API_KEY','ANTHROPIC_API_KEY','GEMINI_API_KEY','PERPLEXITY_API_KEY','BRIGHT_DATA_API_TOKEN'].map(k=>[k,vendor[k]??'']));
  Object.assign(process.env,selected,{
    SUPABASE_URL:status.API_URL,NEXT_PUBLIC_SUPABASE_URL:status.API_URL,
    SUPABASE_SERVICE_ROLE_KEY:status.SERVICE_ROLE_KEY,NEXT_PUBLIC_SUPABASE_ANON_KEY:status.ANON_KEY,
    NEXT_PUBLIC_APP_URL:'http://localhost:3001',VISIBILITY_V3_ENABLED:'true',
    VISIBILITY_MONTHLY_SPEND_GUARD_USD:'10',VISIBILITY_OPERATOR_USER_IDS:'',ALERT_WEBHOOK_URL:'',
  });
  return status;
}
