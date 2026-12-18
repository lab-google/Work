import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../app.js",import.meta.url),"utf8"),a=src.indexOf("function wfWebPunchReceipt(");
const check=new Function("wfPunchUuid",src.slice(a,src.indexOf("async function wfPunchBounded",a))+";return wfWebPunchReceipt;")(()=>true);
test("punch confirmation requires an actual date and explicit timezone",()=>{
 const ctx={tenant:"qa",member:"m",actor:"a"},pending={key:"k",kind:"in"};
 const row={id:"id",tenant_id:"qa",member_id:"m",actor_id:"a",idempotency_key:"k",kind:"in",source:"web"};
 for(const punched_at of ["2024-02-29","2024-02-29T00:00:00","2024-02-30T00:00:00Z","2024-02-29T24:00:00Z"])assert.equal(check({...row,punched_at},ctx,pending),false);
 for(const punched_at of ["2024-02-29T00:00:00Z","2024-02-29T08:00:00.000001+08:00"])assert.equal(check({...row,punched_at},ctx,pending),true);
 assert.equal(check({...row,tenant_id:"other",punched_at:"2024-02-29T00:00:00Z"},ctx,pending),false);
});
