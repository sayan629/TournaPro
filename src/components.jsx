import { useRef, useEffect } from 'react'
export function Button({ secondary = false, className = '', ...props }) { return <button className={`button ${secondary ? 'secondary' : ''} animate-pop ${className}`} {...props} /> }
export function Card({ children, className = '' }) { return <section className={`card animate-pop ${className}`}>{children}</section> }
export function Badge({ children }) { return <span className="badge">{children}</span> }
export function Input({ label, id, ...props }) { return <label className="field" htmlFor={id}>{label}<input id={id} {...props} /></label> }
export function Feedback({ children, error = false }) { return <p role={error ? 'alert' : 'status'} className={`feedback ${error ? 'feedback-error' : ''}`}>{children}</p> }
export function Loader() { return <div role="status" className="loader">Loading…</div> }
export function Table({ columns, rows }) { return <div className="table-wrap"><table><thead><tr>{columns.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>{rows.map((r,i) => <tr key={i}>{r.map((c,j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div> }
export function Modal({ open, title, onClose, children }) {
 const ref = useRef(null)
 useEffect(() => { if(open) ref.current.showModal(); else ref.current.close() }, [open])
 return <dialog ref={ref} onCancel={onClose} onClick={e => { if(e.target === ref.current) onClose() }} aria-labelledby="modal-title"><h2 id="modal-title">{title}</h2>{children}<Button onClick={onClose}>Close preview</Button></dialog>
}

export function EmptyState({ title, children }) { return <div className="empty-state"><h2>{title}</h2><p>{children}</p></div> }
export function Skeleton() { return <div role="status" aria-label="Loading content"><div className="skeleton" aria-hidden="true" /></div> }
