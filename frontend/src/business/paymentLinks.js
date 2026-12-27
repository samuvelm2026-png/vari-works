// Only build payment requests. A link launch or browser callback never posts a settlement.
const vpa = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9][a-zA-Z0-9.-]{1,34}$/
const paypal = /^https:\/\/(?:www\.)?paypal\.com\/ncp\/payment\/[A-Za-z0-9_-]{6,80}$/
export function validPayPal(url) {
  return typeof url==='string' && paypal.test(url)
}
export function canPay(i){
  return !!i && ['sales','purchase'].includes(i.direction) &&
    ['pending','finalized'].includes(i.status) && Number.isFinite(+i.open) && +i.open>0
}
export function paymentRequest(i,company,brand,supplier,amount,ref){
  if (!canPay(i) || i.supply_type==='export') return null
  const buying=i.direction==='purchase'
  const pa=(buying?supplier:brand?.upi)?.trim()
  const pn=buying?i.party_name:company?.legal_name
  if (!pa || !vpa.test(pa) || !pn || !/^\d{1,12}(\.\d{1,2})?$/.test(String(amount))
    || +amount<=0 || +amount>Number(i.open)) return null
  const values={pa,pn,am:Number(amount).toFixed(2),cu:'INR',tn:i.invoice_number}
  if (ref) values.tr=ref
  if (!buying && /^\d{4}$/.test(brand?.mcc)) values.mc=brand.mcc
  const qs=new URLSearchParams(values).toString().replaceAll('+','%20')
  const upi='upi://pay?'+qs
  const intent=pkg=>'intent://pay?'+qs+'#Intent;scheme=upi;package='+pkg+';end'
  return {pa,pn,upi,google:intent('com.google.android.apps.nbu.paisa.user'),
    phonepe:intent('com.phonepe.app'),iosGoogle:'gpay://upi/pay?'+qs}
}
