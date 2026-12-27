import assert from 'node:assert/strict'
import {paymentRequest as request,canPay,validPayPal} from '../frontend/src/business/paymentLinks.js'
const sale={invoice_number:'INV/26-27/00215 & A',party_name:'Seller & Co',status:'pending',direction:'sales',open:236}
const vendor={...sale,direction:'purchase'}
const company={legal_name:'Test & Sons'}
const brand={upi:'test@bank'}
const pay=(i=sale,vpa='',amount=36)=>request(i,company,brand,vpa,amount,'VW1234')
const p=pay()
assert.deepEqual(Object.fromEntries(new URL(p.upi).searchParams),{am:'36.00',pa:brand.upi,pn:company.legal_name,tn:sale.invoice_number,cu:'INR',tr:'VW1234'})
assert.match(p.google,/package=com\.google\.android\.apps\.nbu\.paisa\.user;end$/)
assert.match(p.phonepe,/package=com\.phonepe\.app;end$/)
assert.ok(p.iosGoogle.startsWith('gpay://upi/pay?'))
assert.equal(pay(vendor),null)
assert.equal(pay(vendor,'supplier@bank').pa,'supplier@bank')
assert.equal(pay(vendor,'supplier@bank').pn,vendor.party_name)
assert.equal(pay(sale,'supplier@bank').pa,brand.upi)
for(const amount of ['0','-1','36.123','236.01','NaN','1e2','1&pa=evil@bank'])assert.equal(pay(sale,'',amount),null)
for(const change of [{status:'cancelled'},{status:'draft'},{open:0},{open:-1},{direction:'invalid'}])assert.equal(canPay({...sale,...change}),false)
assert.equal(pay({...sale,supply_type:'export'}),null)
assert.equal(pay(vendor,'bad@test&am=1'),null)
assert.equal(pay({...sale,open:200},'',200).upi.includes('am=200.00'),true)
assert.ok(validPayPal('https://www.paypal.com/ncp/payment/EXAMPLEONLY'))
for(const x of ['http://paypal.com/ncp/payment/123456','https://paypal.com.other.test/ncp/payment/123456','javascript:alert(1)','https://paypal.com/ncp/payment/123456?url=evil'])assert.equal(validPayPal(x),false)
console.log('Payment URL, recipient, amount and status checks passed')
assert.equal(new URL(request(sale,company,{...brand,mcc:'1234'},'',36).upi).searchParams.get('mc'),'1234')
assert.equal(new URL(request(vendor,company,{...brand,mcc:'1234'},'seller@bank',36).upi).searchParams.has('mc'),false)
