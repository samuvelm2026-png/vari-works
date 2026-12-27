import React from "react";
import {renderToStaticMarkup} from 'react-dom/server';
import Pay from './src/business/Pay';
import {balances} from './src/business/shared';
import assert from 'node:assert/strict'
global.window={location:{search:""}}
const invoice={id:'abc',invoice_number:'TEST',status:'pending',open:236,grand_total:236,billing:{},direction:'sales',party_name:"Client"}
const render=(i,agent='Android',staff=false)=>{
 Object.defineProperty(global,'navigator',{value:{userAgent:agent},configurable:true})
 return renderToStaticMarkup(<Pay invoice={i} staff={staff} company={{legal_name:"Test owner"}} brand={{upi:'test@bank'}}/>)
}
assert.match(render(invoice),/package=com.phonepe.app/)
assert.match(render(invoice),/package=com.google.android.apps.nbu.paisa.user/)
assert.match(render(invoice,'iPhone'),/gpay:\/\/upi\/pay/)
assert.match(render(invoice,'Linux'),/<svg/)
assert.doesNotMatch(render(invoice,'Linux'),/intent:/)
assert.doesNotMatch(render({...invoice,direction:'purchase'},'Android',true),/test@bank/)
assert.equal(render({...invoice,status:'cancelled'}),'')
const [partial]=balances([invoice],[{invoice_id:'abc',kind:'Payment',amount:36}])
assert.match(render(partial),/am=200.00/)
const [paid]=balances([invoice],[{invoice_id:'abc',kind:'Payment',amount:236}])
assert.equal(render(paid),'')
const pp={...invoice,billing:{paypal_url:"https://www.paypal.com/ncp/payment/EXAMPLEONLY"}}
assert.doesNotMatch(render(pp),/Continue to PayPal/)
assert.match(render({...pp,supply_type:'export'}),/Continue to PayPal/)
console.log("11 component render checks passed")
