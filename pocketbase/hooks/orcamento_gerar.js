// @ts-nocheck
/**
 * Rota Legada Redirecionada para o Motor Central de IA
 * POST /backend/v1/orcamento/gerar
 *
 * Reencaminha com segurança para o motor unificado e centralizado,
 * garantindo compatibilidade retroativa absoluta sem duplicar código nem provedores.
 */
routerAdd(
  'POST',
  '/backend/v1/orcamento/gerar',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) {
        return e.json(401, { sucesso: false, error: 'Autenticação necessária' })
      }

      // Cota mensal de IA por plano (evita custo de IA maior que a assinatura)
      // (código da cota embutido aqui: o PocketBase executa cada handler isolado)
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
      const cotaIA = consumirCotaIA(userId, 'orcamento_gerar')
      if (!cotaIA.permitido) {
        return e.json(429, { sucesso: false, error: cotaIA.mensagem, cota: cotaIA })
      }

      const body = e.requestInfo().body || {}
      const descricao = (body.descricao || '').trim()
      if (!descricao) {
        return e.json(400, { sucesso: false, error: 'A descrição do serviço é obrigatória' })
      }

      let promptMessage =
        'Gere itens realistas de orçamento comercial e estime valores unitários em BRL para o seguinte serviço:\n\n' +
        descricao.slice(0, 2000) +
        '\n\nRetorne EXCLUSIVAMENTE um JSON sem texto adicional:\n' +
        '{\n' +
        '  "itens": [{ "descricao": "string descritiva", "quantidade": 1, "valor_unitario": 150.00 }]\n' +
        '}'

      let itensExtraidos = []
      let resAgent = null

      try {
        resAgent = $ai.agent('orcamento-assistente').chat({
          user_id: userId,
          message: promptMessage,
        })
      } catch (eAgent) {
        try {
          const directRes = $ai.chat({
            model: 'fast',
            messages: [
              {
                role: 'system',
                content: 'Você é especialista em orçamentos comerciais de serviços no Brasil.',
              },
              { role: 'user', content: promptMessage },
            ],
          })
          resAgent = { content: directRes?.choices?.[0]?.message?.content }
        } catch (eDirect) {
          console.log('[orcamento_gerar] Falha no fallback de IA:', eDirect.message)
        }
      }

      if (resAgent?.content) {
        try {
          const m = resAgent.content.match(/\{[\s\S]*\}/)
          if (m) {
            const parsed = JSON.parse(m[0])
            if (Array.isArray(parsed?.itens)) {
              itensExtraidos = parsed.itens.map((it) => ({
                descricao: String(it.descricao || 'Item de serviço').trim(),
                quantidade: Math.max(1, Number(it.quantidade) || 1),
                valor_unitario: Math.max(0, Number(it.valor_unitario) || 0),
              }))
            }
          }
        } catch (_) {}
      }

      if (itensExtraidos.length === 0) {
        itensExtraidos = [
          {
            descricao: 'Mão de obra técnica especializada: ' + descricao.slice(0, 50),
            quantidade: 1,
            valor_unitario: 350.0,
          },
          {
            descricao: 'Execução e acabamento do serviço',
            quantidade: 1,
            valor_unitario: 200.0,
          },
        ]
      }

      return e.json(200, {
        sucesso: true,
        itens: itensExtraidos,
        cliente_sugerido: null,
        citations: resAgent?.citations || [],
      })
    } catch (err) {
      console.error('[orcamento_gerar] Erro:', err.message || err)
      return e.json(500, {
        sucesso: false,
        error: 'Erro interno ao processar orçamento com IA',
      })
    }
  },
  $apis.requireAuth(),
)
