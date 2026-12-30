import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { compressBankReceipt, uploadKey } from '../payments/mobankingApi';
import './auction.css';
export const ROOT = '/api/v2/auctions';
export const money = n => `EC$${(Number(n || 0) / 100).toFixed(2)}`;
export const coins = n => (Number(n || 0) / 100).toFixed(2);
export const methodName = m => ({
  NBD: 'MoBanking',
  COD: 'Cash on delivery',
  EXTERNAL: 'Arrange payment separately',
  SIMULATED:'Practice payment (no funds)'
})[m] || m;
export const date = v => v ? new Date(v).toLocaleString('en-DM', {
  timeZone: 'America/Dominica'
}) : '—';
export async function request(path, body, method = body ? 'POST' : 'GET', signal) {
  const r = await fetch(ROOT + path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    headers: body ? {
      'Content-Type': 'application/json'
    } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(data.message || `Auction request failed (${r.status}).`);
  return data;
}
export function useData(path, interval = 0) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const current = useRef({
    sequence: 0
  });
  const refresh = useCallback(async () => {
    if (!path) return;
    const index = ++current.current.sequence;
    try {
      const d = await request(path);
      if (index === current.current.sequence) {
        setData(d);
        setError('');
      }
      return d;
    } catch (e) {
      if (index === current.current.sequence) setError(e.message);
    } finally {
      if (index === current.current.sequence) setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    setLoading(true);
    setData(null);
    refresh();
    const tracker = current.current,
      timer = interval ? setInterval(refresh, interval) : null;
    return () => {
      tracker.sequence++;
      if (timer) clearInterval(timer);
    };
  }, [refresh, interval]);
  return {
    data,
    error,
    loading,
    refresh
  };
}
export function useAction(refresh) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    lock = useRef(false);
  const act = async (path, body, method) => {
    if (lock.current) return null;
    lock.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await request(path, body, method);
      setMessage('Saved successfully.');
      await refresh?.();
      return result;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return {
    act,
    busy,
    error,
    message
  };
}
export function Feedback({
  error,
  message
}) {
  return <>{error && <div className="auc-error" role="alert">{error}</div>}{message && <div className="auc-success" role="status">{message}</div>}</>;
}
export function Field({
  label,
  children,
  ...props
}) {
  return <label className="auc-field"><span>{label}</span>{children || <input {...props} />}</label>;
}
export function Select({
  label,
  children,
  ...props
}) {
  return <Field label={label}><select {...props}>{children}</select></Field>;
}
export function TextArea({
  label,
  ...props
}) {
  return <Field label={label}><textarea {...props} /></Field>;
}
export function Button({
  children,
  kind = 'primary',
  ...props
}) {
  return <button type="button" className={`auc-button ${kind}`} {...props}>{children}</button>;
}
export function Nav({
  studio = true
}) {
  return <nav className="auc-nav" aria-label="Auction navigation"><Link to="/auction-hub">Explore auctions</Link><Link to="/me/auctions">Wallet & inbox</Link>{studio && <Link to="/auction-hub/studio">Seller studio</Link>}<Link to="/?skipSplash=true">Marketplace</Link></nav>;
}
export function Shell({
  children,
  title,
  subtitle
}) {
  return <main className="auc-shell"><Nav /><header className="auc-heading"><span className="auc-eyebrow"><i className="bi bi-hammer" /> Tactical Trends · Live commerce</span><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</header>{children}</main>;
}
export function Stat({
  label,
  value
}) {
  return <div className="auc-stat"><span>{label}</span><strong>{value}</strong></div>;
}
export function Badge({
  children
}) {
  const value = String(children);
  return <span className={`auc-badge ${['Live', 'Approved', 'Paid', 'Sold', 'Delivered'].includes(value) ? 'green' : value === 'Cancelled' || value === 'Rejected' ? 'red' : ''}`}>{children}</span>;
}
export function Photo({
  src,
  alt = ''
}) {
  return src ? <img className="auc-photo" src={src} alt={alt} loading="lazy" onError={e => {
    e.currentTarget.style.visibility = 'hidden';
  }} /> : <div className="auc-photo auc-placeholder" aria-label={alt || 'Product image placeholder'}><i className="bi bi-hammer" /></div>;
}
export function Community({
  value,
  onChange,
  communities,
  required = true
}) {
  return <Select label="Community" value={value} onChange={onChange} required={required}><option value="">Select a community</option>{communities?.map(c => <option key={c} value={c}>{c}</option>)}</Select>;
}
export function Bank({
  bank
}) {
  const [copied, setCopied] = useState('');
  return <div className="auc-bank"><strong><i className="bi bi-shield-lock" /> Auction MoBanking transfer information</strong>{[['Bank', bank?.name], ['Account holder', bank?.holder], ['Account number', bank?.number], ['Mobile ID', bank?.mobile]].filter(([, v]) => v).map(([label, v]) => <div className="auc-bank-row" key={label}><span>{label}<b>{v}</b></span><Button kind="ghost" onClick={async () => {
        try {
          await navigator.clipboard.writeText(v);
          setCopied(label);
        } catch {
          setCopied('Copy unavailable — select the text manually');
        }
      }}>{copied === label ? 'Copied' : 'Copy'}</Button></div>)}{!bank?.number && <p>Bank details have not been configured.</p>}{copied && copied.startsWith('Copy unavailable') && <small>{copied}</small>}</div>;
}
export function ProofForm({
  bank,
  path,
  amount,
  refresh,
  topup = false,
  correction = false,
  originalReference = ''
}) {
  const [value, setValue] = useState(''),
    [reference, setReference] = useState(originalReference),
    [image, setImage] = useState(''),
    [filename, setFilename] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [prepare, setPrepare] = useState(false),
    [localError, setLocalError] = useState(''),
    [success, setSuccess] = useState('');
  const k = useRef(uploadKey());
  const a = useAction(refresh);
  return <section className="auc-panel auc-proof"><h3>{topup ? 'Load auction coins' : 'Submit transfer confirmation'}</h3><p>{correction ? 'Do not transfer again. Submit corrected evidence for your existing payment using the same transaction reference.' : 'Transfer using the auction account details, then attach the screenshot. Funds are credited only after manual verification.'}</p><Bank bank={bank} /><form onSubmit={async e => {
      e.preventDefault();
      if (!image || !confirmed) return;
      const result = await a.act(path, {
        key: k.current,
        reference,
        image,
        ...(topup ? {
          amount: value,
          terms: true
        } : {})
      });
      if (result) {
        k.current = uploadKey();
        setReference('');
        setImage('');
        setFilename('');
        setConfirmed(false);
        setValue('');
        setSuccess('Evidence submitted for review. Do not transfer again.');
      }
    }}>{topup ? <Field label="Amount to load (XCD)" type="number" min="1" max="1000" step="0.01" required value={value} onChange={e => setValue(e.target.value)} /> : <p className="auc-price">{money(amount)}</p>}<Field label="Bank transfer reference" required maxLength={120} value={reference} onChange={e => {
        setReference(e.target.value);
      }} /><Field label="Payment screenshot"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e => {
          const file = e.target.files?.[0];
          setImage('');
          setFilename('');
          setLocalError('');
          setPrepare(true);
          try {
            if (file) {
              setImage(await compressBankReceipt(file));
              setFilename(file.name);
            }
          } catch (err) {
            setLocalError(err.message);
          } finally {
            setPrepare(false);
          }
        }} /></Field>{image && <div className="auc-proof-preview"><img src={image} alt="Transfer confirmation preview" /><small>{filename}</small></div>}<label className="auc-check"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> I sent the exact payment shown above{topup ? ' and accept the auction wallet terms' : ''}.</label><Feedback error={localError || a.error} message={success} /><Button type="submit" disabled={!bank?.number || !image || !confirmed || a.busy || prepare}>{prepare ? 'Preparing image…' : a.busy ? 'Submitting…' : 'Submit payment sent'}</Button></form></section>;
}
