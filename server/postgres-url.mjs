// Preserve the current TLS behavior across pg upgrades without changing local test connections.
export function postgresUrl(raw){
 if(!raw)return raw
 const url=new URL(raw)
 if(!url.hostname.endsWith('.neon.tech'))return raw
 url.searchParams.set('sslmode','verify-full')
 return url.href
}
