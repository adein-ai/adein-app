import assert from 'node:assert/strict';
import {findStaleAnalyses} from '../../lib/visibility/v3/reanalysis';
import {FakeDb,fakeSupabase} from '../../lib/visibility/v3/test-support/fake-supabase';
import {ANALYSIS_VERSION} from '../../lib/visibility/v3/constants';
import {buildCandidateHeadline} from '../../lib/visibility/v3/headline';
import {runVerificationChecks} from '../../lib/visibility/v3/verification-checks';
async function main(){
 const now=new Date('2026-09-09T12:00:00Z'); const db=new FakeDb(()=>now);
 for(let i=0;i<150;i++) {
 const created_at=new Date(now.getTime()-i*1000).toISOString();
 db.rows('visibility_analyses').push({workspace_id:'ws',raw_answer_id:`r${i}`,analysis_version:'old',status:'ok',created_at});
 db.rows('visibility_raw_answers').push({id:`r${i}`,generated_at:created_at});
 if(i<100)db.rows('visibility_analyses').push({workspace_id:'ws',raw_answer_id:`r${i}`,analysis_version:ANALYSIS_VERSION,status:'ok',created_at});
 }
 const stale=await findStaleAnalyses('ws',new Date('2026-08-01'),50,{supabase:fakeSupabase(db)} as any);
 assert.equal(stale.length,0); console.log('CONFIRMED: 50 eligible stale rows remain but findStaleAnalyses returns 0 after first 100 corrected');
 const row=(mentioned:boolean,status:string)=>({raw:{status:'ok',engine:'chatgpt',collection_method:'api',is_branded:false,answer_text:'Acme',generated_at:now.toISOString()},analysis:{status:'ok',indeterminate:false,brand_mentioned:mentioned,brand_position:mentioned?1:null,analysis_version:ANALYSIS_VERSION,mention_spans:mentioned?[{evidence:'Acme'}]:[]},run:{kind:'scheduled',status,batch_id:status}});
 const common={workspaceId:'ws',periodStart:new Date('2026-08-01'),periodEnd:now,batchKey:'completed',batchComplete:true,observedAt:now};
 const before=buildCandidateHeadline({...common,rows:[row(false,'completed')] as any});
 const after=buildCandidateHeadline({...common,rows:[row(false,'completed'),row(true,'running')] as any});
 assert.equal(before.candidate?.visibility,0);assert.equal(after.candidate?.visibility,50);
 console.log('CONFIRMED: running scheduled answer moves completed-batch candidate from 0% to 50%');
 const outcome=runVerificationChecks({rows:[row(true,'completed')] as any,batchRunsTotal:1,batchRunsCompleted:1,previousAnalysedAnswers:100,candidateAnalysedAnswers:100});
 assert.equal(outcome.failed.length,0); console.log('CONFIRMED: all five verification checks pass with one stored answer for candidate claiming 100 answers');
}
main();
