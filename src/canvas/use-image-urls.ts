import { useEffect, useState } from 'react'

/** Makes image files usable in CSS for as long as the component is on the page. */
export function useImageUrls(images: ReadonlyMap<string, Blob>): ReadonlyMap<string, string> {
  const [urls, setUrls] = useState<ReadonlyMap<string, string>>(() => new Map())
  useEffect(() => {
    const created = new Map([...images].map(([id, blob]) => [id, URL.createObjectURL(blob)]))
    setUrls(created)
    return () => {
      for (const url of created.values()) URL.revokeObjectURL(url)
    }
  }, [images])
  return urls
}
