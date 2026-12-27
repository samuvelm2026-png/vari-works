// Domestic regular B2B, or standalone domestic road movement of goods.
const money = n => Math.round((Number(n)+Number.EPSILON)*100)/100
const gst = /^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/
function check(value, msg) { if (!value) throw Error(msg) }
export function prepare(i,c,f,mode) {
  const irp = mode !== 'road', road = mode !== 'invoice'
  const no=i.invoice_number, date=i.invoice_date.split('-').reverse().join('/')
  check(c.id===i.company_id && i.direction==='sales' && ['pending','finalized'].includes(i.status),'Choose an active sale for this company.')
  check(/^[A-Za-z1-9][A-Za-z0-9/-]{0,15}$/.test(no),'Portal document numbers must be 1–16 characters. Review this existing number with your accountant. No number was changed.')
  check(i.supply_type!=='export','This export tool supports regular domestic sales only.')
  check(gst.test(c.gstin) && c.gstin.startsWith(c.state_code),'Check the seller GSTIN and state.')
  const buyer=i.party_gstin || 'URP'
  check(!irp || buyer!=='URP','E-invoice requires a registered buyer. Check the GSTIN on the invoice.')
  const state=i.party_state_code || (buyer!=='URP'?buyer.slice(0,2):'')
  check(/^\d{2}$/.test(state) && (buyer==='URP'||(gst.test(buyer)&&buyer.startsWith(state))),'Check the buyer state and GSTIN on the sale.')
  const local=c.state_code===state
  check((local?'intra_state':'inter_state')===i.supply_type,'Supply type does not match these states.')
  for(const key of ['from','to','city','dest']) check(f[key]?.trim().length>=3 && f[key].trim().length<=(['from','to'].includes(key)?100:50),'Enter both addresses and cities (minimum 3 characters).')
  for(const key of ['pin','zip']) check(/^[1-9]\d{5}$/.test(f[key]),'Enter both six-digit PIN codes.')
  const vehicle=f.vehicle?.toUpperCase().replace(/[ -]/g,'')
  if(road) {
    check(/^\d{1,4}$/.test(f.km) && +f.km<=4000,'Enter a distance from 0 to 4000 km.')
    check(/^[A-Z0-9]{4,15}$/.test(vehicle||''),'Check the road vehicle registration.')
    check(!f.trans || /^[0-9A-Z]{15}$/.test(f.trans),'Check the 15-character transporter ID.')
  }
  const items=i.line_items.map((l,k)=>{
    const service=/service/i.test(l.item_type||'') || /^99/.test(l.hsn_sac)
    check(!road || !service,'For transport use a goods-only invoice. Service or mixed bills need separate review.')
    check(/^(?:\d{4}|\d{6}|\d{8})$/.test(l.hsn_sac),'Check HSN or SAC on line '+(k+1))
    const unit=l.unit?.toUpperCase()
    check(service||/^[A-Z]{3}$/.test(unit),'Use a three-letter unit code on line '+(k+1))
    const gross=money(l.quantity*l.rate), base=+l.taxable_value
    check(Math.abs(base*(1+l.gst_rate/100)-l.line_total)<0.021 && +l.quantity>0,'Review tax or quantity on line '+(k+1))
    return {SlNo:String(k+1),PrdDesc:l.description,IsServc:service?'Y':'N',HsnCd:l.hsn_sac,Qty:+l.quantity,Unit:service?'OTH':unit,UnitPrice:+l.rate,TotAmt:gross,Discount:money(gross-base),AssAmt:base,GstRt:+l.gst_rate,IgstAmt:+l.igst_amount,CgstAmt:+l.cgst_amount,SgstAmt:+l.sgst_amount,TotItemVal:+l.line_total}
  })
  check(items.length && money(items.reduce((s,l)=>s+l.TotItemVal,0)+Number(i.round_off))===+i.grand_total,'Line totals do not reconcile with this invoice.')
  const val={AssVal:+i.taxable_value,CgstVal:+i.cgst_amount,SgstVal:+i.sgst_amount,IgstVal:+i.igst_amount,RndOffAmt:+i.round_off,TotInvVal:+i.grand_total}
  const transport={TransMode:'1',Distance:+f.km,VehNo:vehicle,VehType:'R',...(f.trans?{TransId:f.trans}:{})}
  if(irp) return [{Version:'1.1',TranDtls:{TaxSch:'GST',SupTyp:'B2B',RegRev:'N'},DocDtls:{Typ:'INV',No:no,Dt:date},
    SellerDtls:{Gstin:c.gstin,LglNm:c.legal_name,Addr1:f.from,Loc:f.city,Pin:+f.pin,Stcd:c.state_code},
    BuyerDtls:{Gstin:buyer,LglNm:i.party_name,Pos:state,Addr1:f.to,Loc:f.dest,Pin:+f.zip,Stcd:state},
    ItemList:items,ValDtls:val,...(road?{EwbDtls:transport}:{})}]
  return {version:'1.0.0621',billLists:[{
    userGstin:c.gstin,supplyType:'O',subSupplyType:1,subSupplyDesc:'',docType:'INV',docNo:no,docDate:date,transType:1,
    fromGstin:c.gstin,fromTrdName:c.legal_name,fromAddr1:f.from,fromAddr2:'',fromPlace:f.city,fromPincode:+f.pin,fromStateCode:+c.state_code,actualFromStateCode:+c.state_code,
    toGstin:buyer,toTrdName:i.party_name,toAddr1:f.to,toAddr2:'',toPlace:f.dest,toPincode:+f.zip,toStateCode:+state,actualToStateCode:+state,
    totalValue:val.AssVal,cgstValue:val.CgstVal,sgstValue:val.SgstVal,igstValue:val.IgstVal,cessValue:0,TotNonAdvolVal:0,OthValue:val.RndOffAmt,totInvValue:val.TotInvVal,
    transMode:1,transDistance:+f.km,vehicleNo:vehicle,vehicleType:'R',transporterId:f.trans||'',transporterName:'',transDocNo:'',transDocDate:'',mainHsnCode:items.reduce((a,b)=>a.AssAmt>=b.AssAmt?a:b).HsnCd,
    itemList:items.map(l=>({itemNo:+l.SlNo,productName:l.PrdDesc,productDesc:l.PrdDesc,hsnCode:l.HsnCd,quantity:l.Qty,qtyUnit:l.Unit,taxableAmount:l.AssAmt,igstRate:local?0:l.GstRt,cgstRate:local?l.GstRt/2:0,sgstRate:local?l.GstRt/2:0,cessRate:0,cessNonAdvol:0}))
  }]}
}
export function readResult(json) {
  let x=JSON.parse(json)
  if(Array.isArray(x)){check(x.length===1,'Choose a single invoice response.');x=x[0]}
  x=x?.result || x?.Data || x
  if(typeof x==='string') x=JSON.parse(x)
  const qr=x?.SignedQRCode || x?.SignedQrCode
  check(typeof qr==='string' && qr.length>0,'Select an IRP response containing SignedQRCode.')
  check(!['CNL','CANCELLED'].includes(String(x.Status).toUpperCase()),'Cancelled response.')
  return {qr,ewb:String(x.EwbNo||'')}
}
