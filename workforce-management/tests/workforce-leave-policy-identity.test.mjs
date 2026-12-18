import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../app.js",import.meta.url),"utf8");
const start=src.indexOf("function wfValidateLeaveBalances(");
const code=src.slice(start,src.indexOf("\n}",start)+2);
const fn=new Function("wfValidWeeklyDate",code+";return wfValidateLeaveBalances;")(()=>true);
const id="aaaaaaaa-0000-0000-0000-000000000001";
const a={policy_id:id,kind:"annual",label:"年假",yearly_basis:"calendar",starts_on:"2026-01-01",ends_before:"2027-01-01",year:2026,granted_hours:8,carryover_hours:0,approved_hours:0,pending_hours:0,remaining_hours:8};
test("leave policy receipt rejects malformed UUIDs and repeated identities",()=>{
 const ok=[a,{...a,kind:"sick",policy_id:id.slice(0,-1)+"2"}];
 assert.doesNotThrow(()=>fn(ok,"2026-12-18"));
 assert.throws(()=>fn([{...a,policy_id:"-".repeat(36)}],"2026-12-18"));
 assert.throws(()=>fn([a,{...a,kind:"sick",policy_id:id.toUpperCase()}],"2026-12-18"));
});
