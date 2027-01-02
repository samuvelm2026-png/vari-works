import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Mail, KeyRound, ShieldCheck, CircleCheck, Eye, EyeOff } from 'lucide-react'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import logo from '../../assets/logo.png'
import './recovery.css'

function Secret({label, value, onChange, focus}) {
  const [visible, toggle] = useState(false)
  return <label>{label}
    <span className="vr-field">
      <input required autoFocus={focus} type={visible ? 'text' : 'password'} autoComplete="new-password"
        value={value} onChange={e=>onChange(e.target.value)} minLength={8} maxLength={72}/>
      <button type="button" aria-label={(visible?'Hide ':'Show ')+label} onClick={()=>toggle(!visible)}>
        {visible ? <EyeOff/> : <Eye/>}
      </button>
    </span>
  </label>
}

export default function Recovery(){
  const location = useLocation()
  const {logout} = useAuth()
  const [email, address] = useState(location.state?.email || '')
  const [code, digits] = useState('')
  const [password, update] = useState('')
  const [confirm, repeat] = useState('')
  const [token, grant] = useState('')
  const [step, go] = useState(0)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [seconds, countdown] = useState(0)
  const [resent, notify] = useState(false)
  useEffect(()=>{
    if (!seconds) return
    const id=setTimeout(()=>countdown(seconds-1),1000)
    return ()=>clearTimeout(id)
  },[seconds])
  function restart(){
    go(0); grant(''); update(''); repeat(''); digits(''); warn(''); notify(false)
  }
  async function submit(event, resend=false){
    event.preventDefault()
    if(busy || (resend && seconds)) return
    wait(true); warn(''); notify(false)
    const post=(path,data)=>api.post('/auth/'+path,data,{useCompany:false})
    try {
      if(!step || resend){
        await post('forgot-password',{email:email.trim()})
        address(email.trim()); digits(''); countdown(60); notify(resend); go(1)
      } else if(step===1){
        const result=await post('verify-reset-code',{email,code})
        grant(result.token); digits(''); go(2)
      } else if(step===2){
        if(password!==confirm) return warn('Passwords do not match. Please check both fields.')
        if([...password].length<8 || new TextEncoder().encode(password).length>72)
          return warn('Use at least 8 characters and at most 72 bytes.')
        await post('reset-password',{token,password})
        grant(''); update(''); repeat(''); logout(); go(3)
      }
    } catch(e){
      warn(e.status===422 ? 'Check the information entered and try again.' :
        step===2 && e.status===400 ? 'Your reset session has expired. Start again to request a new code.' :
        e.status ? e.message : 'Unable to connect. Please try again.')
    } finally { wait(false) }
  }
  const Icon=[Mail,KeyRound,ShieldCheck,CircleCheck][step]
  return <div className="vr-page">
    <header><Link to="/login"><img src={logo} alt=""/>VariWorks</Link>
      <Link to="/signin"><ArrowLeft/> Back to sign in</Link></header>
    <main>
      <form onSubmit={submit} aria-busy={busy}>
        <div className="vr-steps" aria-label={'Step '+Math.min(step+1,3)+' of 3'}>
          {['Email','Verify','Reset'].map((s,i)=><span key={s} className={i<=step?'lit':''}>{s}</span>)}
        </div>
        <div className="vr-icon"><Icon/></div>
        <h1 aria-live="polite">{['Forgot password?', 'Check your email', 'Set a new password', 'Password updated'][step]}</h1>
        <p>{[
          'Enter your registered email address to receive a six-digit verification code.',
          <>If an active account exists for <strong>{email}</strong>, check your inbox for a code. It expires in 10 minutes.</>,
          'Use at least 8 characters. Choose a password you don’t use on other sites.',
          'Your password has been changed. Sign in with your new password to continue.'
        ][step]}</p>
        {step===0 && <label>Email address<span className="vr-field"><Mail/>
          <input autoFocus autoComplete="email" type="email" required placeholder="you@company.com" value={email} onChange={e=>address(e.target.value)}/>
        </span></label>}
        {step===1 && <label>Verification code
          <input className="vr-code" autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" placeholder="------"
            value={code} onChange={e=>digits(e.target.value.replace(/\D/g,'').slice(0,6))}/>
        </label>}
        {step===2 && <>
          <Secret label="New password" value={password} onChange={update} focus/>
          <Secret label="Confirm password" value={confirm} onChange={repeat}/>
        </>}
        {resent && <small role="status">New code requested. Use the latest email.</small>}
        {error && <small role="alert">{error}</small>}
        {step<3 ? <button className="vr-next" disabled={busy} type="submit">
          {busy?'Please wait…':['Send code','Verify code','Reset password'][step]} <ArrowRight/>
        </button> : <Link to="/signin" className="vr-next">Sign in <ArrowRight/></Link>}
        {step===1 && <aside><button type="button" disabled={busy} onClick={restart}>Change email</button>
          <button type="button" disabled={busy||seconds>0} onClick={e=>submit(e,true)}>{seconds?'Resend in '+seconds+'s':'Resend code'}</button></aside>}
        {step===2 && <aside><button type="button" disabled={busy} onClick={restart}>Start again</button></aside>}
      </form>
    </main>
  </div>
}
