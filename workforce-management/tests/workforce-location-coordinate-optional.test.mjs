import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';

const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const extract=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const {update,config}=new Function(extract('function wfLocationCoordinateRequirement(','function wfOrgAddressEdit(')+
 extract('function wfBranchGpsConfig(','function showGpsSettings(')+
 'return {update:wfLocationCoordinateRequirement,config:wfBranchGpsConfig};')();

test('location coordinate requirements follow GPS toggle without changing draft values',()=>{
 const hint={};
 const fields={gps_required:{value:'false'},latitude:{value:''},longitude:{value:'121.56'}};
 const form={elements:{namedItem:n=>fields[n]},querySelector:()=>hint};
 update(form);assert.equal(fields.latitude.required,false);assert.equal(fields.longitude.required,false);
 assert.match(hint.textContent,/可不填座標/);
 fields.gps_required.value='true';update(form);
 assert.equal(fields.latitude.required,true);assert.equal(fields.longitude.required,true);
 assert.match(hint.textContent,/需同時填寫/);assert.equal(fields.longitude.value,'121.56');
 fields.gps_required.value='false';update(form);assert.equal(fields.longitude.required,false);
});

test('existing validation permits no coordinates only with GPS off and always rejects a partial pair',()=>{
 const base={gps_required:'false',latitude:'',longitude:'',radius_m:'200'};
 assert.deepEqual(config(base).values,{gps_required:false,latitude:null,longitude:null,radius_m:200});
 assert.equal(config({...base,gps_required:'true'}).error.field,'latitude');
 assert.equal(config({...base,longitude:'121.56'}).error.field,'latitude');
 assert.equal(config({...base,latitude:'25.03'}).error.field,'longitude');
 assert.equal(config({...base,gps_required:'true',longitude:'121.56',latitude:'25.03'}).values.longitude,121.56);
});
