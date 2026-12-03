import PocketBase from 'pocketbase'

/**
 * Cliente PocketBase blindado contra authStore corrompido.
 *
 * Se o JSON salvo em localStorage ("pocketbase_auth") estiver corrompido — token
 * truncado, record inválido, gravação interrompida no meio de um reload ou por
 * extensões de navegador — o SDK lança exceção ao desserializar o storage já na
 * importação deste módulo, ANTES de qualquer try/catch do app. Isso derruba a
 * árvore React inteira no ErrorBoundary em qualquer rota, inclusive /login, e o
 * erro se repete a cada reload porque o storage corrompido persiste.
 *
 * Aqui validamos o storage ANTES de instanciar o SDK: qualquer conteúdo suspeito
 * é descartado (o usuário apenas refaz login — nunca perde dados de negócio).
 */
function criarClienteBlindado(): PocketBase {
  const STORAGE_KEY = 'pocketbase_auth'

  try {
    const bruto = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    if (bruto !== null) {
      let storageValido = false
      try {
        const parsed = JSON.parse(bruto) as {
          token?: unknown
          record?: unknown
        }
        // Formato esperado pelo SDK: { token: string, record: objeto com id }
        storageValido =
          typeof parsed?.token === 'string' &&
          !!parsed?.record &&
          typeof parsed.record === 'object' &&
          typeof (parsed.record as { id?: unknown })?.id === 'string'
      } catch {
        storageValido = false
      }
      if (!storageValido) {
        try {
          localStorage.removeItem(STORAGE_KEY)
        } catch {
          /* noop */
        }
      }
    }
  } catch {
    // localStorage indisponível (navegador em modo restrito) — segue sem cache
  }

  const cliente = new PocketBase(import.meta.env.VITE_POCKETBASE_URL)
  cliente.autoCancellation(false)

  // Validação final: garante que nenhum acesso ao authStore no render inicial
  // (AuthContext, ProtectedRoute) possa lançar exceção.
  try {
    void cliente.authStore.isValid
    void cliente.authStore.token
    void cliente.authStore.record
  } catch {
    try {
      cliente.authStore.clear()
    } catch {
      /* noop */
    }
  }

  return cliente
}

const pb = criarClienteBlindado()

export default pb
export { pb }
