import { API_BASE_URL, sessionKey } from '../api'

export function validateImage(file) {
  if (file.type !== 'image/png' || file.size > 1024 * 1024) throw new Error('Choose a PNG image of at most 1 MiB.')
}

export function uploadImage(path, file, token, progress) {
  validateImage(file)
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', API_BASE_URL + path)
    xhr.setRequestHeader('Authorization', 'Bearer ' + token)
    xhr.setRequestHeader('Content-Type', 'image/png')
    xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)) }
    xhr.onerror = () => reject(new Error('Image upload failed. Check your connection.'))
    xhr.onload = () => {
      let response
      try { response = JSON.parse(xhr.responseText) } catch { reject(new Error('Invalid upload response.')); return }
      if (xhr.status >= 200 && xhr.status < 300) resolve(response.data)
      else {
        if (xhr.status === 401 && sessionStorage.getItem(sessionKey) === token) { sessionStorage.removeItem(sessionKey); window.dispatchEvent(new Event('tournapro:expired')) }
        reject(new Error(response.error?.message || 'Image upload failed.'))
      }
    }
    xhr.send(file)
  })
}
