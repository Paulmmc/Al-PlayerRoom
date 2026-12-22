import { headers, sessionGeneration, toLogin } from './session'
import { API } from './api'

const LIMIT = 2 * 1024 * 1024
const HARD = 10 * 1024 * 1024

export type UploadedAsset = {
  id: string
  url: string
  mime: string
  bytes: number
  width: number | null
  height: number | null
}

function fileSize(path: string) {
  return new Promise<number>((resolve) => {
    uni.getFileInfo({
      filePath: path,
      success: (res) => resolve(res.size),
      fail: () => resolve(0),
    })
  })
}

function compressH5(path: string) {
  return new Promise<string>((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      const edge = Math.max(image.width, image.height)
      const scale = edge > 1920 ? 1920 / edge : 1
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      const context = canvas.getContext('2d')
      if (!context) {
        reject(new Error('压缩失败'))
        return
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      let quality = 0.86
      const step = () => {
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error('压缩失败'))
            return
          }
          if (blob.size <= LIMIT || quality <= 0.5) {
            if (blob.size > LIMIT) reject(new Error('请先把图片压到 2MB 以内'))
            else resolve(URL.createObjectURL(blob))
            return
          }
          quality -= 0.12
          step()
        }, 'image/jpeg', quality)
      }
      step()
    }
    image.onerror = () => reject(new Error('这张图片无法读取'))
    image.src = path
  })
}

function compressMp(path: string) {
  return new Promise<string>((resolve) => {
    uni.compressImage({
      src: path,
      quality: 60,
      success: (res) => resolve(res.tempFilePath),
      fail: () => resolve(path),
    })
  })
}

export async function prepareImage(path: string) {
  const size = await fileSize(path)
  if (size > HARD) throw new Error('单张图片不能超过 10MB')
  if (size > 0 && size <= LIMIT) return path
  // #ifdef H5
  return compressH5(path)
  // #endif
  // #ifndef H5
  const next = await compressMp(path)
  const compressed = await fileSize(next)
  if (compressed > LIMIT) throw new Error('请先把图片压到 2MB 以内')
  return next
  // #endif
}

export function uploadJournalImage(filePath: string) {
  return new Promise<UploadedAsset>((resolve, reject) => {
    const generation = sessionGeneration()
    uni.uploadFile({
      header: headers(),
      url: `${API}/me/assets`,
      filePath,
      name: 'file',
      success: (res) => {
        if (generation !== sessionGeneration()) return reject(new Error('账号已切换'))
        if (res.statusCode === 401) toLogin()
        let body: { message?: string } = {}
        try {
          body = JSON.parse(res.data || '{}')
        } catch {
          body = {}
        }
        if (res.statusCode >= 200 && res.statusCode < 300 && body && 'id' in body) resolve(body as UploadedAsset)
        else reject(new Error(body.message || '图片上传失败'))
      },
      fail: () => reject(new Error('图片上传失败')),
    })
  })
}
