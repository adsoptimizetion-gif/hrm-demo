import test from "node:test";
import assert from "node:assert/strict";
import {selectShift,reviewAttendance,csvCell,csvLine} from "../src/lib/attendance-exceptions.ts";

const date="2027-01-04";
const normal={starts_at:"08:30",ends_at:"17:30",ends_next_day:false,late_grace_minutes:5,is_day_off:false};
const instant=(time,d=date)=>Date.parse(d+"T"+time+":00+07:00");
const stamp=(time,d=date)=>new Date(instant(time,d)).toISOString();
const punch=(entry,exit,status="present",location_status=null)=>({check_in_at:entry,check_out_at:exit,status,location_status});
function review(overrides={}) {
  return reviewAttendance({date,now:instant("18:00"),shift:normal,punch:null,leave:null,offsitePending:false,historyUnconfirmed:false,...overrides});
}
test("within five minute grace, complete",()=>assert.deepEqual(review({punch:punch(stamp("08:35"),stamp("17:30"))}),{flags:[],state:"complete"}));
test("late and early flags may overlap",()=>assert.deepEqual(review({punch:punch(stamp("08:36"),stamp("17:29"))}).flags,["late","early"]));
test("missing punch only after scheduled grace/end",()=>{
  assert.equal(review({now:instant("08:32")}).state,"waiting");
  assert.deepEqual(review().flags,["no_punch"]);
  assert.equal(review({now:instant("12:00"),punch:punch(stamp("08:30"),null)}).state,"working");
  assert.deepEqual(review({punch:punch(stamp("08:30"),null)}).flags,["missing_out"]);
  assert.deepEqual(review({punch:punch(null,stamp("17:30"))}).flags,["missing_in"]);
});
test("overnight shift should not flag missing out on start day",()=>{
  const shift={...normal,starts_at:"20:00",ends_at:"05:00",ends_next_day:true};
  assert.equal(review({shift,now:instant("23:55"),punch:punch(stamp("20:00"),null)}).state,"working");
  assert.deepEqual(review({shift,now:instant("05:01","2027-01-05"),punch:punch(stamp("20:00"),null)}).flags,["missing_out"]);
  assert.deepEqual(review({shift,now:instant("05:01","2027-01-05"),punch:punch(stamp("20:00"),stamp("05:00","2027-01-05"))}).flags,[]);
});
test("approved and pending requests don't turn into absence",()=>{
  assert.equal(review({leave:"approved"}).state,"approved_leave");
  assert.deepEqual(review({leave:"pending"}).flags,["pending_leave"]);
  assert.deepEqual(review({offsitePending:true}).flags,["pending_offsite"]);
  assert.deepEqual(review({punch:punch(null,null,"present","out_of_range_pending")}).flags,["pending_offsite"]);
});
test("unknown schedule, history and day off are not absent",()=>{
  assert.deepEqual(review({shift:null}).flags,["unknown_shift"]);
  assert.deepEqual(review({historyUnconfirmed:true}).flags,["history_unconfirmed"]);
  assert.equal(review({shift:{...normal,is_day_off:true}}).state,"day_off");
  assert.deepEqual(review({shift:{...normal,is_day_off:true},punch:punch(stamp("08:30"),null)}).flags,["day_off_punch"]);
});
test("explicit daily override, holiday, weekly specific rule priority",()=>{
  const weekly=[{...normal,branch_id:1,user_id:null,weekdays:[1,2,3],effective_from:"2027-01-02"},{...normal,starts_at:"09:00",branch_id:1,user_id:7,weekdays:[1],effective_from:"2026-12-01"}];
  assert.equal(selectShift(date,7,1,undefined,weekly,false).starts_at,"09:00");
  assert.equal(selectShift(date,7,1,undefined,weekly,true).is_day_off,true);
  assert.equal(selectShift(date,7,1,normal,weekly,true).is_day_off,false);
  assert.equal(selectShift(date,7,2,undefined,weekly,false),null);
});
test("recorded absence is distinguished, contradictory actual data flagged",()=>{
  assert.deepEqual(review({punch:punch(null,null,"absent")}).flags,["recorded_absent"]);
  assert.deepEqual(review({leave:"approved",punch:punch(stamp("08:30"),stamp("17:30"))}).flags,["conflict"]);
});
test("CSV quoting, formula defense, Thai",()=>{
  assert.equal(csvCell('=HYPERLINK("x")'),'"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell("  +1"),'"\'  +1"');
  assert.equal(csvLine(["ชื่อ","a,b",'a"b']),'"ชื่อ","a,b","a""b"');
});
