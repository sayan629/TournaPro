import { useEffect, useState } from 'react'
import { io } from 'socket.io-client'
import { API_BASE_URL } from '../api'

const events = ['match:score','match:status','fixtures:updated','standings:updated','tournament:updated','tournament:announcement','notification:new']

export function useRealtime(token, scope, id) {
  const [revision,setRevision]=useState(0)
  const [connected,setConnected]=useState(false)
  useEffect(()=>{
    const refresh=()=>setRevision(value=>value+1)
    const timer=window.setInterval(refresh,30000)
    if (!token) return ()=>window.clearInterval(timer)
    const base = new URL(API_BASE_URL, window.location.origin)
    const socket=io(import.meta.env.VITE_SOCKET_URL || base.origin,{auth:{token},autoConnect:false})
    const disconnect=()=>setConnected(false)
    socket.on('connect',()=>{
      refresh()
      if(scope&&id) socket.timeout(5000).emit(scope+':join',{id},(error,reply)=>setConnected(!error&&reply?.ok===true))
      else setConnected(true)
    })
    socket.on('disconnect',disconnect)
    socket.on('connect_error',disconnect)
    for(const event of events)socket.on(event,refresh)
    socket.connect()
    return ()=>{
      window.clearInterval(timer)
      if(scope&&id&&socket.connected)socket.emit(scope+':leave',{id},()=>{})
      socket.removeAllListeners()
      socket.disconnect()
    }
  },[token,scope,id])
  return {revision,connected: Boolean(token)&&connected}
}
