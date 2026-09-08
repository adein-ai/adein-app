import { execFileSync } from "node:child_process";
const C="supabase_db_scan-v3-supabase";
const PAIRS=[
 {brand:"Minimalist",a:"15ecbcfc-b19e-4178-8890-4c34adeadde2",b:"85aeaae4-a106-4c6e-b75e-1d99bb43e35e"},
 {brand:"Dot & Key", a:"bf87f2c3-09c7-4af0-aef7-9566f7f858ba",b:"b9403dfc-979d-427d-8090-87b6297f38e3"},
 {brand:"CeraVe",    a:"71c2055b-3859-4955-a040-5959c644cb66",b:"bc346931-ce7d-4f34-8117-75d8acab5d6c"},
];
const q=(s)=>JSON.parse(execFileSync("docker",["exec",C,"psql","-U","postgres","-d","postgres","-t","-A","-c",s],{encoding:"utf8",maxBuffer:1<<28}).trim()||"[]");
const ids=PAIRS.flatMap(p=>[p.a,p.b]).map(b=>`'${b}'`).join(",");
const rows=q(`select coalesce(jsonb_agg(t),'[]'::jsonb) from (
 select r.batch_id::text batch, bp.brand_name target, a.brand_mentioned mentioned, a.brand_position pos
 from visibility_analyses a join visibility_raw_answers ra on ra.id=a.raw_answer_id
 join visibility_runs r on r.id=a.run_id join brand_profiles bp on bp.workspace_id=a.workspace_id
 where a.status='ok' and not a.indeterminate and ra.is_branded=false and length(ra.answer_text)>100
 and r.batch_id::text in (${ids})) t;`);

// metric variants
const M={
 "Binary mention (current)": r=> r.mentioned?1:0,
 "Top-10 only":             r=> (r.mentioned && r.pos && r.pos<=10)?1:0,
 "Top-5 only":              r=> (r.mentioned && r.pos && r.pos<=5)?1:0,
 "Top-3 only":              r=> (r.mentioned && r.pos && r.pos<=3)?1:0,
 "Reciprocal rank 1/pos":   r=> (r.mentioned && r.pos)? 1/r.pos : 0,
};
const val=(batch,f)=>{const s=rows.filter(r=>r.batch===batch); return s.length? s.reduce((a,r)=>a+f(r),0)/s.length*100 : null;};

console.log("| Metric | Minimalist swing | Dot & Key swing | CeraVe swing | Mean swing | MN vs DK gap (pooled) |");
console.log("|---|---:|---:|---:|---:|---:|");
for(const [name,f] of Object.entries(M)){
  const sw={}; for(const p of PAIRS){ sw[p.brand]=Math.abs(val(p.a,f)-val(p.b,f)); }
  const mean=Object.values(sw).reduce((a,b)=>a+b,0)/3;
  const mn=(val(PAIRS[0].a,f)+val(PAIRS[0].b,f))/2, dk=(val(PAIRS[1].a,f)+val(PAIRS[1].b,f))/2;
  console.log(`| ${name} | ${sw["Minimalist"].toFixed(1)} | ${sw["Dot & Key"].toFixed(1)} | ${sw["CeraVe"].toFixed(1)} | **${mean.toFixed(1)}** | ${(mn-dk).toFixed(1)} |`);
}
console.log("\nSwing = absolute change between two identical runs. Lower is better.");
console.log("Gap = discrimination between the strong and weak brand. Higher is better.");
