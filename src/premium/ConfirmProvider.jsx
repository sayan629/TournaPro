import { useCallback, useEffect, useRef, useState } from 'react'

import { ConfirmContext } from './confirmContext'

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null)
  const resolve = useRef(null)
  const ask = useCallback((message, inputLabel) => new Promise(done => {
    resolve.current?.(false)
    resolve.current = done
    setRequest({ message, inputLabel })
  }), [])
  const finish = useCallback(value => {
    resolve.current?.(value)
    resolve.current = null
    setRequest(null)
  }, [])
  useEffect(() => () => resolve.current?.(false), [])
  return <ConfirmContext.Provider value={ask}>{children}
    {request && <ConfirmDialog request={request} finish={finish} />}
  </ConfirmContext.Provider>
}

function ConfirmDialog({ request, finish }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className="account-theme confirm-dialog" ref={ref} aria-labelledby="confirm-title"
    onCancel={event => { event.preventDefault(); finish(false) }}>
    <form onSubmit={event => {
      event.preventDefault()
      const value = request.inputLabel ? String(new FormData(event.currentTarget).get('reason') || '').trim() : true
      if (value) finish(value)
    }}>
      <h2 id="confirm-title">Confirm action</h2><p>{request.message}</p>
      {request.inputLabel && <label className="field">{request.inputLabel}<input name="reason" required maxLength={400} /></label>}
      <div className="account-actions"><button type="button" className="button secondary" onClick={() => finish(false)}>Cancel</button>
        <button type="submit" className="button">Confirm</button></div>
    </form>
  </dialog>
}
