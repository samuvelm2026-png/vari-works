import {prepare,readResult} from '../frontend/src/pages/einvoice/portal.js'
import assert from 'node:assert/strict'
const c={id:'c',legal_name:'Example',gstin:'33ABCDE1234F2Z5',state_code:'33'}
const i={company_id:'c',invoice_number:'INV/26-27/00001',invoice_date:'2026-12-12',direction:'sales',status:'pending',party_name:'Demo',party_state_code:'33',party_gstin:'33ABCDE1234F1Z5',supply_type:'intra_state',cgst_amount:18,sgst_amount:18,igst_amount:0,taxable_value:200,grand_total:236,round_off:0}
i.line_items=[{...i,description:'Pen',unit:'nos',hsn_sac:'9608',quantity:2,rate:100,gst_rate:18,line_total:236}]
const f={from:'Test road',to:'West road',city:'Chennai',dest:'Chennai',pin:'600001',zip:'600002',km:'12',vehicle:'TN01AA1234'}
assert.equal(prepare(i,c,f,'invoice')[0].ValDtls.TotInvVal,236)
assert.equal(prepare(i,c,f,'both')[0].EwbDtls.VehNo,f.vehicle)
assert.equal(prepare(i,c,f,'road').billLists[0].itemList[0].sgstRate,9)
assert.equal(prepare({...i,party_gstin:null},c,f,'road').billLists[0].toGstin,'URP')
for(const change of [{company_id:'x'},{invoice_number:'INV/2026-27/00001'},{status:'draft'},{status:'cancelled'},{direction:'purchase'},{party_gstin:null},{grand_total:245},{supply_type:'export'}])assert.throws(()=>prepare({...i,...change},c,f,'invoice'))
assert.throws(()=>prepare(i,c,{...f,km:'5000'},'road'))
assert.throws(()=>readResult('[]'))
assert.throws(()=>readResult('{"Status":"CNL","SignedQRCode":"invalid"}'))
console.log('15 portal preparation checks passed')
