export function xhrUpload(onUploadProgress: (fraction: number) => void): typeof fetch {
  return (input, init = {}) => new Promise<Response>((resolve, reject) => {
    const { method = 'GET', headers, body, signal } = init
    const aborted = () => new DOMException('Upload cancelled', 'AbortError')
    if (signal?.aborted) {
      reject(aborted())
      return
    }

    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    const done = () => signal?.removeEventListener('abort', abort)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onUploadProgress(e.loaded / e.total)
    }
    xhr.onload = () => {
      done()
      resolve(new Response([204, 205, 304].includes(xhr.status) ? null : xhr.responseText, { status: xhr.status }))
    }
    xhr.onerror = () => {
      done()
      reject(new TypeError('Failed to fetch'))
    }
    xhr.onabort = () => {
      done()
      reject(aborted())
    }

    signal?.addEventListener('abort', abort)
    xhr.open(method, input as string)
    new Headers(headers).forEach((value, key) => xhr.setRequestHeader(key, value))
    xhr.send(body as XMLHttpRequestBodyInit)
  })
}
