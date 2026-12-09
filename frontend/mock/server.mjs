// FAUX back, uniquement pour travailler sur le front sans Docker : npm run mock
// Reproduit les routes de l'api-gateway. Les données sont en mémoire.
// Simuler une panne de la banque :  curl -X POST "http://localhost:8080/__mock/banque?en_ligne=non"
import http from 'node:http'
import { randomUUID } from 'node:crypto'

const concerts = ['Demo concert','Nuit du Malouf','Jazz à Sidi Bou Saïd','Tunis Rap Live','Symphonie à la Cité de la Culture'].map((name, i) => ({ id: i + 1, name }))
const places = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3'].map((label, i) => ({
  id: i + 1, eventId: 1, label, price: label[0] === 'A' ? 50.0 : 65.0, status: 'AVAILABLE',
}))
for (const e of [2, 3, 4, 5]) for (const [r, p] of [['A', 70], ['B', 50], ['C', 35]]) for (let n = 1; n <= 10; n++) places.push({ id: places.length + 1, eventId: e, label: r + n, price: p, status: 'AVAILABLE' })
let spectateurs = []
let billets = []
let seqS = 0
let seqB = 0
let banque = true
const abonnes = new Set()

const vue = ({ eventId, ...p }) => p
function changer(place, status) {
  place.status = status
  for (const res of abonnes) {
    res.write(`event:seat\ndata:${JSON.stringify({ id: place.id, label: place.label, status })}\n\n`)
  }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const path = url.pathname
  const envoyer = (code, data) => {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(data === undefined ? '' : JSON.stringify(data))
  }
  const erreur = (code, message, errors) =>
    envoyer(code, { timestamp: new Date().toISOString(), status: code, message, path, ...(errors && { errors }) })
  let corps = ''
  for await (const morceau of req) corps += morceau
  let body = {}
  try { body = corps ? JSON.parse(corps) : {} } catch { return erreur(400, 'JSON invalide') }
  let m

  if (path === '/__mock/banque') { banque = url.searchParams.get('en_ligne') !== 'non'; return envoyer(200, { banque }) }
  if ((m = /^\/health\/(ticket|seat|bank)$/.exec(path))) {
    return m[1] === 'bank' && !banque ? erreur(500, 'Connection refused') : envoyer(200, { status: 'UP' })
  }
  if (path === '/api/v1/events') return envoyer(200, concerts)
  if ((m = /^\/api\/v1\/events\/(\d+)\/seats$/.exec(path))) {
    if (!concerts.some((c) => c.id === +m[1])) return erreur(404, 'Seat service request failed: NOT_FOUND')
    return envoyer(200, places.filter((p) => p.eventId === +m[1]).map(vue))
  }
  if ((m = /^\/api\/v1\/events\/(\d+)\/availability$/.exec(path))) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
    for (const p of places) res.write(`event:seat\ndata:${JSON.stringify({ id: p.id, label: p.label, status: p.status })}\n\n`)
    abonnes.add(res)
    req.socket.on('close', () => abonnes.delete(res))
    return
  }

  const s = /^\/api\/v1\/spectateurs(?:\/(\d+))?$/.exec(path)
  if (s) {
    const cible = s[1] && spectateurs.find((x) => x.id === +s[1])
    if (s[1] && !cible) return erreur(404, `Spectateur introuvable : ${s[1]}`)
    if (req.method === 'GET' && !s[1] && url.searchParams.has('email')) {
      const email = url.searchParams.get('email').trim().toLowerCase()
      return envoyer(200, spectateurs.filter((x) => x.email.toLowerCase() === email))
    }
    if (req.method === 'GET') return envoyer(200, s[1] ? cible : spectateurs)
    if (req.method === 'DELETE') {
      if (billets.some((b) => b.spectateurId === cible.id && b.statut !== 'ANNULE')) return erreur(409, 'Ce spectateur a un billet payé ou en attente : annulez-le avant de supprimer le compte.')
      billets = billets.filter((b) => b.spectateurId !== cible.id)
      spectateurs = spectateurs.filter((x) => x !== cible)
      return envoyer(204)
    }
    const fautes = []
    if (!body.nom?.trim()) fautes.push({ field: 'nom', defaultMessage: 'Le nom est obligatoire' })
    if (!body.prenom?.trim()) fautes.push({ field: 'prenom', defaultMessage: 'Le prénom est obligatoire' })
    if (!/^[^@\s]+@[^@\s]+$/.test(body.email ?? '')) fautes.push({ field: 'email', defaultMessage: "L'email n'est pas valide" })
    if (fautes.length) return erreur(400, 'Validation failed', fautes)
    if (spectateurs.some((x) => x.email === body.email && x !== cible)) return erreur(409, `Email déjà utilisé : ${body.email}`)
    const { nom, prenom, email } = body
    if (req.method === 'PUT') return envoyer(200, Object.assign(cible, { nom, prenom, email }))
    const cree = { id: ++seqS, nom, prenom, email }
    spectateurs.push(cree)
    return envoyer(201, cree)
  }

  const b = /^\/api\/v1\/billets(?:\/(\d+))?$/.exec(path)
  if (b) {
    const cible = b[1] && billets.find((x) => x.id === +b[1])
    if (b[1] && !cible) return erreur(404, `Billet introuvable : ${b[1]}`)
    if (req.method === 'GET' && !b[1] && url.searchParams.has('spectateurId')) {
      return envoyer(200, billets.filter((x) => x.spectateurId === Number(url.searchParams.get('spectateurId'))))
    }
    if (req.method === 'GET') return envoyer(200, b[1] ? cible : billets)
    const payer = (x) => { if (banque) Object.assign(x, { statut: 'PAYE', transactionId: `TX-${randomUUID()}` }); return x }
    if (req.method === 'POST') {
      if (![body.spectateurId, body.eventId, body.seatId].every((n) => n > 0)) return erreur(400, 'Validation failed')
      if (!spectateurs.some((x) => x.id === body.spectateurId)) return erreur(404, `Spectateur introuvable : ${body.spectateurId}`)
      const place = places.find((p) => p.id === body.seatId && p.eventId === body.eventId)
      if (!place) return erreur(404, 'Seat service request failed: NOT_FOUND')
      if (place.status !== 'AVAILABLE') return erreur(409, 'Seat is already held')
      changer(place, 'HELD')
      const billet = { id: ++seqB, ...body, montant: place.price, devise: 'TND', statut: 'PAIEMENT_EN_ATTENTE', transactionId: null, createdAt: new Date().toISOString() }
      billets.push(billet)
      payer(billet)
      return envoyer(billet.statut === 'PAYE' ? 201 : 202, billet)
    }
    if (req.method === 'PUT') {
      if (cible.statut !== 'PAIEMENT_EN_ATTENTE') return erreur(409, 'Only tickets with PAIEMENT_EN_ATTENTE can retry payment')
      payer(cible)
      return envoyer(cible.statut === 'PAYE' ? 200 : 202, cible)
    }
    if (req.method === 'DELETE') {
      if (cible.statut === 'ANNULE') return envoyer(204)
      if (!banque) {
        if (cible.statut === 'PAYE') cible.statut = 'REMBOURSEMENT_EN_ATTENTE'
        return envoyer(202, cible)
      }
      cible.statut = 'ANNULE'
      changer(places.find((p) => p.id === cible.seatId), 'AVAILABLE')
      return envoyer(204)
    }
  }
  erreur(404, 'No static resource')
}).listen(8080, () => console.log('Faux back TicketFlow sur http://localhost:8080'))
