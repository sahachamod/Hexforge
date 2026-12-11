import { app } from 'electron'
import { join } from 'path'
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'fs'
import forge from 'node-forge'

const CA_DIR_NAME = 'certs'
const CA_KEY_FILE = 'omega-ca.key'
const CA_CERT_FILE = 'omega-ca.pem'

interface CertKeyPair {
  cert: string
  key: string
}

let caKeyPem: string | null = null
let caCertPem: string | null = null
let caKey: forge.pki.rsa.PrivateKey | null = null
let caCert: forge.pki.Certificate | null = null

const hostCertCache = new Map<string, CertKeyPair>()

function getCertsDir(): string {
  const dir = join(app.getPath('userData'), CA_DIR_NAME)
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
  return dir
}

function getCAKeyPath(): string {
  return join(getCertsDir(), CA_KEY_FILE)
}

export function getCACertPath(): string {
  return join(getCertsDir(), CA_CERT_FILE)
}

export function isCAGenerated(): boolean {
  return existsSync(getCAKeyPath()) && existsSync(getCACertPath())
}

export function loadCA(): void {
  if (caKey && caCert) return

  if (!isCAGenerated()) {
    throw new Error('CA not generated. Call generateCA() first.')
  }

  caKeyPem = readFileSync(getCAKeyPath(), 'utf-8')
  caCertPem = readFileSync(getCACertPath(), 'utf-8')
  caKey = forge.pki.privateKeyFromPem(caKeyPem)
  caCert = forge.pki.certificateFromPem(caCertPem)
}

export function generateCA(): CertKeyPair {
  const keys = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()

  cert.publicKey = keys.publicKey
  cert.serialNumber = generateSerial()

  const now = new Date()
  cert.validity.notBefore = now
  const expiry = new Date(now)
  expiry.setFullYear(expiry.getFullYear() + 10)
  cert.validity.notAfter = expiry

  const attrs: forge.pki.CertificateField[] = [
    { name: 'commonName', value: 'HexForge Security CA' },
    { name: 'organizationName', value: 'HexForge' },
    { name: 'organizationalUnitName', value: 'Security Testing' },
    { name: 'countryName', value: 'US' }
  ]
  cert.setSubject(attrs)
  cert.setIssuer(attrs)

  cert.setExtensions([
    { name: 'basicConstraints', cA: true, critical: true },
    {
      name: 'keyUsage',
      keyCertSign: true,
      cRLSign: true,
      critical: true
    },
    {
      name: 'subjectKeyIdentifier'
    }
  ])

  cert.sign(keys.privateKey, forge.md.sha256.create())

  const certPem = forge.pki.certificateToPem(cert)
  const keyPem = forge.pki.privateKeyToPem(keys.privateKey)

  writeFileSync(getCACertPath(), certPem, { mode: 0o644 })
  writeFileSync(getCAKeyPath(), keyPem, { mode: 0o600 })

  caKey = keys.privateKey
  caCert = cert
  caKeyPem = keyPem
  caCertPem = certPem

  return { cert: certPem, key: keyPem }
}

export function generateHostCert(hostname: string): CertKeyPair {
  const cached = hostCertCache.get(hostname)
  if (cached) return cached

  if (!caKey || !caCert) {
    loadCA()
  }

  const keys = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()

  cert.publicKey = keys.publicKey
  cert.serialNumber = generateSerial()

  const now = new Date()
  cert.validity.notBefore = now
  const expiry = new Date(now)
  expiry.setFullYear(expiry.getFullYear() + 1)
  cert.validity.notAfter = expiry

  cert.setSubject([
    { name: 'commonName', value: hostname },
    { name: 'organizationName', value: 'HexForge Intercepted' }
  ])
  cert.setIssuer(caCert!.subject.attributes)

  const altNames: Array<{ type: number; value?: string; ip?: string }> = []
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    altNames.push({ type: 7, ip: hostname })
  } else {
    altNames.push({ type: 2, value: hostname })
  }

  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    {
      name: 'keyUsage',
      digitalSignature: true,
      keyEncipherment: true
    },
    {
      name: 'extKeyUsage',
      serverAuth: true
    },
    {
      name: 'subjectAltName',
      altNames
    },
    { name: 'subjectKeyIdentifier' },
    { name: 'authorityKeyIdentifier', keyIdentifier: true }
  ])

  cert.sign(caKey!, forge.md.sha256.create())

  const pair: CertKeyPair = {
    cert: forge.pki.certificateToPem(cert),
    key: forge.pki.privateKeyToPem(keys.privateKey)
  }

  hostCertCache.set(hostname, pair)
  return pair
}

export function exportCA(destPath: string): void {
  if (!isCAGenerated()) {
    throw new Error('CA not generated')
  }
  copyFileSync(getCACertPath(), destPath)
}

export function getCAInfo(): { generated: boolean; path: string; fingerprint: string | null; expiry: string | null } {
  if (!isCAGenerated()) {
    return { generated: false, path: getCACertPath(), fingerprint: null, expiry: null }
  }

  if (!caCert) loadCA()

  const der = forge.asn1.toDer(forge.pki.certificateToAsn1(caCert!)).getBytes()
  const md = forge.md.sha256.create()
  md.update(der)
  const fingerprint = md.digest().toHex().match(/.{2}/g)!.join(':').toUpperCase()

  return {
    generated: true,
    path: getCACertPath(),
    fingerprint,
    expiry: caCert!.validity.notAfter.toISOString()
  }
}

export function removeCA(): void {
  const { unlinkSync } = require('fs')
  const keyPath = getCAKeyPath()
  const certPath = getCACertPath()
  if (existsSync(keyPath)) unlinkSync(keyPath)
  if (existsSync(certPath)) unlinkSync(certPath)
  caKey = null
  caCert = null
  caKeyPem = null
  caCertPem = null
  hostCertCache.clear()
}

export function clearHostCertCache(): void {
  hostCertCache.clear()
}

function generateSerial(): string {
  const bytes = forge.random.getBytesSync(16)
  const hex = forge.util.bytesToHex(bytes)
  // Ensure the leading nibble isn't > 7 to keep it positive
  return '0' + hex.substring(1)
}

export function ensureCA(): void {
  if (!isCAGenerated()) {
    generateCA()
  } else {
    loadCA()
  }
}
