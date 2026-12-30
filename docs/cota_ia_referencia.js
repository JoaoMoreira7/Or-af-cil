// @ts-nocheck

/**
 * COTA MENSAL DE IA POR PLANO — ORÇAFÁCIL
 *
 * Cada uso de IA (voz, leitura de documento, geração de orçamento, resumo) custa dinheiro.
 * Esta biblioteca limita quantos usos cada cliente tem por mês, conforme o plano,
 * para que nenhum cliente gere um custo de IA maior do que paga de assinatura.
 *
 * Uso dentro de um handler:
 *   const cota = require(`${__hooks}/cota_ia_lib.js`).consumirCotaIA(userId, 'ia_interpretar')
 *   if (!cota.permitido) return e.json(429, { sucesso: false, error: cota.mensagem, cota })
 *
 * Ajuste os limites aqui (usos de IA por mês):
 */
const LIMITES_MENSAIS = {
  trial: 30,
  essencial: 150,
  profissional: 400,
  premium: 1000,
}

function mesAtual() {
  const d = new Date()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  return d.getUTCFullYear() + '-' + m
}

function obterPlano(userId) {
  try {
    const u = $app.findRecordById('_pb_users_auth_', userId)
    if (u.getBool('admin') || u.getString('email') === 'jaocarloss@gmail.com') {
      return { ilimitado: true, chave: 'admin' }
    }
  } catch (_) {}
  try {
    const p = $app.findFirstRecordByData('planos', 'user_id', userId)
    const status = p.getString('status')
    if (status === 'ativo') return { ilimitado: false, chave: p.getString('plano') || 'essencial' }
    if (status === 'trial') {
      const ate = p.getString('trial_ate')
      if (!ate || new Date(ate) > new Date()) return { ilimitado: false, chave: 'trial' }
    }
    return { ilimitado: false, chave: 'bloqueado' }
  } catch (_) {
    return { ilimitado: false, chave: 'trial' }
  }
}

function consumirCotaIA(userId, recurso) {
  const plano = obterPlano(userId)
  if (plano.ilimitado) return { permitido: true, usados: 0, limite: null, plano: plano.chave }

  const limite = LIMITES_MENSAIS[plano.chave] || 0
  if (limite === 0) {
    return {
      permitido: false,
      usados: 0,
      limite: 0,
      plano: plano.chave,
      mensagem: 'Seu teste grátis terminou. Assine um plano para continuar usando a IA.',
    }
  }

  const mes = mesAtual()
  let rec = null
  try {
    rec = $app.findFirstRecordByFilter('uso_ia', 'user_id = {:u} && mes = {:m}', { u: userId, m: mes })
  } catch (_) {
    rec = null
  }
  if (!rec) {
    const col = $app.findCollectionByNameOrId('uso_ia')
    rec = new Record(col)
    rec.set('user_id', userId)
    rec.set('mes', mes)
    rec.set('chamadas', 0)
  }

  const usados = rec.getInt('chamadas')
  if (usados >= limite) {
    return {
      permitido: false,
      usados: usados,
      limite: limite,
      plano: plano.chave,
      mensagem:
        'Você usou os ' +
        limite +
        ' usos de IA do seu plano neste mês. Faça upgrade de plano ou aguarde o próximo mês. ' +
        'Você continua podendo criar orçamentos manualmente.',
    }
  }

  rec.set('chamadas', usados + 1)
  rec.set('ultimo_recurso', String(recurso || ''))
  try {
    $app.save(rec)
  } catch (err) {
    console.warn('[cota_ia] Não foi possível registrar o uso:', err)
  }
  return { permitido: true, usados: usados + 1, limite: limite, plano: plano.chave }
}

module.exports = { consumirCotaIA, LIMITES_MENSAIS }
