import { useRef, useEffect, useState } from 'react'
export function Button({ secondary = false, className = '', ...props }) { return <button className={`button ${secondary ? 'secondary' : ''} animate-pop ${className}`} {...props} /> }
export function Card({ children, className = '' }) { return <section className={`card animate-pop ${className}`}>{children}</section> }
export function Badge({ children }) {
  const value = typeof children === 'string' ? children.toLowerCase().replaceAll('_', ' ') : ''
  const tone = ['active', 'approved', 'completed', 'champion', 'read'].includes(value) ? 'positive' :
    ['live', 'ongoing', 'registration open', 'pending', 'unread'].includes(value) ? 'accent' :
    ['rejected', 'cancelled', 'suspended', 'inactive'].includes(value) ? 'negative' : 'neutral'
  return <span className={'badge badge--' + tone}>{children}</span>
}
export function Input({ label, id, ...props }) { return <label className="field" htmlFor={id}>{label}<input id={id} {...props} /></label> }
export function Feedback({ children, error = false }) { return <p role={error ? 'alert' : 'status'} className={`feedback ${error ? 'feedback-error' : ''}`}>{children}</p> }
export function Loader() { return <div role="status" className="loader">Loading…</div> }
export function Table({ columns, rows }) {
  const [sort, setSort] = useState(null)
  const sortable = index => rows.length > 1 && rows.every(row => ['string', 'number'].includes(typeof row[index]))
  const ordered = sort && sortable(sort.index) ? [...rows].sort((a, b) =>
    String(a[sort.index]).localeCompare(String(b[sort.index]), undefined, { numeric: true }) * sort.direction) : rows
  return <div className="table-wrap" tabIndex={0} role="region" aria-label="Data table"><table>
    <thead><tr>{columns.map((column, index) => <th key={column} scope="col"
      aria-sort={sort?.index === index ? sort.direction === 1 ? 'ascending' : 'descending' : undefined}>
      {sortable(index) ? <button type="button" className="table-sort" title={'Sort this page by ' + column}
        onClick={() => setSort({ index, direction: sort?.index === index ? -sort.direction : 1 })}>
        {column}<span aria-hidden="true">{sort?.index === index ? sort.direction === 1 ? '↑' : '↓' : '↕'}</span>
      </button> : column}</th>)}</tr></thead>
    <tbody>{ordered.map((row, index) => <tr key={index}>{row.map((cell, col) =>
      <td key={col}>{typeof cell === 'string' && /^(status|qualification)$/i.test(columns[col]) ? <Badge>{cell}</Badge> : cell}</td>)}</tr>)}</tbody>
  </table></div>
}
export function Modal({ open, title, onClose, children }) {
 const ref = useRef(null)
 useEffect(() => { if(open) ref.current.showModal(); else ref.current.close() }, [open])
 return <dialog ref={ref} onCancel={onClose} onClick={e => { if(e.target === ref.current) onClose() }} aria-labelledby="modal-title"><h2 id="modal-title">{title}</h2>{children}<Button onClick={onClose}>Close preview</Button></dialog>
}

export function EmptyState({ title, children }) { return <div className="empty-state"><h2>{title}</h2><p>{children}</p></div> }
export function Skeleton() { return <div role="status" aria-label="Loading content"><div className="skeleton" aria-hidden="true" /></div> }
