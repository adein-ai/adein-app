import {spawn} from 'node:child_process';
import {localEnv} from '../scan-v3-verification/local-env.mjs';
localEnv();
Object.assign(process.env,{OXYLABS_USERNAME:'',OXYLABS_PASSWORD:'',VISIBILITY_V3_ENABLED:'true',VISIBILITY_V3_WORKSPACES:'',VISIBILITY_V2_ENABLED:'false'});
const action=process.argv[2];
if(!['build','start'].includes(action))throw Error('build or start only');
const child=spawn('npm',['run',action,...(action==='start'?['--','--hostname','127.0.0.1','--port','3011']:[])],{stdio:'inherit',env:process.env});
child.on('exit',code=>process.exit(code??1));
