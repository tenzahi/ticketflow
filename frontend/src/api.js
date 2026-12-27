// Tous les appels au back passent par l'api-gateway (même origine que le front).

export class ApiError extends Error {
  constructor(message, status, injoignable = false) {
    super(message)
    this.status = status
    // true quand le gateway n'a pas pu joindre le service (démarrage, redémarrage...)
    this.injoignable = injoignable
  }
}

// Le gateway renvoie un 500 sans « message » quand il ne joint pas le service ;
// nos services renvoient toujours un « message » (@RestControllerAdvice).
const serviceInjoignable = (status, data) =>
  [502, 503, 504].includes(status) || (status === 500 && !data?.message)

function messageErreur(status, data) {
  if (status === 400 && Array.isArray(data?.errors) && data.errors.length) {
    return data.errors.map((e) => e.defaultMessage).join('. ')
  }
  if (status === 400) return 'Les informations envoyées ne sont pas valides.'
  if (serviceInjoignable(status, data)) {
    return 'Un service est indisponible pour le moment. Réessayez dans quelques secondes.'
  }
  if (status >= 500) return `Le serveur a rencontré une erreur (code ${status}).`
  return data?.message || `La demande a échoué (code ${status}).`
}

async function appeler(method, path, body) {
  let res
  try {
    res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      // Un achat peut prendre ~7 s quand la banque ne répond pas (3 essais de 2 s).
      signal: AbortSignal.timeout(20000),
    })
  } catch {
    throw new ApiError('Le serveur ne répond pas. Vérifiez que le back est lancé.', 0, true)
  }
  const texte = await res.text()
  let data = null
  try {
    data = texte ? JSON.parse(texte) : null
  } catch {
    // réponse non JSON (page d'erreur nginx par exemple)
  }
  if (!res.ok) throw new ApiError(messageErreur(res.status, data), res.status, serviceInjoignable(res.status, data))
  return data
}

const V1 = '/api/v1'

export const api = {
  concerts: () => appeler('GET', `${V1}/events`),
  places: (id) => appeler('GET', `${V1}/events/${id}/seats`),
  fluxPlaces: (id) => new EventSource(`${V1}/events/${id}/availability`),

  spectateurs: () => appeler('GET', `${V1}/spectateurs`),
  spectateur: (id) => appeler('GET', `${V1}/spectateurs/${id}`),
  /** Le spectateur qui a cet email, ou null. */
  spectateurParEmail: async (email) =>
    (await appeler('GET', `${V1}/spectateurs?email=${encodeURIComponent(email)}`))[0] ?? null,
  creerSpectateur: (s) => appeler('POST', `${V1}/spectateurs`, s),
  modifierSpectateur: (id, s) => appeler('PUT', `${V1}/spectateurs/${id}`, s),
  supprimerSpectateur: (id) => appeler('DELETE', `${V1}/spectateurs/${id}`),

  billets: () => appeler('GET', `${V1}/billets`),
  billetsDe: (spectateurId) => appeler('GET', `${V1}/billets?spectateurId=${spectateurId}`),
  acheter: (achat) => appeler('POST', `${V1}/billets`, achat),
  relancerPaiement: (id) => appeler('PUT', `${V1}/billets/${id}`),
  annuler: (id) => appeler('DELETE', `${V1}/billets/${id}`),

  /** Les identifiants des concerts bientôt complets. L'IA est facultative : null si elle ne répond pas. */
  bientotComplets: async (concerts) => {
    try {
      const res = await fetch('/ia/previsions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(concerts),
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) return null
      return (await res.json()).filter((p) => p.bientot_complet).map((p) => p.id)
    } catch {
      return null
    }
  },

  sante: async (service) => {
    try {
      const res = await fetch(`/health/${service}`, { signal: AbortSignal.timeout(5000) })
      return res.ok
    } catch {
      return false
    }
  },
}
