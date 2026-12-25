// Teste le vrai back TicketFlow de bout en bout, à travers l'api-gateway.
//
//   node scripts/test-back.mjs            tests normaux (environ 10 s)
//   node scripts/test-back.mjs --panne    ajoute la panne de banque : arrête puis redémarre bank-service
//
// Node 18 ou plus. Les billets créés sont annulés à la fin ; un spectateur « Test Auto » reste en base.
import { execSync } from 'node:child_process'

const BASE = process.env.GATEWAY_URL || 'http://localhost:8080'
const V1 = `${BASE}/api/v1`
let reussis = 0
const echecs = []

const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const titre = (t) => console.log(`\n${t}`)

function verifier(nom, ok, detail = '') {
  if (ok) reussis++
  else echecs.push(nom)
  console.log(`  ${ok ? 'OK   ' : 'ECHEC'}  ${nom}${!ok && detail ? `  (obtenu : ${detail})` : ''}`)
  return ok
}

async function http(method, url, body, type = 'application/json') {
  try {
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': type } : undefined,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    })
    const texte = await res.text()
    let data = null
    try { data = JSON.parse(texte) } catch { /* pas du JSON */ }
    return { code: res.status, data, texte }
  } catch (e) {
    return { code: 0, data: null, texte: e.message }
  }
}
const attendre = (nom, r, code) => verifier(`${nom} -> ${code}`, r.code === code, `${r.code} ${r.texte.slice(0, 120)}`)

function suivrePlaces(eventId) {
  const recus = []
  const arret = new AbortController()
  ;(async () => {
    try {
      const res = await fetch(`${V1}/events/${eventId}/availability`, { signal: arret.signal })
      const decodeur = new TextDecoder()
      let tampon = ''
      for await (const morceau of res.body) {
        tampon += decodeur.decode(morceau, { stream: true })
        const blocs = tampon.split(/\r?\n\r?\n/)
        tampon = blocs.pop()
        for (const bloc of blocs) {
          const ligne = bloc.split(/\r?\n/).find((l) => l.startsWith('data:'))
          if (ligne) recus.push(JSON.parse(ligne.slice(5)))
        }
      }
    } catch { /* flux fermé */ }
  })()
  return { recus, fermer: () => arret.abort() }
}

async function quand(condition, ms = 4000) {
  for (let t = 0; t < ms; t += 100) {
    if (await condition()) return true
    await pause(100)
  }
  return false
}

const aAnnuler = new Set()
const acheter = async (spectateurId, eventId, seatId) => {
  const r = await http('POST', `${V1}/billets`, { spectateurId, eventId, seatId })
  if ((r.code === 201 || r.code === 202) && r.data?.id) aAnnuler.add(r.data.id)
  return r
}

async function principal() {
  console.log(`Test du back TicketFlow sur ${BASE}`)

  titre('Santé des services')
  let debout = true
  for (const s of ['ticket', 'seat', 'bank']) {
    const r = await http('GET', `${BASE}/health/${s}`)
    if (!verifier(`${s}-service en ligne`, r.code === 200 && r.data?.status === 'UP', `${r.code} ${r.texte.slice(0, 80)}`)) debout = false
  }
  if (!debout) {
    console.log('\nUn service ne répond pas : lancez "docker compose up --build -d", attendez une minute, puis recommencez.')
    console.log('Pour voir pourquoi : docker compose ps   puis   docker compose logs --tail 50 <service>')
    return
  }

  titre('Concerts et places (REST vers gRPC)')
  const ev = await http('GET', `${V1}/events`)
  attendre('GET /events', ev, 200)
  const concert = ev.data?.[0]
  if (!verifier('au moins un concert en base', Boolean(concert))) {
    console.log('\nBase sans concert : le volume PostgreSQL date d\'avant docker/init.sql (voir frontend/README.md).')
    return
  }
  const lirePlaces = async () => (await http('GET', `${V1}/events/${concert.id}/seats`)).data ?? []
  const places = await lirePlaces()
  verifier(`places du concert "${concert.name}" (${places.length})`, places.length > 0)
  attendre('GET places d\'un concert inconnu', await http('GET', `${V1}/events/999999/seats`), 404)

  titre('Spectateurs (REST)')
  const marque = Date.now()
  const moi = { nom: 'Auto', prenom: 'Test', email: `test-${marque}@ticketflow.test` }
  const cree = await http('POST', `${V1}/spectateurs`, moi)
  attendre('création', cree, 201)
  const id = cree.data?.id
  if (!id) return
  attendre('lecture', await http('GET', `${V1}/spectateurs/${id}`), 200)
  attendre('modification', await http('PUT', `${V1}/spectateurs/${id}`, { ...moi, nom: 'Auto Modifie' }), 200)
  attendre('email invalide refusé', await http('POST', `${V1}/spectateurs`, { ...moi, email: 'pas-un-email' }), 400)
  attendre('nom vide refusé', await http('POST', `${V1}/spectateurs`, { ...moi, nom: '' }), 400)
  attendre('email en double refusé', await http('POST', `${V1}/spectateurs`, moi), 409)
  attendre('spectateur inconnu', await http('GET', `${V1}/spectateurs/999999`), 404)
  const jetable = await http('POST', `${V1}/spectateurs`, { ...moi, email: `jetable-${marque}@ticketflow.test` })
  attendre('suppression', await http('DELETE', `${V1}/spectateurs/${jetable.data?.id}`), 204)

  titre('Achat d\'un billet (REST, gRPC, SOAP)')
  attendre('achat sans informations refusé', await http('POST', `${V1}/billets`, {}), 400)
  attendre('place inconnue', await acheter(id, concert.id, 999999), 404)
  const place = places.find((p) => p.status === 'AVAILABLE')
  if (!verifier('il reste une place libre pour tester', Boolean(place))) return
  attendre('spectateur inconnu', await acheter(999999, concert.id, place.id), 404)

  const flux = suivrePlaces(concert.id)
  verifier('direct : la liste des places arrive', await quand(() => flux.recus.length >= places.length))
  const vu = (status) => quand(() => flux.recus.filter((r) => r.id === place.id).at(-1)?.status === status)

  const achat = await acheter(id, concert.id, place.id)
  attendre(`achat de la place ${place.label}`, achat, 201)
  verifier('billet au statut PAYE', achat.data?.statut === 'PAYE', achat.data?.statut)
  verifier('prix venant du seat-service', Number(achat.data?.montant) === Number(place.price), achat.data?.montant)
  verifier('numéro de transaction de la banque', Boolean(achat.data?.transactionId))
  verifier('direct : la place passe à HELD', await vu('HELD'))
  attendre('deuxième achat de la même place refusé', await acheter(id, concert.id, place.id), 409)
  attendre('relancer un billet déjà payé refusé', await http('PUT', `${V1}/billets/${achat.data?.id}`), 409)
  attendre('billet inconnu', await http('GET', `${V1}/billets/999999`), 404)

  titre('Annulation et remboursement')
  attendre('annulation', await http('DELETE', `${V1}/billets/${achat.data?.id}`), 204)
  const apres = await http('GET', `${V1}/billets/${achat.data?.id}`)
  verifier('billet au statut ANNULE', apres.data?.statut === 'ANNULE', apres.data?.statut)
  verifier('direct : la place redevient AVAILABLE', await vu('AVAILABLE'))
  attendre('annuler deux fois ne casse rien', await http('DELETE', `${V1}/billets/${achat.data?.id}`), 204)
  flux.fermer()

  titre('Une place n\'est vendue qu\'une fois (10 achats en même temps)')
  const course = await Promise.all(Array.from({ length: 10 }, () => acheter(id, concert.id, place.id)))
  const gagnants = course.filter((r) => r.code === 201 || r.code === 202)
  const refuses = course.filter((r) => r.code === 409)
  verifier('exactement 1 achat accepté', gagnants.length === 1, gagnants.length)
  verifier('les 9 autres refusés en 409', refuses.length === 9, course.map((r) => r.code).join(' '))
  if (gagnants[0]?.data) attendre('annulation du gagnant', await http('DELETE', `${V1}/billets/${gagnants[0].data.id}`), 204)

  titre('Banque (SOAP)')
  const wsdl = await http('GET', `${BASE}/ws/bank.wsdl`)
  verifier('WSDL avec AuthorizePayment et RefundPayment', /AuthorizePayment/.test(wsdl.texte) && /RefundPayment/.test(wsdl.texte), wsdl.code)
  const soap = (op, paymentId, amount) =>
    http('POST', `${BASE}/ws`, `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:b="http://ticketflow.com/bank"><soapenv:Body><b:${op}Request><b:paymentId>${paymentId}</b:paymentId><b:amount>${amount}</b:amount><b:currency>TND</b:currency></b:${op}Request></soapenv:Body></soapenv:Envelope>`, 'text/xml; charset=utf-8')
  const a1 = await soap('AuthorizePayment', `test-${marque}`, '10.00')
  verifier('AuthorizePayment accepté', a1.code === 200 && /TX-/.test(a1.texte), `${a1.code} ${a1.texte.slice(0, 150)}`)
  const a2 = await soap('AuthorizePayment', `test-${marque}`, '10.00')
  const tx = (t) => /TX-[0-9a-f-]+/.exec(t)?.[0]
  verifier('même paiement envoyé deux fois : même transaction', Boolean(tx(a1.texte)) && tx(a1.texte) === tx(a2.texte))
  const faute = await soap('AuthorizePayment', `test-${marque}-neg`, '-5')
  verifier('montant négatif : SOAP Fault', /Fault/.test(faute.texte), `${faute.code} ${faute.texte.slice(0, 150)}`)
  const r1 = await soap('RefundPayment', `test-${marque}`, '10.00')
  verifier('RefundPayment accepté', r1.code === 200 && /REF-/.test(r1.texte), `${r1.code} ${r1.texte.slice(0, 150)}`)

  titre('Supprimer un spectateur qui a un billet')
  const client = await http('POST', `${V1}/spectateurs`, { ...moi, email: `client-${marque}@ticketflow.test` })
  attendre('création du spectateur', client, 201)
  const sonBillet = await acheter(client.data?.id, concert.id, place.id)
  attendre('achat de son billet', sonBillet, 201)
  attendre('suppression refusée avec un billet payé', await http('DELETE', `${V1}/spectateurs/${client.data?.id}`), 409)
  attendre('annulation de son billet', await http('DELETE', `${V1}/billets/${sonBillet.data?.id}`), 204)
  attendre('suppression acceptée, billet annulé', await http('DELETE', `${V1}/spectateurs/${client.data?.id}`), 204)

  if (process.argv.includes('--panne')) {
    titre('Panne de la banque (repli PAIEMENT_EN_ATTENTE)')
    const docker = (cmd) => execSync(`docker compose ${cmd} bank-service`, { stdio: 'ignore' })
    let billet
    docker('stop')
    try {
      const r = await acheter(id, concert.id, place.id)
      attendre('achat pendant la panne', r, 202)
      billet = r.data
      verifier('billet au statut PAIEMENT_EN_ATTENTE', billet?.statut === 'PAIEMENT_EN_ATTENTE', billet?.statut)
    } finally {
      docker('start')
    }
    verifier('bank-service redémarre', await quand(async () => (await http('GET', `${BASE}/health/bank`)).code === 200, 90000))
    if (billet?.id) {
      const r = await http('PUT', `${V1}/billets/${billet.id}`)
      attendre('relance du paiement', r, 200)
      verifier('billet au statut PAYE', r.data?.statut === 'PAYE', r.data?.statut)
    }
  }
}

try {
  await principal()
} catch (e) {
  verifier('le script va jusqu\'au bout', false, e.message)
} finally {
  for (const billetId of aAnnuler) await http('DELETE', `${V1}/billets/${billetId}`)
}

console.log(`\n${reussis} réussis, ${echecs.length} en échec`)
for (const e of echecs) console.log(`  - ${e}`)
process.exit(echecs.length ? 1 : 0)
