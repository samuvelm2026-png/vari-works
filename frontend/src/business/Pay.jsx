import { plainAmount } from "./amount";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { money } from "./shared";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { canPay, paymentRequest, validPayPal } from "./paymentLinks";
import "./pay.css";

function ExportPayment({invoice:i,book}) {
  const url=i.billing?.paypal_url
  const [link,setLink]=useState(url||"")
  const [message,setMessage]=useState("")
  const save = value => {
    if(value && !validPayPal(value)) {
      setMessage("Use the original https://www.paypal.com/ncp/payment/… link without tracking parameters.")
      return
    }
    setMessage("")
    book.run(()=>api.post("/business/paypal/"+i.id,{url:value,balance:i.open}),()=>{
      setLink(value)
      setMessage(value?"Link saved. Check the amount at PayPal.":"Link removed from VariWorks.")
    })
  }
  return <div className="space-y-3">
    <p>International payments only. Verify the business name, amount and currency on PayPal. PayPal fees and exchange rates may apply.</p>
    {validPayPal(url) ? <a className="btn-primary" href={url} target="_blank" rel="noopener noreferrer">Continue to PayPal ↗</a>
      : <p>{book?"The owner can attach a payment link for this invoice.":"Ask the business for its international payment instructions."}</p>}
    {book?.owner && <>
      <p><a className="underline" href="https://www.paypal.com/in/business/accept-payments/payment-links" target="_blank" rel="noreferrer">Create a PayPal payment link ↗</a> for this balance. Confirm the receiving account before sharing.</p>
      <label>PayPal hosted payment link<input className="input" value={link} onChange={e=>setLink(e.target.value.trim())} placeholder="https://www.paypal.com/ncp/payment/…"/></label>
      <div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" disabled={book.busy||!link} onClick={()=>save(link)}>Save link</button>
      {url&&<button type="button" className="btn-secondary" disabled={book.busy} onClick={()=>save("")}>Remove link</button>}</div>
      <p>After any balance change, VariWorks removes this link. Disable old links in PayPal separately.</p>
      <p role="status">{message}</p>
    </>}
  </div>
}

export default function Pay(props) {
  const i=props.invoice
  if(!canPay(i)) return null
  return <Options key={i.id+":"+i.open+":"+props.brand?.upi+":"+i.billing?.paypal_url} {...props}/>
}

function Options({invoice:i,company,brand,staff=false,book,onAmount,payAmount}) {
  const buying=i.direction==="purchase"
  const [supplier,setSupplier]=useState("")
  const [verified,verify]=useState(false)
  const [typed,setAmount]=useState(plainAmount(i.open))
  const amount=payAmount??typed
  const [msg,say]=useState("")
  const [ref]=useState(()=> "VW"+Array.from(crypto.getRandomValues(new Uint8Array(10)),v=>v.toString(16).padStart(2,"0")).join(""))
  const request=paymentRequest(i,company,brand,supplier,amount,ref)
  const android=/Android/i.test(navigator.userAgent)
  const ios=/iPhone|iPod|iPad/i.test(navigator.userAgent)
  const openDirect=!staff||new URLSearchParams(window.location.search).has("record")
  useEffect(()=>{
    if(openDirect) document.getElementById('pay-'+i.id)?.scrollIntoView({block:'start'})
  },[staff,openDirect,i.id])
  async function copy(text){
    try {await navigator.clipboard.writeText(text); say("Copied. Verify the amount and recipient before sharing.")}
    catch {say("Clipboard unavailable. Copy the UPI ID shown above or scan the QR.")}
  }
  const launch=()=>say("If the app did not open, try another UPI app or scan the QR. Check transaction history before retrying.")
  const action=buying?"Pay supplier":staff?"Collect payment":"Pay now"
  return <details className="vw-pay print:hidden" id={'pay-'+i.id} open={openDirect}>
    <summary>{action} · {money(i.open)}</summary>
    <div className="vw-pay-body">
    {i.supply_type==="export" && buying ? <p>Confirm international payment instructions with the supplier. Record the transfer separately after confirmation.</p> : i.supply_type==="export"? <ExportPayment invoice={i} book={book}/> :
    !buying && !brand?.upi ? (book?.owner ?
      <Link className="btn-secondary" to="/branding">Set up business UPI in Invoice design →</Link> :
      <p>{staff?"Ask the owner to configure a UPI ID in Invoice design.":"Contact the business for payment instructions."}</p>) :
    <>
      <div className="vw-pay-fields">
      {buying&&<label>UPI ID of {i.party_name}<input className="input" autoComplete="off" placeholder="supplier@bank" value={supplier} onChange={e=>{setSupplier(e.target.value.trim());verify(false);say("")}}/></label>}
      <label>Amount in INR<input className="input" inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value);onAmount?.(e.target.value);say("")}}/></label>
      </div>
      {buying&&<label><input type="checkbox" checked={verified} onChange={e=>verify(e.target.checked)}/> I confirmed this UPI ID directly with the supplier.</label>}
      {!request?<p role="alert">{!/^\d{1,12}(\.\d{1,2})?$/.test(amount)||+amount<=0||+amount>+i.open?"Enter a positive amount up to the outstanding balance, with at most two decimals.":"Check the recipient name and UPI ID."}</p>:
      (!buying||verified)&&<div className="vw-pay-choices">
        <QRCodeSVG value={request.upi} size={166} marginSize={4} title="Scan with a UPI app"/>
        <div className="space-y-2 min-w-0">
          <strong>{request.pn} · {money(amount)}</strong><p>{request.pa}</p>
          <p>{staff&&!buying?"Show this QR to the customer or share the link. Open an app only on the payer’s device.":"Check the payee and amount in your app before you approve."}</p>
          <div className="vw-pay-actions">
          {android&&<><a onClick={launch} href={request.google}>Google Pay</a><a onClick={launch} href={request.phonepe}>PhonePe</a></>}
          {ios&&<a onClick={launch} href={request.iosGoogle}>Google Pay</a>}
          {(android||ios)&&<a href={request.upi} onClick={launch}>Open UPI app</a>}
          <button type="button" onClick={()=>copy(request.upi)}>Copy UPI link</button>
          <button type="button" onClick={()=>copy(request.pa)}>Copy UPI ID</button>
          {navigator.share&&<button type="button" onClick={()=>navigator.share({text:request.upi}).catch(e=>{if(e.name!=="AbortError")say("Use Copy UPI link instead.")})}>Share</button>}
          </div>
          <p>Scan with Google Pay, PhonePe, BHIM, Paytm or another UPI app. App availability depends on your device.</p>
          <p role="status">{msg}</p>
        </div>
      </div>}
    </>}
    <p className="text-xs text-slate-600">Pay once. Opening an app does not confirm payment. {staff?"Verify the transaction before recording it below.":"The business updates this balance after confirming receipt."}</p>
    </div>
  </details>
}
