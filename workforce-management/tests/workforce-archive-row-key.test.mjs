import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const raw=readFileSync(new URL("../app.js",import.meta.url),"utf8");
const start=raw.indexOf("function wfArchiveRowKey(");
const key=new Function(raw.slice(start,raw.indexOf("async function wfArchivePages(",start))+";return wfArchiveRowKey;")();
test("archive row identifiers must be nonempty, unambiguous strings",()=>{
 for(const id of [null,23,{}," ","a:b"," a","a "])assert.equal(key("wm_members",{id}),null);
 assert.equal(key("wm_members",null),null);
 assert.equal(key("wm_members",{id:"real-id"}),"real-id");
 assert.equal(key("wm_availability_policies",{tenant_id:"good"}),"good");
 assert.equal(key("wm_branch_qr_settings",{branch_id:0}),null);
 assert.equal(key("wm_qr_uses",{challenge_id:"a:b",member_id:"c"}),null);
 assert.equal(key("wm_qr_uses",{challenge_id:"a",member_id:"b"}),"a:b");
});
