import assert from 'node:assert/strict'
import {period,previous,within,sumBy,active,checks} from '../frontend/src/business/Analysis.js'
assert.deepEqual(period("Quarter",-1,new Date(2026,1,1)),["2025-10-01","2025-12-31"])
assert.deepEqual(period("Month",0,new Date(2024,1,29)),["2024-02-01","2024-02-29"])
assert.deepEqual(period("Year",-1,new Date(2025,0,1)),["2024-01-01","2024-12-31"])
assert.deepEqual(previous("2026-01-01","2026-01-03"),["2025-12-29","2025-12-31"])
assert.equal(within("2026-01-03","2026-01-01","2026-01-03"),true)
assert.equal(sumBy([.1,.2],n=>n),.3)
assert.equal(active({status:"cancelled"}),false)
assert.equal(active({status:"draft"}),false)
const bill={invoice_date:"2025-04-01",party_gstin:"33ABCDE1234F1Z5",supplier_invoice_number:"rc1",direction:"purchase",taxable_value:100,cgst_amount:9,sgst_amount:9,grand_total:118}
assert.equal(checks([bill]).length,0)
assert.equal(checks([bill,{...bill,invoice_date:"2026-03-31"}]).length,2)
assert.equal(checks([bill,{...bill,invoice_date:"2026-04-01"}]).length,0)
assert.equal(checks([{...bill,grand_total:119}]).length,1)
console.log("12 assertions passed")
